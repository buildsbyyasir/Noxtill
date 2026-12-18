import { PartialType } from '@nestjs/mapped-types';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

export class UpdateProductDto extends PartialType(CreateProductDto) {
  /**
   * LEDGER S2-13: the stock the edit form showed when it opened. When stock has moved since
   * (a sale, a return), the save keeps the live figure unless the user changed stock on purpose,
   * in which case it is refused so they can re-check.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQtyWas?: number;
}
