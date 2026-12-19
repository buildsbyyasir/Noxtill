import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AiInsightsService } from './ai-insights.service';
import { UpdateInsightStatusDto } from './dto/update-insight-status.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { AiInsightCategory, AiInsightStatus } from '@prisma/client';

@Controller('ai/insights')
export class AiInsightsController {
  constructor(private readonly aiInsightsService: AiInsightsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    // Validated so a bad value is a 400, not a PrismaClientValidationError 500.
    @Query('category', new ParseEnumPipe(AiInsightCategory, { optional: true }))
    category?: AiInsightCategory,
    @Query('status', new ParseEnumPipe(AiInsightStatus, { optional: true }))
    status?: AiInsightStatus,
  ) {
    return this.aiInsightsService.list(user.businessId, category, status);
  }

  @Post(':id/action')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateInsightStatusDto,
  ) {
    return this.aiInsightsService.setStatus(user.businessId, id, dto.status);
  }
}
