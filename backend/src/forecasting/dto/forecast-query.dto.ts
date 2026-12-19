import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { FORECAST_HORIZONS } from '../forecasting.constants';

export class ForecastQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(191)
  branchId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsIn([...FORECAST_HORIZONS])
  horizonDays?: number;
}
