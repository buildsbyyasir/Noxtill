import { SocialInboxFetchItem } from '../connectors/social-connector.interface';

/**
 * Meta's webhook envelope for Facebook Pages, Instagram and Threads. The three differ in where
 * a comment's id, text and author sit, so each shape is read explicitly:
 *  - Facebook Page `feed`: `value.item === 'comment'`, `comment_id`, `message`, `from.{id,name}`,
 *    `post_id`, `verb` (`add` | `edited` | `remove` | ...).
 *  - Instagram / Threads `comments` / `mentions`: `value.id`, `value.text`, `value.from.{id,username}`,
 *    `value.media.id`.
 *  - Messenger / Instagram DMs: `messaging[].message.{mid,text,is_echo}`.
 * Everything parsed here is untrusted text from the public; it is stored as data and never
 * interpreted. Events the business itself caused (its own replies, message echoes) and removals are
 * dropped, so the business never ends up answering itself.
 */
export interface MetaWebhookEntry {
  id?: string;
  time?: number;
  changes?: {
    field?: string;
    value?: {
      item?: string;
      verb?: string;
      comment_id?: string;
      post_id?: string;
      parent_id?: string;
      sender_name?: string;
      message?: string;
      message_id?: string;
      leadgen_id?: string;
      page_id?: string;
      created_time?: number;
      id?: string;
      text?: string;
      from?: { id?: string; name?: string; username?: string };
      media?: { id?: string };
    };
  }[];
  messaging?: {
    sender?: { id?: string };
    recipient?: { id?: string };
    message?: { mid?: string; text?: string; is_echo?: boolean };
    timestamp?: number;
  }[];
}

export interface ParsedMetaEvent {
  externalAccountId: string;
  item: SocialInboxFetchItem;
}

const MAX_TEXT = 8_000;

function clean(text: unknown): string {
  return typeof text === 'string' ? text.slice(0, MAX_TEXT) : '';
}

function toIso(seconds: number | undefined, now: Date): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds))
    return now.toISOString();
  // Meta sends seconds in `changes` and milliseconds in `messaging`.
  const ms = seconds > 1e12 ? seconds : seconds * 1000;
  return new Date(ms).toISOString();
}

export function parseMetaWebhook(
  entries: MetaWebhookEntry[] | undefined,
  now = new Date(),
): ParsedMetaEvent[] {
  const events: ParsedMetaEvent[] = [];
  for (const entry of entries ?? []) {
    const externalAccountId = entry.id;
    if (!externalAccountId) continue;

    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;
      if (value.verb && !['add', 'edited'].includes(value.verb)) continue;

      // Facebook Page feed comment.
      if (value.comment_id) {
        if (value.item && value.item !== 'comment') continue;
        if (value.from?.id && value.from.id === externalAccountId) continue;
        events.push({
          externalAccountId,
          item: {
            externalId: value.comment_id,
            kind: 'comment',
            authorName: value.from?.name ?? value.sender_name,
            text: clean(value.message),
            postExternalId: value.post_id,
            receivedAt: toIso(value.created_time ?? entry.time, now),
          },
        });
        continue;
      }

      // Instagram / Threads comment or mention.
      if (
        value.id &&
        (change.field === 'comments' ||
          change.field === 'mentions' ||
          change.field === 'replies' ||
          value.media?.id)
      ) {
        if (value.from?.id && value.from.id === externalAccountId) continue;
        events.push({
          externalAccountId,
          item: {
            externalId: value.id,
            kind: 'comment',
            authorName: value.from?.username ?? value.from?.name,
            text: clean(value.text),
            postExternalId: value.media?.id,
            receivedAt: toIso(entry.time, now),
          },
        });
      }
    }

    for (const message of entry.messaging ?? []) {
      const mid = message.message?.mid;
      if (!mid || message.message?.is_echo) continue;
      if (message.sender?.id && message.sender.id === externalAccountId)
        continue;
      events.push({
        externalAccountId,
        item: {
          externalId: mid,
          kind: 'dm',
          authorName: message.sender?.id,
          text: clean(message.message?.text),
          receivedAt: toIso(message.timestamp, now),
        },
      });
    }
  }
  return events;
}
