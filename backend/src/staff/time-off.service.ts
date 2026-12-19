import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertStaffInBusiness } from './staff-scope.util';
import { STAFF_USER_SAFE_INCLUDE } from './staff.constants';
import { ClsService } from 'nestjs-cls';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_USER_ID } from '../common/tenancy/tenant.constants';
import { CreateTimeOffDto } from './dto/create-time-off.dto';

/** UPD-BE-031. Any staff member may request their own time off; approve/reject is owner/manager-only. */
@Injectable()
export class TimeOffService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly cls: ClsService,
  ) {}

  /**
   * `canManage` (STAFF_MANAGE_SCHEDULE) lets a manager file time off for anyone in the business.
   * Anyone else can only file it for themselves (LEDGER B3).
   */
  async create(businessId: string, dto: CreateTimeOffDto, canManage = false) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    const self = await this.tenantPrisma.client.businessUser.findUnique({
      where: { businessId_userId: { businessId, userId: actorUserId } },
    });
    let staffUserId = dto.staffUserId;
    if (!staffUserId || staffUserId === self?.id) {
      if (!self) {
        throw new NotFoundException('Staff record not found for this account');
      }
      staffUserId = self.id;
    } else if (!canManage) {
      throw new ForbiddenException(
        'You can only request time off for yourself',
      );
    } else {
      await assertStaffInBusiness(
        this.tenantPrisma.client,
        businessId,
        staffUserId,
      );
    }

    return this.tenantPrisma.client.timeOff.create({
      data: {
        businessId,
        staffUserId,
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        reason: dto.reason,
      },
      include: STAFF_USER_SAFE_INCLUDE,
    });
  }

  list(staffUserId?: string) {
    return this.tenantPrisma.client.timeOff.findMany({
      where: { staffUserId },
      orderBy: { startsAt: 'desc' },
      include: STAFF_USER_SAFE_INCLUDE,
    });
  }

  async approve(id: string) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    this.assertUndecided(await this.findOne(id));
    return this.tenantPrisma.client.timeOff.update({
      where: { id },
      data: { approved: true, reviewedByUserId: actorUserId },
      include: STAFF_USER_SAFE_INCLUDE,
    });
  }

  async reject(id: string) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    this.assertUndecided(await this.findOne(id));
    return this.tenantPrisma.client.timeOff.update({
      where: { id },
      data: { approved: false, reviewedByUserId: actorUserId },
      include: STAFF_USER_SAFE_INCLUDE,
    });
  }

  /** LEDGER B9: a decision is final; a rejected request can't be approved later, or the reverse. */
  private assertUndecided(row: { reviewedByUserId: string | null }) {
    if (row.reviewedByUserId) {
      throw new ConflictException('This time off request was already decided');
    }
  }

  async findOne(id: string) {
    const row = await this.tenantPrisma.client.timeOff.findUnique({
      where: { id },
    });
    if (!row) {
      throw new NotFoundException('Time off request not found');
    }
    return row;
  }
}
