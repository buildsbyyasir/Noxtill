import { SITE_URL } from "./site";

/** Notifies Bing (via IndexNow) of changed URLs. Server-only: reads INDEXNOW_API_KEY. */
export async function submitToIndexNow(urls: string[]): Promise<{ ok: boolean; status: number }> {
  const key = process.env.INDEXNOW_API_KEY;
  if (!key) return { ok: false, status: 503 };
  const host = new URL(SITE_URL).host;
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `${SITE_URL}/${key}.txt`, urlList: urls }),
  });
  return { ok: res.ok, status: res.status };
}
