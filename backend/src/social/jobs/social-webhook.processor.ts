import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { SocialInboxService } from '../social-inbox.service';
import { MetaLeadsService } from '../meta-leads.service';
import {
  META_FAMILY_PLATFORMS,
  SOCIAL_WEBHOOK_QUEUE,
} from '../social.constants';
import { SocialInboxFetchItem } from '../connectors/social-connector.interface';
import { SocialPlatform } from '@prisma/client';
import { MetaWebhookEntry, parseMetaWebhook } from './meta-webhook.parser';

interface WebhookJobData {
  platform: SocialPlatform;
  body: {
    entry?: MetaWebhookEntry[];
    externalAccountId?: string;
    externalId?: string;
    kind?: 'comment' | 'dm';
    authorName?: string;
    text?: string;
    postExternalId?: string;
    receivedAt?: string;
  };
}

/**
 * Consumes `SOCIAL_WEBHOOK_QUEUE` (UPD-BE-049). Full real parsing of Meta's webhook envelope for
 * facebook/instagram/threads; for the other 12 platforms the job's `body` is expected to already
 * be normalized (`SocialWebhookController`'s disclosed scope simplification — see its doc
 * comment) and is passed straight to `SocialInboxService.ingest()`.
 */
@Processor(SOCIAL_WEBHOOK_QUEUE)
export class SocialWebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(SocialWebhookProcessor.name);

  constructor(
    private readonly inbox: SocialInboxService,
    private readonly metaLeads: MetaLeadsService,
  ) {
    super();
  }

  async process(job: Job<WebhookJobData>): Promise<void> {
    const { platform, body } = job.data;
    const isMetaFamily = (META_FAMILY_PLATFORMS as readonly string[]).includes(
      platform,
    );

    if (isMetaFamily) {
      if (platform === SocialPlatform.facebook) {
        for (const entry of body.entry ?? []) {
          for (const change of entry.changes ?? []) {
            const value = change.value;
            if (change.field !== 'leadgen' || !value?.leadgen_id) continue;
            await this.metaLeads
              .ingest(value.page_id ?? entry.id ?? '', value.leadgen_id)
              .catch((error: Error) =>
                this.logger.warn(`Meta lead ingest failed: ${error.message}`),
              );
          }
        }
      }
      for (const { externalAccountId, item } of parseMetaWebhook(body.entry)) {
        await this.inbox
          .ingest(platform, externalAccountId, item)
          .catch((error: Error) =>
            this.logger.warn(
              `Social inbox ingest failed (${platform}): ${error.message}`,
            ),
          );
      }
      return;
    }

    if (!body.externalAccountId || !body.externalId || !body.kind || !body.text)
      return;
    const item: SocialInboxFetchItem = {
      externalId: body.externalId,
      kind: body.kind,
      authorName: body.authorName,
      text: body.text,
      postExternalId: body.postExternalId,
      receivedAt: body.receivedAt ?? new Date().toISOString(),
    };
    await this.inbox
      .ingest(platform, body.externalAccountId, item)
      .catch((error: Error) =>
        this.logger.warn(
          `Social inbox ingest failed (${platform}): ${error.message}`,
        ),
      );
  }
}
