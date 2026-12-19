import { HttpStatus } from '@nestjs/common';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppException } from '../common/filters/app.exception';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { SegmentsService } from '../customers/segments.service';
import { SendGateService } from '../messaging/send-gate.service';
import { CampaignsService } from './campaigns.service';

describe('CampaignsService.draftMessage (no database)', () => {
  const complete = jest.fn();
  const service = new CampaignsService(
    {} as unknown as TenantPrismaService,
    {} as unknown as SendGateService,
    {} as unknown as SegmentsService,
    { complete } as unknown as AiInfraService,
  );
  const dto = { objective: 'Weekend offer', audienceLabel: 'All customers' };

  beforeEach(() => complete.mockReset());

  it('returns the trimmed draft from the AI', async () => {
    complete.mockResolvedValue(
      '  Hi {{customerName}}, see you this weekend!  ',
    );
    await expect(service.draftMessage('biz-1', dto)).resolves.toEqual({
      body: 'Hi {{customerName}}, see you this weekend!',
    });
  });

  it('turns a raw provider failure into a 503 AI_UNAVAILABLE, not a 500', async () => {
    complete.mockRejectedValue(
      new Error(
        'No AI provider is configured on this server for this operation',
      ),
    );
    const error: unknown = await service
      .draftMessage('biz-1', dto)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).getStatus()).toBe(
      HttpStatus.SERVICE_UNAVAILABLE,
    );
    expect(JSON.stringify((error as AppException).getResponse())).toContain(
      'AI_UNAVAILABLE',
    );
    expect(JSON.stringify((error as AppException).getResponse())).not.toMatch(
      /provider|configured|server/i,
    );
  });

  it('passes typed limit errors (rate limit, cost cap) through unchanged', async () => {
    const limit = new AppException(
      'AI_RATE_LIMITED',
      'Too many AI requests.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
    complete.mockRejectedValue(limit);
    await expect(service.draftMessage('biz-1', dto)).rejects.toBe(limit);
  });
});
