import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';

export const SERIES_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export const SERIES_EDIT_SCOPES = ['this', 'following', 'all'] as const;
export type SeriesEditScope = (typeof SERIES_EDIT_SCOPES)[number];

/** Creates a recurring appointment series. Give either `count` or `until` (or both). */
export class CreateAppointmentSeriesDto {
  @IsString()
  serviceId!: string;

  @IsOptional()
  @IsString()
  staffId?: string;

  /** An existing customer, or a name + phone to find-or-create one (same as a walk-in). */
  @IsOptional()
  @IsString()
  customerId?: string;

  @ValidateIf((o: CreateAppointmentSeriesDto) => !o.customerId)
  @IsString()
  customerName?: string;

  @ValidateIf((o: CreateAppointmentSeriesDto) => !o.customerId)
  @IsString()
  customerPhone?: string;

  /** First occurrence. */
  @IsISO8601()
  startsAt!: string;

  @IsIn(SERIES_FREQUENCIES)
  frequency!: (typeof SERIES_FREQUENCIES)[number];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  interval?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(104)
  count?: number;

  @IsOptional()
  @IsISO8601()
  until?: string;

  /** Book every free date and report the taken ones, instead of refusing the whole series. */
  @IsOptional()
  @IsBoolean()
  skipConflicts?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** Preview: which dates a rule produces and which of them are already taken. Books nothing. */
export class PreviewAppointmentSeriesDto extends CreateAppointmentSeriesDto {}

export class UpdateSeriesOccurrenceDto {
  @IsIn(SERIES_EDIT_SCOPES)
  scope!: SeriesEditScope;

  /** New start for the chosen occurrence; other occurrences in scope move to the same time of day
   * (and by the same number of days). */
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  /** Reassign staff; send null to leave unassigned. */
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @IsString()
  staffUserId?: string | null;
}

export class CancelSeriesOccurrenceDto {
  @IsIn(SERIES_EDIT_SCOPES)
  scope!: SeriesEditScope;
}
