jest.mock('../common/pdf/pdf-renderer.service', () => ({
  PdfRendererService: class {},
}));

import type { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import type { S3Service } from '../common/storage/s3.service';
import { CustomersExportService } from './customers-export.service';

describe('CustomersExportService (B2: file_url too long)', () => {
  const businessId = '11111111-1111-1111-1111-111111111111';
  const longSignedUrl = `https://bucket.s3.amazonaws.com/x?${'X-Amz-Signature=abc&'.repeat(40)}`;

  function build(logs: { fileUrl: string | null }[] = []) {
    const create = jest.fn().mockResolvedValue({});
    const prisma = {
      client: {
        customer: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'c1',
              name: 'Ann',
              phone: '+14155550100',
              email: null,
              tags: [],
              lifetimeSpend: 10,
              visitCount: 1,
              lastVisitAt: null,
            },
          ]),
        },
        customerExportLog: {
          create,
          findMany: jest.fn().mockResolvedValue(logs),
        },
      },
    };
    const s3 = {
      uploadAndSign: jest.fn().mockResolvedValue(longSignedUrl),
      getSignedDownloadUrl: jest
        .fn()
        .mockImplementation((key: string) =>
          Promise.resolve(`https://signed.example/${key}?sig=1`),
        ),
    };
    const service = new CustomersExportService(
      prisma as unknown as TenantPrismaService,
      s3 as unknown as S3Service,
      {} as never,
    );
    return { service, create, s3 };
  }

  it('logs the short object key (fits VARCHAR(191)) and still returns the signed URL', async () => {
    const { service, create } = build();
    const result = await service.generate(
      businessId,
      'user-1',
      { format: 'csv', fields: ['name', 'phone'] },
      true,
    );
    expect(result.url).toBe(longSignedUrl);
    const stored = (
      (create.mock.calls as unknown[][])[0][0] as { data: { fileUrl: string } }
    ).data.fileUrl;
    expect(stored.startsWith(`customer-exports/${businessId}/`)).toBe(true);
    expect(stored.length).toBeLessThanOrEqual(191);
  });

  it('re-signs stored keys when the history is read, and leaves legacy URLs alone', async () => {
    const key = `customer-exports/${businessId}/1700000000000.csv`;
    const { service, s3 } = build([
      { fileUrl: key },
      { fileUrl: 'https://old.example/legacy.csv' },
      { fileUrl: 'customer-exports/other-business/1.csv' },
    ]);
    const history = await service.history(businessId);
    expect(history[0].fileUrl).toBe(`https://signed.example/${key}?sig=1`);
    expect(history[1].fileUrl).toBe('https://old.example/legacy.csv');
    // Never sign a key outside this business's own folder.
    expect(history[2].fileUrl).toBeNull();
    expect(s3.getSignedDownloadUrl).toHaveBeenCalledTimes(1);
  });
});
