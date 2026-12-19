import { IsNumber, IsOptional, Max, Min, ValidateIf } from 'class-validator';

/** Credit Limits screen (C-4): set or clear one customer's own credit limit. `null` clears it, so
 * the business default (`credit.defaultLimit`) applies again. */
export class SetCreditLimitDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999)
  creditLimit!: number | null;
}
