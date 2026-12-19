import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireCapability } from '../common/decorators/require-capability.decorator';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { ForecastQueryDto } from './dto/forecast-query.dto';
import { FORECAST_DEFAULT_HORIZON } from './forecasting.constants';
import { ForecastingService } from './forecasting.service';

/**
 * AI Forecasting (SIGNAL module 16). Gated by the `forecasting` module switch through
 * `BUSINESS_MODULE_API_PATHS`, and by the same capability as the other money forecasts, because
 * the figures are the business's own sales.
 */
@RequireCapability(CAPABILITIES.PROFIT_VIEW)
@Controller('forecasting')
export class ForecastingController {
  constructor(private readonly forecasting: ForecastingService) {}

  @Get('overview')
  overview(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ForecastQueryDto,
  ) {
    return this.forecasting.overview(
      user.businessId,
      query.horizonDays ?? FORECAST_DEFAULT_HORIZON,
      query.branchId,
    );
  }

  /** Writes a plain-language explanation of the ranges with Noxtill AI (uses AI credits). */
  @Post('explain')
  @HttpCode(200)
  explain(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ForecastQueryDto,
  ) {
    return this.forecasting.explain(
      user.businessId,
      body.horizonDays ?? FORECAST_DEFAULT_HORIZON,
      body.branchId,
    );
  }
}
