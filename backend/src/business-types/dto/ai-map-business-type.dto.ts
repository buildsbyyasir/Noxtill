import { IsString, MaxLength, MinLength } from 'class-validator';

export class AiMapBusinessTypeDto {
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description!: string;
}
