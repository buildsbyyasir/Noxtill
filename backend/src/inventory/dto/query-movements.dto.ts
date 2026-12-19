import { IsIn, IsOptional, IsString } from 'class-validator';
import { StockMovementKind } from '@prisma/client';

/** Every kind the DB can hold (incl. production_consume / production_output) is filterable. */
export const MOVEMENT_KINDS = Object.values(StockMovementKind);

export class QueryMovementsDto {
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsIn(MOVEMENT_KINDS)
  kind?: StockMovementKind;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
