import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { RecurringInvoiceStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { RequireCapability } from '../common/decorators/require-capability.decorator';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import { RecurringInvoicesService } from './recurring-invoices.service';
import {
  CreateRecurringInvoiceDto,
  UpdateRecurringInvoiceDto,
} from './dto/recurring-invoice.dto';

@Controller('recurring-invoices')
export class RecurringInvoicesController {
  constructor(private readonly service: RecurringInvoicesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: RecurringInvoiceStatus,
  ) {
    return this.service.list(user.businessId, status);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.findOne(user.businessId, id);
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRecurringInvoiceDto,
  ) {
    return this.service.create(user.businessId, user.sub, dto);
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateRecurringInvoiceDto,
  ) {
    return this.service.update(user.businessId, id, dto);
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post(':id/pause')
  pause(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.setStatus(user.businessId, id, 'paused');
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post(':id/resume')
  resume(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.setStatus(user.businessId, id, 'active');
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post(':id/end')
  end(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.setStatus(user.businessId, id, 'ended');
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post(':id/issue-next')
  issueNext(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.service.issueNext(user.businessId, id, user.sub);
  }

  @RequireCapability(CAPABILITIES.FINANCE_MANAGE)
  @Post('run-due')
  runDue(@CurrentUser() user: AuthenticatedUser) {
    return this.service.issueAllDue(user.businessId, user.sub);
  }
}
