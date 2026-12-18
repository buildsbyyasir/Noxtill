import { PoliciesService } from '../common/policies/policies.service';
import { Readable } from 'stream';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { AssistantService } from './assistant.service';
import type { CreateMessageParams } from '../ai/ai-message.types';
import type { AiRouterService } from '../ai/routing/ai-router.service';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppException } from '../common/filters/app.exception';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

function sseStream(
  events: { type: string; [key: string]: unknown }[],
): Readable {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  return Readable.from([Buffer.from(body)]);
}

// Factories, not shared stream instances — a Readable can only be consumed
// once, and each test needs its own fresh copy of these turns.
function toolUseTurn(): Readable {
  return sseStream([
    { type: 'message_start', message: { usage: { input_tokens: 200 } } },
    {
      type: 'content_block_start',
      index: 0,
      content_block: {
        type: 'tool_use',
        id: 'tool_1',
        name: 'get_revenue_today',
        input: {},
      },
    },
    {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'input_json_delta', partial_json: '{}' },
    },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'tool_use' },
      usage: { output_tokens: 10 },
    },
    { type: 'message_stop' },
  ]);
}

function toolUseTurnFor(
  toolUseId: string,
  name: string,
  inputJson: string,
): Readable {
  return sseStream([
    { type: 'message_start', message: { usage: { input_tokens: 10 } } },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'tool_use', id: toolUseId, name, input: {} },
    },
    {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'input_json_delta', partial_json: inputJson },
    },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'tool_use' },
      usage: { output_tokens: 5 },
    },
    { type: 'message_stop' },
  ]);
}

function finalTurn(): Readable {
  return sseStream([
    { type: 'message_start', message: { usage: { input_tokens: 300 } } },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '' },
    },
    {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: 'Revenue today is $200.' },
    },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn' },
      usage: { output_tokens: 8 },
    },
    { type: 'message_stop' },
  ]);
}

/** An owner-equivalent actor: every capability check passes. */
const allowAllPolicies = {
  actorCan: jest.fn().mockResolvedValue(true),
} as unknown as PoliciesService;

describe('AssistantService (BE-074)', () => {
  let prisma: PrismaService;
  let service: AssistantService;
  let businessId: string;
  let userId: string;
  const helpSlug = `assistant-help-test-${Date.now()}`;
  const claude = {
    streamMessage: jest.fn<Promise<Readable>, [CreateMessageParams]>(),
  };
  // The router's stream() wraps the provider stream with route meta.
  const router = {
    stream: async (kind: string, params: CreateMessageParams) => ({
      stream: await claude.streamMessage(params),
      meta: {
        kind,
        operation: 'assistant.business_chat',
        tier: 'hard',
        provider: 'anthropic' as const,
        model: 'test-model',
        usedFallback: false,
        latencyMs: 1,
      },
    }),
  };
  const aiInfra = {
    checkGuardrails: jest.fn().mockResolvedValue(undefined),
    recordUsage: jest.fn().mockResolvedValue(undefined),
    // Usage & Limits: each turn reserves credits first (none owed in this unit spec).
    reserveCredits: jest.fn().mockResolvedValue(null),
    releaseCredits: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    service = new AssistantService(
      tenantPrisma,
      prisma,
      router as unknown as AiRouterService,
      aiInfra as unknown as AiInfraService,
      allowAllPolicies,
    );

    const business = await prisma.business.create({
      data: {
        name: 'Assistant Test Biz',
        slug: `assistant-test-${Date.now()}`,
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    const user = await prisma.user.create({
      data: {
        name: 'Assistant Test User',
        email: `assistant-test-user-${Date.now()}@example.com`,
        passwordHash: 'x',
      },
    });
    userId = user.id;

    await prisma.order.create({
      data: {
        businessId,
        orderNo: 1,
        status: 'completed',
        orderType: 'counter',
        total: 200,
        subtotal: 200,
        createdAt: new Date(),
      },
    });

    await prisma.helpArticle.create({
      data: {
        slug: helpSlug,
        title: 'How the widgetronizer widget works',
        body: 'The widgetronizer widget widgetronizes your gizmos automatically every night at midnight.',
        url: `/help/${helpSlug}`,
      },
    });
    // InnoDB full-text relevance uses inverse document frequency, so a word found in every row
    // scores 0 and MATCH filters it out. An unrelated second article keeps the search realistic
    // when the test database holds no other help articles.
    await prisma.helpArticle.create({
      data: {
        slug: `${helpSlug}-other`,
        title: 'Printing receipts at the counter',
        body: 'Connect a receipt printer and choose it under Settings to print every counter sale.',
        url: `/help/${helpSlug}-other`,
      },
    });
  });

  afterEach(() => {
    claude.streamMessage.mockClear();
    aiInfra.checkGuardrails.mockClear();
    aiInfra.recordUsage.mockClear();
  });

  afterAll(async () => {
    const conversations = await prisma.assistantConversation.findMany({
      where: { businessId },
      select: { id: true },
    });
    await prisma.assistantMessage.deleteMany({
      where: { conversationId: { in: conversations.map((c) => c.id) } },
    });
    await prisma.assistantConversation.deleteMany({ where: { businessId } });
    await prisma.order.deleteMany({ where: { businessId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.helpArticle.deleteMany({
      where: { slug: { in: [helpSlug, `${helpSlug}-other`] } },
    });
    await prisma.$disconnect();
  });

  it('executes a real tool call server-side, tenant-locked, and streams the final grounded answer', async () => {
    claude.streamMessage
      .mockResolvedValueOnce(toolUseTurn())
      .mockResolvedValueOnce(finalTurn());

    const deltas: string[] = [];
    const result = await service.chat(
      businessId,
      userId,
      'How much revenue today?',
      undefined,
      (text) => deltas.push(text),
    );

    expect(deltas.join('')).toBe('Revenue today is $200.');
    expect(result.text).toBe('Revenue today is $200.');
    expect(result.toolCalls).toEqual([
      {
        name: 'get_revenue_today',
        input: {},
        output: { revenue: 200, orders: 1 },
      },
    ]);
    expect(result.conversationId).toBeTruthy();
    expect(aiInfra.checkGuardrails).toHaveBeenCalledTimes(2);
    expect(claude.streamMessage).toHaveBeenCalledTimes(2);
  });

  it('persists both turns of a conversation and lets a follow-up continue it', async () => {
    claude.streamMessage
      .mockResolvedValueOnce(toolUseTurn())
      .mockResolvedValueOnce(finalTurn());

    const first = await service.chat(
      businessId,
      userId,
      'How much revenue today?',
    );
    const stored = await prisma.assistantConversation.findUnique({
      where: { id: first.conversationId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    expect(stored?.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(stored?.messages[1].content).toBe('Revenue today is $200.');

    claude.streamMessage.mockResolvedValueOnce(finalTurn());
    const second = await service.chat(
      businessId,
      userId,
      'And yesterday?',
      first.conversationId,
    );
    expect(second.conversationId).toBe(first.conversationId);

    const messages = claude.streamMessage.mock.calls[2][0].messages;
    expect(messages[0]).toEqual({
      role: 'user',
      content: 'How much revenue today?',
    });
    expect(messages[1]).toEqual({
      role: 'assistant',
      content: 'Revenue today is $200.',
    });
    expect(messages[2]).toEqual({ role: 'user', content: 'And yesterday?' });
  });

  it('lists and deletes a real conversation', async () => {
    claude.streamMessage.mockResolvedValueOnce(finalTurn());
    const { conversationId } = await service.chat(
      businessId,
      userId,
      'List me test',
    );

    const list = await service.listConversations(businessId, userId);
    expect(list.some((c) => c.id === conversationId)).toBe(true);

    await service.deleteConversation(businessId, userId, conversationId);
    await expect(
      service.getConversation(businessId, userId, conversationId),
    ).rejects.toThrow();
  });

  it('never lets the model override which business a tool reads from', async () => {
    claude.streamMessage.mockResolvedValueOnce(
      sseStream([
        { type: 'message_start', message: { usage: { input_tokens: 10 } } },
        {
          type: 'content_block_start',
          index: 0,
          content_block: {
            type: 'tool_use',
            id: 'tool_2',
            name: 'find_customer_by_phone',
            input: {},
          },
        },
        {
          type: 'content_block_delta',
          index: 0,
          delta: {
            type: 'input_json_delta',
            partial_json: '{"phone":"+1000"}',
          },
        },
        { type: 'content_block_stop', index: 0 },
        {
          type: 'message_delta',
          delta: { stop_reason: 'tool_use' },
          usage: { output_tokens: 5 },
        },
        { type: 'message_stop' },
      ]),
    );
    claude.streamMessage.mockResolvedValueOnce(finalTurn());

    const result = await service.chat(
      businessId,
      userId,
      'Find customer +1000',
    );
    expect(result.toolCalls[0]).toEqual({
      name: 'find_customer_by_phone',
      input: { phone: '+1000' },
      output: { found: false },
    });
  });

  it('search_help_docs retrieves a real help article for a matching query', async () => {
    claude.streamMessage.mockResolvedValueOnce(
      toolUseTurnFor('tool_3', 'search_help_docs', '{"query":"widgetronizer"}'),
    );
    claude.streamMessage.mockResolvedValueOnce(finalTurn());

    const result = await service.chat(
      businessId,
      userId,
      'How does the widgetronizer work?',
    );
    const output = result.toolCalls[0].output as {
      found: boolean;
      passages: { title: string; url: string }[];
    };

    expect(result.toolCalls[0].name).toBe('search_help_docs');
    expect(output.found).toBe(true);
    expect(output.passages[0]).toEqual(
      expect.objectContaining({
        title: 'How the widgetronizer widget works',
        url: `/help/${helpSlug}`,
      }),
    );
  });

  it('search_help_docs returns found:false when nothing relevant is indexed', async () => {
    claude.streamMessage.mockResolvedValueOnce(
      toolUseTurnFor(
        'tool_4',
        'search_help_docs',
        '{"query":"zzqx unrelated nonsense topic"}',
      ),
    );
    claude.streamMessage.mockResolvedValueOnce(finalTurn());

    const result = await service.chat(
      businessId,
      userId,
      'zzqx unrelated nonsense topic',
    );
    expect(result.toolCalls[0].output).toEqual({ found: false });
  });

  it('wraps a Claude stream failure as a clean AI_UNAVAILABLE error instead of a raw message', async () => {
    claude.streamMessage.mockRejectedValueOnce(
      new Error('ANTHROPIC_API_KEY is not configured'),
    );

    await expect(
      service.chat(businessId, userId, 'test'),
    ).rejects.toBeInstanceOf(AppException);
  });

  describe("today's bookings tool", () => {
    let productId: string;
    let customerId: string;
    let appointmentId: string;

    beforeAll(async () => {
      const product = await prisma.product.create({
        data: {
          businessId,
          kind: 'service',
          name: 'Assistant Test Haircut',
          durationMin: 30,
        },
      });
      productId = product.id;

      const customer = await prisma.customer.create({
        data: {
          businessId,
          name: 'Assistant Test Customer',
          phone: `+1555${Date.now()}`,
        },
      });
      customerId = customer.id;

      const startsAt = new Date();
      const appointment = await prisma.appointment.create({
        data: {
          businessId,
          serviceId: productId,
          customerId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
          status: 'confirmed',
        },
      });
      appointmentId = appointment.id;
    });

    afterAll(async () => {
      await prisma.appointment.delete({ where: { id: appointmentId } });
      await prisma.customer.delete({ where: { id: customerId } });
      await prisma.product.delete({ where: { id: productId } });
    });

    it('reflects a real appointment starting today', async () => {
      claude.streamMessage.mockResolvedValueOnce(
        toolUseTurnFor('tool_5', 'get_todays_bookings', '{}'),
      );
      claude.streamMessage.mockResolvedValueOnce(finalTurn());

      const result = await service.chat(businessId, userId, "What's on today?");
      expect(result.toolCalls[0]).toEqual({
        name: 'get_todays_bookings',
        input: {},
        output: { count: 1 },
      });
    });
  });
  describe('inside the acting user permissions (S2.3)', () => {
    /** A staff-role actor: holds none of the capabilities the gated tools need. */
    const staffPolicies = {
      actorCan: jest.fn().mockResolvedValue(false),
    } as unknown as PoliciesService;
    let staffService: AssistantService;

    beforeAll(() => {
      const cls = new FakeClsService();
      cls.set(CLS_KEY_BUSINESS_ID, businessId);
      staffService = new AssistantService(
        new TenantPrismaService(prisma, cls as unknown as ClsService),
        prisma,
        router as unknown as AiRouterService,
        aiInfra as unknown as AiInfraService,
        staffPolicies,
      );
    });

    it('never offers a gated tool to the model for a user without the capability', async () => {
      claude.streamMessage.mockResolvedValueOnce(finalTurn());
      await staffService.chat(businessId, userId, 'What was revenue today?');
      const params = claude.streamMessage.mock.calls[0][0];
      const offered = (params.tools ?? []).map((t) => t.name);
      expect(offered).not.toContain('get_revenue_today');
      expect(offered).not.toContain('get_top_debtors');
      expect(offered).not.toContain('get_staff_leaderboard');
      expect(offered).toContain('get_orders_today');
      expect(params.system).toContain('not available to this user');
    });

    it('refuses a gated tool the model calls anyway, without running its query', async () => {
      claude.streamMessage
        .mockResolvedValueOnce(toolUseTurn()) // asks for get_revenue_today
        .mockResolvedValueOnce(finalTurn());
      const result = await staffService.chat(businessId, userId, 'Revenue?');
      expect(result.toolCalls).toHaveLength(1);
      expect(result.toolCalls[0].output).toEqual({
        error:
          'This information is not available to your role. Ask the business owner or a manager.',
      });
    });

    it('lists only the tools the user may use', async () => {
      const staffTools = (await staffService.listTools()).map((t) => t.name);
      const ownerTools = (await service.listTools()).map((t) => t.name);
      expect(staffTools).not.toContain('get_revenue_this_month');
      expect(ownerTools).toContain('get_revenue_this_month');
      expect(ownerTools.length).toBeGreaterThan(staffTools.length);
    });

    it('will not continue another user conversation (no replay of their answers)', async () => {
      claude.streamMessage
        .mockResolvedValueOnce(toolUseTurn())
        .mockResolvedValueOnce(finalTurn());
      const owners = await service.chat(businessId, userId, 'Revenue today?');
      const other = await prisma.user.create({
        data: {
          name: 'Staff',
          email: `assistant-staff-${Date.now()}@example.com`,
          passwordHash: 'x',
        },
      });
      await expect(
        staffService.chat(
          businessId,
          other.id,
          'And now?',
          owners.conversationId,
        ),
      ).rejects.toThrow('Conversation not found');
      await prisma.user.delete({ where: { id: other.id } });
    });
  });
});
