import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { AppointmentSeriesService } from './appointment-series.service';
import {
  CancelSeriesOccurrenceDto,
  CreateAppointmentSeriesDto,
  PreviewAppointmentSeriesDto,
  UpdateSeriesOccurrenceDto,
} from './dto/appointment-series.dto';

/** LEDGER recurring appointments. Same global auth/tenancy guards as `/appointments`. */
@Controller('appointment-series')
export class AppointmentSeriesController {
  constructor(private readonly series: AppointmentSeriesService) {}

  @Post('preview')
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PreviewAppointmentSeriesDto,
  ) {
    return this.series.preview(user.businessId, dto);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAppointmentSeriesDto,
  ) {
    return this.series.create(user.businessId, user.sub, dto);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('customerId') customerId?: string,
  ) {
    return this.series.list(user.businessId, customerId);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.series.findOne(user.businessId, id);
  }

  @Patch('occurrences/:appointmentId')
  updateOccurrence(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appointmentId') appointmentId: string,
    @Body() dto: UpdateSeriesOccurrenceDto,
  ) {
    return this.series.updateOccurrence(user.businessId, appointmentId, dto);
  }

  @Post('occurrences/:appointmentId/cancel')
  cancelOccurrence(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appointmentId') appointmentId: string,
    @Body() dto: CancelSeriesOccurrenceDto,
  ) {
    return this.series.cancelOccurrences(
      user.businessId,
      appointmentId,
      dto.scope,
    );
  }
}
