import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { RecurringObligationFrequency } from '@prisma/client';

export class UpdateRecurringObligationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsIn(Object.values(RecurringObligationFrequency))
  frequency?: RecurringObligationFrequency;

  @IsOptional()
  @IsDateString()
  nextDueDate?: string;

  /** `null` (or an empty string) clears the category; omitted leaves it unchanged. */
  @IsOptional()
  @IsString()
  category?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
