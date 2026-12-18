import {
  selectKnowledgeSnapshot,
  snapshotKnowledge,
} from './voice-knowledge-snapshot.util';

const entry = (id: string, title: string, content: string) =>
  snapshotKnowledge({
    id,
    title,
    kind: 'faq',
    content,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  });

describe('selectKnowledgeSnapshot', () => {
  const eid = entry('a', 'Eid hours', 'We are closed on both days of Eid.');
  const parking = entry(
    'b',
    'Parking',
    'You can park behind your appointment building.',
  );

  it('picks the entry that matches the meaningful words', () => {
    expect(
      selectKnowledgeSnapshot([parking, eid], 'Are you open on Eid?')?.id,
    ).toBe('a');
  });

  it('never answers from an entry that only shares filler words', () => {
    expect(
      selectKnowledgeSnapshot([parking], 'Are you open on Eid?'),
    ).toBeNull();
  });

  it('does not count a word found only inside another word', () => {
    const hats = entry('c', 'Hats', 'We sell what hats you like.');
    expect(
      selectKnowledgeSnapshot([hats], 'Do you have a chat line?'),
    ).toBeNull();
  });

  it('still matches the start of a longer word', () => {
    const hours = entry('d', 'Opening times', 'Weekdays 9 to 5.');
    expect(selectKnowledgeSnapshot([hours], 'When are you open?')?.id).toBe(
      'd',
    );
  });

  it('returns null when the caller said only filler words', () => {
    expect(selectKnowledgeSnapshot([eid, parking], 'Can you?')).toBeNull();
  });
});
