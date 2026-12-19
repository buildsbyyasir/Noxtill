import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/filters/app.exception';
import { STAFF_ERROR_CODES } from './staff.constants';

/** The slice of the tenant-scoped Prisma client this check needs. */
interface BusinessUserReader {
  businessUser: {
    findFirst(args: {
      where: { id: string; businessId: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
}

/**
 * LEDGER B2: a staff id in a request body must belong to the caller's business. Without this a
 * shift, attendance row, time-off, advance, payroll line, timesheet approval or commission payment
 * could be written against another business's employee, who then showed up in this business's
 * lists. `businessId` is matched explicitly (not only through the tenant extension) so the check
 * also holds inside a raw transaction client.
 */
export async function assertStaffInBusiness(
  client: BusinessUserReader,
  businessId: string,
  staffUserId: string | null | undefined,
): Promise<void> {
  if (!staffUserId) return;
  const found = await client.businessUser.findFirst({
    where: { id: staffUserId, businessId },
    select: { id: true },
  });
  if (!found) {
    throw new AppException(
      STAFF_ERROR_CODES.STAFF_NOT_FOUND,
      'That staff member is not part of this business',
      HttpStatus.NOT_FOUND,
    );
  }
}
