import { PrismaService } from '../../prisma/prisma.service';
import { AiInsightsService } from '../ai-insights.service';
import { AiInsightsProcessor } from './ai-insights.processor';

// The processor's unscoped `business.findMany()` scans the whole shared test DB;
// under full-suite parallel load that occasionally exceeds Jest's 5000ms default.
jest.setTimeout(20000);

describe('AiInsightsProcessor (UPD-BE-003)', () => {
  let prisma: PrismaService;
  let processor: AiInsightsProcessor;
  let businessId: string;
  let secondBusinessId: string;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const business = await prisma.business.create({
      data: { name: 'Insights Job Biz', slug: `insights-job-${Date.now()}` },
    });
    businessId = business.id;
    // The 'continues past a failure' test needs at least two businesses to exist. Other suites
    // create and delete businesses concurrently, so never rely on leftovers in the shared DB.
    const second = await prisma.business.create({
      data: {
        name: 'Insights Job Biz 2',
        slug: `insights-job-2-${Date.now()}`,
      },
    });
    secondBusinessId = second.id;
  });

  afterAll(async () => {
    await prisma.aiInsight.deleteMany({ where: { businessId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.deleteMany({
        where: { id: { in: [businessId, secondBusinessId] } },
      });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('continues past a business whose generation throws, rather than aborting the whole run', async () => {
    const aiInsightsService = {
      generateForBusiness: jest
        .fn()
        .mockRejectedValueOnce(new Error('boom for the first business'))
        .mockResolvedValue(1),
    };
    processor = new AiInsightsProcessor(
      prisma,
      aiInsightsService as unknown as AiInsightsService,
    );

    await expect(processor.runGeneration()).resolves.toBeUndefined();
    // Every real business in the DB gets attempted regardless of an earlier one throwing —
    // confirmed by the mock being called more than once without the run itself throwing.
    expect(
      aiInsightsService.generateForBusiness.mock.calls.length,
    ).toBeGreaterThan(1);
  });

  it('generates real insight rows for a real business end to end', async () => {
    const generateForBusiness = jest
      .fn()
      .mockImplementation(async (id: string) => {
        if (id !== businessId) return 0;
        await prisma.aiInsight.create({
          data: {
            businessId,
            category: 'sales',
            observation: 'x',
            sourceFigure: 'x',
          },
        });
        return 1;
      });
    processor = new AiInsightsProcessor(prisma, {
      generateForBusiness,
    } as unknown as AiInsightsService);

    await processor.runGeneration();

    const rows = await prisma.aiInsight.findMany({ where: { businessId } });
    expect(rows).toHaveLength(1);
  });
});
