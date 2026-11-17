import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const SIGNED_URL_TTL_SECONDS = 24 * 60 * 60;

interface LocalFile {
  buffer: Buffer;
  contentType: string;
}

/**
 * All generated files (invoices, statements, exports, reports) go through
 * here (BE-012 / spec §1: "Files: all generated files → S3 → signed URLs
 * expiring 24h. Nothing public except the review widget and public pages.").
 *
 * Local-disk fallback: when no real `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` are configured
 * (e.g. a fresh dev checkout with no AWS account set up), every method here transparently writes
 * to/reads from local disk instead, served back through `LocalFilesController` with an expiring
 * HMAC-signed URL. Every one of this app's ~15 upload call sites goes through this one
 * class, so they all get the fallback for free — nothing else needed to change. This path is
 * dev-only by construction (real S3 credentials always win when present) and never signs a real
 * S3 URL, so it can never be mistaken for production behavior.
 */
@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly client: S3Client | null = null;
  private readonly bucket: string;
  private readonly useLocalStorage: boolean;
  private readonly localRoot: string;
  private readonly backendUrl: string;
  private readonly localSigningSecret: Buffer;

  constructor(private readonly config: ConfigService) {
    const configuredBucket = this.config.get<string>('S3_BUCKET');
    this.bucket = configuredBucket || 'noxtill-dev';
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY');
    // Production tasks use their instance/task IAM role through the SDK default credential chain.
    this.useLocalStorage =
      !(accessKeyId && secretAccessKey) &&
      !(
        this.config.get<string>('NODE_ENV') === 'production' && configuredBucket
      );

    this.localRoot = path.resolve(
      this.config.get<string>('LOCAL_STORAGE_ROOT') ??
        path.join(process.cwd(), 'local-storage'),
    );
    this.backendUrl =
      this.config.get<string>('BACKEND_URL') ?? 'http://localhost:5000/api/v1';
    const signingSecret =
      this.config.get<string>('LOCAL_STORAGE_SIGNING_SECRET') ??
      this.config.get<string>('JWT_SECRET');
    // Local storage is a dev-only fallback. Prefer a stable configured secret, then the app's
    // required JWT secret. A process-local secret is safer than a hard-coded fallback for tests.
    this.localSigningSecret = signingSecret
      ? Buffer.from(signingSecret, 'utf8')
      : randomBytes(32);

    if (this.useLocalStorage) {
      this.logger.warn(
        `No S3 credentials configured — falling back to local disk storage at ${this.localRoot}. ` +
          'This is a dev-only convenience; set S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY for real S3 (or an S3-compatible service like MinIO) before deploying.',
      );
    } else {
      this.client = new S3Client({
        region: this.config.get<string>('S3_REGION', 'us-east-1'),
        endpoint: this.config.get<string>('S3_ENDPOINT') || undefined,
        forcePathStyle:
          this.config.get<string>('S3_FORCE_PATH_STYLE') === 'true',
        ...(accessKeyId && secretAccessKey
          ? { credentials: { accessKeyId, secretAccessKey } }
          : {}),
      });
    }
  }

  private uploadGuard:
    ((key: string, sizeBytes: number) => Promise<void>) | null = null;

  /**
   * Usage & Limits registers the storage allowance check here once at boot, so every upload in
   * every module is checked without each call site knowing about plans.
   */
  setUploadGuard(guard: (key: string, sizeBytes: number) => Promise<void>) {
    this.uploadGuard = guard;
  }

  /** Whether files are kept on this server's disk (development) or in S3-compatible object storage. */
  storageMode(): 'local' | 's3' {
    return this.useLocalStorage ? 'local' : 's3';
  }

  async upload(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.uploadGuard) await this.uploadGuard(key, body.length);
    if (this.useLocalStorage) {
      await this.localWrite(key, body, contentType);
      return;
    }
    await this.client!.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  /** Signed GET URL, expiring in 24h by default per the files rule. Local mode uses an HMAC
   * capability URL with the same expiry semantics as S3 presigning. */
  async getSignedDownloadUrl(
    key: string,
    expiresInSeconds: number = SIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    if (this.useLocalStorage) {
      const expires =
        Math.floor(Date.now() / 1000) +
        Math.max(1, Math.floor(expiresInSeconds));
      const signature = this.localFileSignature(key, expires);
      return `${this.backendUrl}/local-files?key=${encodeURIComponent(key)}&expires=${expires}&signature=${signature}`;
    }
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client!, command, { expiresIn: expiresInSeconds });
  }

  /** Confirm a private object exists without downloading its contents. */
  async headObject(
    key: string,
  ): Promise<{ sizeBytes: number; contentType: string | null } | null> {
    if (this.useLocalStorage) return null;
    try {
      const out = await this.client!.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!Number.isSafeInteger(out.ContentLength) || out.ContentLength! < 1)
        return null;
      return {
        sizeBytes: out.ContentLength!,
        contentType: out.ContentType ?? null,
      };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        .$metadata?.httpStatusCode;
      if (status === 404 || (error as { name?: string }).name === 'NotFound')
        return null;
      throw error;
    }
  }

  /** Verify a local-file capability without revealing whether the requested object exists. */
  verifyLocalDownloadSignature(
    key: string,
    expiresValue: string | undefined,
    signature: string | undefined,
    now = Date.now(),
  ): boolean {
    if (!expiresValue || !signature || !/^\d+$/.test(expiresValue)) {
      return false;
    }
    const expires = Number(expiresValue);
    if (!Number.isSafeInteger(expires) || expires <= Math.floor(now / 1000)) {
      return false;
    }
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    const expected = Buffer.from(this.localFileSignature(key, expires), 'hex');
    const provided = Buffer.from(signature, 'hex');
    return (
      provided.length === expected.length && timingSafeEqual(provided, expected)
    );
  }

  private localFileSignature(key: string, expires: number): string {
    return createHmac('sha256', this.localSigningSecret)
      .update(`${expires}\n${key}`)
      .digest('hex');
  }

  /** Convenience: upload then immediately return a 24h signed URL to it. */
  async uploadAndSign(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<string> {
    await this.upload(key, body, contentType);
    return this.getSignedDownloadUrl(key);
  }

  /**
   * Bytes stored under this business's own folder in each top-level area (`exports/<id>/…`,
   * `media/<id>/…`, …), which is how nearly every upload is keyed. Files stored outside that layout
   * are not counted, and a very large folder stops being walked at MAX_LISTED objects (`truncated`).
   */
  async usageForBusiness(businessId: string): Promise<{
    bytes: number;
    objects: number;
    truncated: boolean;
    areas: { area: string; bytes: number; objects: number }[];
  }> {
    const MAX_LISTED = 20_000;
    const areas: { area: string; bytes: number; objects: number }[] = [];
    let truncated = false;
    let listed = 0;

    if (this.useLocalStorage) {
      const walk = async (
        dir: string,
      ): Promise<{ bytes: number; objects: number }> => {
        let bytes = 0;
        let objects = 0;
        for (const entry of await fs
          .readdir(dir, { withFileTypes: true })
          .catch(() => [])) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            const sub = await walk(full);
            bytes += sub.bytes;
            objects += sub.objects;
          } else if (!entry.name.endsWith('.meta.json')) {
            bytes += (await fs.stat(full)).size;
            objects += 1;
          }
        }
        return { bytes, objects };
      };
      for (const top of await fs
        .readdir(this.localRoot, { withFileTypes: true })
        .catch(() => [])) {
        if (!top.isDirectory()) continue;
        const dir = path.join(this.localRoot, top.name, businessId);
        const used = await walk(dir);
        if (used.objects > 0) areas.push({ area: top.name, ...used });
      }
    } else {
      const roots = await this.client!.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Delimiter: '/' }),
      );
      for (const prefix of roots.CommonPrefixes ?? []) {
        if (!prefix.Prefix) continue;
        let bytes = 0;
        let objects = 0;
        let token: string | undefined;
        do {
          const page = await this.client!.send(
            new ListObjectsV2Command({
              Bucket: this.bucket,
              Prefix: `${prefix.Prefix}${businessId}/`,
              ContinuationToken: token,
            }),
          );
          for (const o of page.Contents ?? []) {
            bytes += o.Size ?? 0;
            objects += 1;
          }
          listed += page.Contents?.length ?? 0;
          token =
            page.IsTruncated && listed < MAX_LISTED
              ? page.NextContinuationToken
              : undefined;
          if (page.IsTruncated && listed >= MAX_LISTED) truncated = true;
        } while (token);
        if (objects > 0)
          areas.push({
            area: prefix.Prefix.replace(/\/$/, ''),
            bytes,
            objects,
          });
      }
    }

    areas.sort((a, b) => b.bytes - a.bytes);
    return {
      bytes: areas.reduce((n, a) => n + a.bytes, 0),
      objects: areas.reduce((n, a) => n + a.objects, 0),
      truncated,
      areas,
    };
  }

  /** Used by retention/purge jobs (e.g. UPD-BE-059's voice recording retention) — permanent, not a soft-delete. */
  async delete(key: string): Promise<void> {
    if (this.useLocalStorage) {
      await this.localDelete(key);
      return;
    }
    await this.client!.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  /** Reads a stored object's bytes back in either storage mode. Returns null (never throws) when the key is missing. */
  async readObject(key: string, maxBytes?: number): Promise<Buffer | null> {
    if (this.useLocalStorage) {
      try {
        if (maxBytes !== undefined) {
          const stat = await fs.stat(this.resolveLocalPath(key));
          if (stat.size > maxBytes)
            throw new Error('Stored object exceeds the allowed read size.');
        }
        return (await this.readLocalFile(key))?.buffer ?? null;
      } catch (error) {
        if ((error as Error).message.includes('exceeds the allowed read size'))
          throw error;
        return null;
      }
    }
    try {
      const out = await this.client!.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (
        maxBytes !== undefined &&
        (!Number.isSafeInteger(maxBytes) ||
          maxBytes < 1 ||
          !Number.isSafeInteger(out.ContentLength) ||
          out.ContentLength! > maxBytes)
      )
        throw new Error('Stored object exceeds the allowed read size.');
      if (
        maxBytes !== undefined &&
        out.Body &&
        Symbol.asyncIterator in out.Body
      ) {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        for await (const part of out.Body as AsyncIterable<Uint8Array>) {
          const chunk = Buffer.from(part);
          totalBytes += chunk.length;
          if (totalBytes > maxBytes)
            throw new Error('Stored object exceeds the allowed read size.');
          chunks.push(chunk);
        }
        return Buffer.concat(chunks, totalBytes);
      }
      const bytes = await out.Body?.transformToByteArray();
      if (maxBytes !== undefined && bytes && bytes.byteLength > maxBytes)
        throw new Error('Stored object exceeds the allowed read size.');
      return bytes ? Buffer.from(bytes) : null;
    } catch (error) {
      if ((error as Error).message.includes('exceeds the allowed read size'))
        throw error;
      return null;
    }
  }

  /** Read-back for `LocalFilesController`. Returns null (never throws) for a missing key or when
   * running in real-S3 mode, so the controller can turn either case into a clean 404. */
  async readLocalFile(key: string): Promise<LocalFile | null> {
    if (!this.useLocalStorage) return null;
    try {
      const filePath = this.resolveLocalPath(key);
      const [buffer, metaRaw] = await Promise.all([
        fs.readFile(filePath),
        fs.readFile(this.metaPath(filePath), 'utf8').catch(() => null),
      ]);
      const contentType = metaRaw
        ? ((JSON.parse(metaRaw) as { contentType?: string }).contentType ??
          'application/octet-stream')
        : 'application/octet-stream';
      return { buffer, contentType };
    } catch {
      return null;
    }
  }

  private async localWrite(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    const filePath = this.resolveLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, body);
    await fs.writeFile(
      this.metaPath(filePath),
      JSON.stringify({ contentType }),
    );
  }

  private async localDelete(key: string): Promise<void> {
    const filePath = this.resolveLocalPath(key);
    await fs.rm(filePath, { force: true });
    await fs.rm(this.metaPath(filePath), { force: true });
  }

  private metaPath(filePath: string): string {
    return `${filePath}.meta.json`;
  }

  /** Every real key is built by this app itself (never taken raw from a request), but this route
   * is served publicly, so it's still resolved defensively: normalized and required to stay inside
   * `localRoot`, rejecting any `..` traversal attempt outright. */
  private resolveLocalPath(key: string): string {
    const resolved = path.resolve(this.localRoot, key);
    if (
      resolved !== this.localRoot &&
      !resolved.startsWith(this.localRoot + path.sep)
    ) {
      throw new BadRequestException('Invalid file key');
    }
    return resolved;
  }
}
