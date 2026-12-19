import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class LoyaltyTierDto {
  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  minSpend!: number;
}

export class CreateLoyaltyProgramDto {
  // LEDGER L5: an empty or blank name was accepted.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsIn(['punch_card', 'tier'])
  type?: 'punch_card' | 'tier';

  @IsOptional()
  @IsInt()
  @Min(1)
  stampsRequired?: number;

  @IsOptional()
  @IsString()
  rewardDescription?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LoyaltyTierDto)
  tiers?: LoyaltyTierDto[];
}
