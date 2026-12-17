import { hasRankingPromise, stripRankingPromises } from './seo-rules.util';

describe('SEO Autopilot never claims a ranking outcome', () => {
  it.each([
    'This guide will help you rank #1 on Google.',
    'Get to the first page of Google with these tips.',
    'We guarantee top rankings for your bakery.',
    'Guaranteed traffic within 30 days!',
    'This change will boost your rankings.',
    'Land at the top of Google search results.',
    'Outrank your competitors overnight.',
    'Be number 1 in search for "plumber Phoenix".',
  ])('flags "%s"', (text) => {
    expect(hasRankingPromise(text)).toBe(true);
  });

  it.each([
    'Answer the questions people search for about sourdough.',
    'A clear title helps people choose your page in search results.',
    'Track where this page appears in Rank tracking after it goes live.',
    'Our first page covers opening hours.',
    'Search engines decide rankings; nothing here guarantees one.',
  ])('leaves honest copy alone: "%s"', (text) => {
    expect(hasRankingPromise(text)).toBe(false);
  });

  it('drops only the promising sentences and empty headings, keeping the rest of the Markdown', () => {
    const { text, removed } = stripRankingPromises(
      [
        '# Sourdough basics',
        '',
        'Bake with a mature starter. This article will help you rank #1 on Google. Feed it daily.',
        '## Get to the first page of Google',
        '- Use rye flour.',
        '- Guaranteed rankings in a week.',
      ].join('\n'),
    );
    expect(removed).toBe(3);
    expect(text).toBe(
      [
        '# Sourdough basics',
        '',
        'Bake with a mature starter. Feed it daily.',
        '- Use rye flour.',
      ].join('\n'),
    );
  });
});
