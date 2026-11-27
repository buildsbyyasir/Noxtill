/**
 * IndexNow submission helper (server-only).
 * Drop-in: lib/seo/indexnow.ts
 *
 * IndexNow lets Bing (and Yandex) know a URL changed, so it can be
 * re-crawled quickly. It does NOT guarantee indexing, and it does NOT
 * submit to Google — Google does not support IndexNow. Do not claim
 * otherwise.
 *
 * The API key is a server secret: process.env.INDEXNOW_API_KEY
 * (no NEXT_PUBLIC_ prefix). It is also published as a text file at
 * https://noxtill.com/<key>.txt — that is how IndexNow verifies key
 * ownership, and it is by design, not a leak. Generate it with
 * scripts/generate-indexnow-key.mjs; never commit the real key.
 */

const INDEXNOW_ENDPOINT = "https://www.bing.com/indexnow";

export interface IndexNowResult {
  ok: boolean;
  status: number;
  submitted: string[];
  message: string;
}

export async function submitToIndexNow(
  urls: string[],
  opts: { host?: string; key?: string; keyLocation?: string } = {},
): Promise<IndexNowResult> {
  const key = opts.key ?? process.env.INDEXNOW_API_KEY;
  const host = opts.host ?? "noxtill.com";
  if (!key) {
    return {
      ok: false,
      status: 0,
      submitted: [],
      message:
        "INDEXNOW_API_KEY is not set. Generate one with scripts/generate-indexnow-key.mjs and set it in the hosting provider's secret store.",
    };
  }
  if (!urls.length) {
    return { ok: false, status: 0, submitted: [], message: "No URLs to submit." };
  }
  // IndexNow limit: max 10,000 URLs per request, one host per request.
  const batch = urls.slice(0, 10_000);
  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host,
      key,
      keyLocation:
        opts.keyLocation ?? `https://${host}/${key}.txt`,
      urlList: batch,
    }),
  });
  // 200 = received, 202 = accepted. 400/403/429 are rejections — log
  // them, do not retry in a loop.
  return {
    ok: res.status === 200 || res.status === 202,
    status: res.status,
    submitted: res.status === 200 || res.status === 202 ? batch : [],
    message:
      res.status === 200 || res.status === 202
        ? `IndexNow accepted ${batch.length} URL(s). This notifies Bing; it does not guarantee indexing.`
        : `IndexNow rejected the submission (HTTP ${res.status}). Check the key file at https://${host}/${key}.txt and the key in INDEXNOW_API_KEY.`,
  };
}
