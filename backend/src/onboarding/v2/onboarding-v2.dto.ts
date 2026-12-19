import {
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ArrayMaxSize,
  IsArray,
} from 'class-validator';

export class DetailsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  businessName!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  businessDescription!: string;

  @IsOptional() @IsString() @MaxLength(300) businessWebsite?: string;
  @IsOptional() @IsString() @MaxLength(8) businessCountry?: string;
  @IsOptional() @IsString() @MaxLength(10) dialCode?: string;
  @IsOptional() @IsString() @MaxLength(40) phoneRaw?: string;
  /** Owner ticked the SMS opt-in shown under the phone field. */
  @IsOptional() @IsBoolean() smsConsent?: boolean;
}

export class CategoryDto {
  @IsString() @MaxLength(60) categoryId!: string;
  @IsString() @MaxLength(80) subcategoryId!: string;
}

export class OperationsDto {
  @IsObject() answers!: Record<string, string>;
}

export class TeamDto {
  @IsString() @MaxLength(12) teamSize!: string;
  @IsString() @MaxLength(12) locationsRange!: string;
  @IsOptional() @IsString() @MaxLength(8) businessCountry?: string;
  @IsOptional() @IsString() @MaxLength(200) cityAddress?: string;
}

export class SelectionDto {
  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  selectedModuleIds!: string[];
}

export class StepDto {
  @IsIn([
    'business_details',
    'category',
    'operations',
    'team_locations',
    'workspace_review',
  ])
  step!: string;
}
