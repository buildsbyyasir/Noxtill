import { BRAIN_AI_UNAVAILABLE_MESSAGE } from './business-intelligence.service';

describe('Business Brain unavailable message', () => {
  it('tells the customer to try again, with no server setup or vendor details', () => {
    expect(BRAIN_AI_UNAVAILABLE_MESSAGE).toMatch(/try again/i);
    expect(BRAIN_AI_UNAVAILABLE_MESSAGE).not.toMatch(
      /server|api key|environment|provider|openai|anthropic|gemini|claude/i,
    );
  });
});
