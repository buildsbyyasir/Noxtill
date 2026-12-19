import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class InvoiceProjectTimeDto {
  /** Bill only these entries. Leave out to bill every approved billable hour not yet billed. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  @IsString({ each: true })
  entryIds?: string[];

  /** Bill only hours worked on or before this day (YYYY-MM-DD). */
  @IsOptional()
  @IsISO8601({ strict: true })
  upTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
