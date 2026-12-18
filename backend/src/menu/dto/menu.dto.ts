import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { INGREDIENT_MOVEMENT_KINDS } from '../menu.constants';

/** Quantities are exact decimal strings (up to 3 places), never floats. */
export const QTY = /^\d{1,10}(\.\d{1,3})?$/;
export const SIGNED_QTY = /^-?\d{1,10}(\.\d{1,3})?$/;
export const UNIT_COST = /^\d{1,8}(\.\d{1,4})?$/;
export const SIGNED_MONEY = /^-?\d{1,9}(\.\d{1,2})?$/;

export class CreateIngredientDto {
  @IsString() @Length(1, 120) name!: string;
  @IsString() @Length(1, 16) unit!: string;
  @IsOptional()
  @Matches(UNIT_COST, {
    message: 'costPerUnit must be a number with up to 4 decimals',
  })
  costPerUnit?: string;
  @IsOptional()
  @Matches(QTY, {
    message: 'reorderLevel must be a number with up to 3 decimals',
  })
  reorderLevel?: string;
  @IsOptional()
  @Matches(QTY, { message: 'onHandQty must be a number with up to 3 decimals' })
  onHandQty?: string;
}

export class UpdateIngredientDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsString() @Length(1, 16) unit?: string;
  @IsOptional() @Matches(UNIT_COST) costPerUnit?: string;
  @IsOptional() @Matches(QTY) reorderLevel?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class AdjustIngredientDto {
  /** receive / waste: qty is added / taken; adjust: qty is signed; count: qty is the new on-hand. */
  @IsIn(INGREDIENT_MOVEMENT_KINDS.filter((k) => k !== 'sale'))
  kind!: 'receive' | 'adjust' | 'waste' | 'count';
  @Matches(SIGNED_QTY, {
    message: 'qty must be a number with up to 3 decimals',
  })
  qty!: string;
  @IsOptional() @IsString() @Length(0, 255) note?: string;
  /** Optional new cost per unit when receiving stock. */
  @IsOptional() @Matches(UNIT_COST) costPerUnit?: string;
}

export class RecipeLineDto {
  @IsString() ingredientId!: string;
  @Matches(QTY, { message: 'qty must be a number with up to 3 decimals' })
  qty!: string;
}

export class SetRecipeDto {
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  lines!: RecipeLineDto[];
}

export class ModifierIngredientDto {
  @IsString() ingredientId!: string;
  @Matches(SIGNED_QTY, {
    message: 'qtyDelta must be a number with up to 3 decimals',
  })
  qtyDelta!: string;
}

export class ModifierDto {
  @IsOptional() @IsString() id?: string;
  @IsString() @Length(1, 80) name!: string;
  @Matches(SIGNED_MONEY, {
    message: 'priceDelta must be an amount with up to 2 decimals',
  })
  priceDelta!: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ModifierIngredientDto)
  ingredients?: ModifierIngredientDto[];
}

export class ModifierGroupDto {
  @IsOptional() @IsString() id?: string;
  @IsString() @Length(1, 80) name!: string;
  @IsInt() @Min(0) @Max(20) minSelect!: number;
  /** 0 means no upper limit. */
  @IsInt() @Min(0) @Max(20) maxSelect!: number;
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ModifierDto)
  modifiers!: ModifierDto[];
}

export class SaveModifierGroupsDto {
  @IsArray()
  @ArrayMaxSize(15)
  @ValidateNested({ each: true })
  @Type(() => ModifierGroupDto)
  groups!: ModifierGroupDto[];
}
