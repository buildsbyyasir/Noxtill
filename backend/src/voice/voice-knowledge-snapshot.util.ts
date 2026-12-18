import { createHash } from 'crypto';
import { isQuestionFillerWord } from '../common/utils/mysql-fulltext.util';

export type VoiceKnowledgeSnapshot = {
  id: string;
  title: string;
  kind: 'faq' | 'document';
  content: string;
  contentHash: string;
  updatedAt: string;
};

export function snapshotKnowledge(row: {
  id: string;
  title: string;
  kind: 'faq' | 'document';
  content: string;
  updatedAt: Date;
}): VoiceKnowledgeSnapshot {
  return {
    ...row,
    updatedAt: row.updatedAt.toISOString(),
    contentHash: createHash('sha256')
      .update(JSON.stringify([row.title, row.kind, row.content]))
      .digest('hex'),
  };
}

/** Deterministic lexical selector over the immutable corpus; never searches other tenants. */
export function selectKnowledgeSnapshot(
  snapshots: VoiceKnowledgeSnapshot[],
  text: string,
) {
  // Filler words ("are", "you", "can") are skipped, and a word only counts where it starts a
  // word in the entry ("open" matches "opening", but "you" never matches inside "your"), so a
  // caller's question is never answered from an unrelated FAQ.
  const words = [
    ...new Set(text.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []),
  ].filter((word) => !isQuestionFillerWord(word));
  if (!words.length) return null;
  const entryWords = (value: string) =>
    value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const has = (tokens: string[], word: string) =>
    tokens.some((token) => token.startsWith(word));
  return (
    snapshots
      .map((snapshot) => {
        const title = entryWords(snapshot.title);
        const body = entryWords(snapshot.content);
        return {
          snapshot,
          score: words.reduce(
            (total, word) =>
              total + (has(title, word) ? 2 : 0) + (has(body, word) ? 1 : 0),
            0,
          ),
        };
      })
      .filter((item) => item.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score || a.snapshot.id.localeCompare(b.snapshot.id),
      )[0]?.snapshot ?? null
  );
}
