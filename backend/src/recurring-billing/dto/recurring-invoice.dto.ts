import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const RECURRING_INVOICE_FREQUENCIES = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
] as const;
export type RecurringInvoiceFrequencyValue =
  (typeof RECURRING_INVOICE_FREQUENCIES)[number];

/** Money travels as a string ("1500.00") so it is never a float. */
export const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

export class RecurringInvoiceLineDto {
  @IsOptional()
  @IsString()
  productId?: string;

  @IsString()
  @MaxLength(200)
  description!: string;

  @IsInt()
  @Min(1)
  @Max(100000)
  qty!: number;

  @IsString()
  @Matches(MONEY_PATTERN, {
    message: 'unitPrice must be an amount like 1500 or 1500.50',
  })
  unitPrice!: string;
}

export class CreateRecurringInvoiceDto {
  @IsString()
  customerId!: string;

  @IsString()
  @MaxLength(160)
  title!: string;

  @IsIn(RECURRING_INVOICE_FREQUENCIES)
  frequency!: RecurringInvoiceFrequencyValue;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  intervalCount?: number;

  /** First invoice date, YYYY-MM-DD in the business's own time zone. */
  @IsISO8601({ strict: true })
  startDate!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxCycles?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ValidateNested({ each: true })
  @Type(() => RecurringInvoiceLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  lines!: RecurringInvoiceLineDto[];
}

export class UpdateRecurringInvoiceDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxCycles?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => RecurringInvoiceLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  lines?: RecurringInvoiceLineDto[];
}
