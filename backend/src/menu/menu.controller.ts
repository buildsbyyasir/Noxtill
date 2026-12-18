import {
  Body,
  Controller,
  Get,
  Param,
  ParseBoolPipe,
  Patch,
  Post,
  Put,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { CostVisibilityInterceptor } from '../common/policies/cost-visibility.interceptor';
import { RequireCapability } from '../common/decorators/require-capability.decorator';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import { MenuService } from './menu.service';
import {
  AdjustIngredientDto,
  CreateIngredientDto,
  SaveModifierGroupsDto,
  SetRecipeDto,
  UpdateIngredientDto,
} from './dto/menu.dto';

/** Ingredients, recipes and menu options. Costs are hidden from roles that can't see cost. */
@Controller('menu')
@UseInterceptors(CostVisibilityInterceptor)
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get('ingredients')
  listIngredients(
    @Query('includeInactive', new ParseBoolPipe({ optional: true }))
    includeInactive?: boolean,
  ) {
    return this.menu.listIngredients(includeInactive ?? false);
  }

  @Post('ingredients')
  createIngredient(@Body() dto: CreateIngredientDto) {
    return this.menu.createIngredient(dto);
  }

  @Patch('ingredients/:id')
  updateIngredient(@Param('id') id: string, @Body() dto: UpdateIngredientDto) {
    return this.menu.updateIngredient(id, dto);
  }

  @Post('ingredients/:id/adjust')
  adjustIngredient(@Param('id') id: string, @Body() dto: AdjustIngredientDto) {
    return this.menu.adjustIngredient(id, dto);
  }

  @Get('ingredients/:id/movements')
  movements(@Param('id') id: string) {
    return this.menu.movements(id);
  }

  @Get('summary')
  summary() {
    return this.menu.summary();
  }

  @Get('pos-config')
  posConfig() {
    return this.menu.posConfig();
  }

  @Get('products/:productId/recipe')
  getRecipe(@Param('productId') productId: string) {
    return this.menu.getRecipe(productId);
  }

  @Put('products/:productId/recipe')
  setRecipe(@Param('productId') productId: string, @Body() dto: SetRecipeDto) {
    return this.menu.setRecipe(productId, dto);
  }

  @Get('products/:productId/modifiers')
  getModifiers(@Param('productId') productId: string) {
    return this.menu.getModifiers(productId);
  }

  /** Options change what an item sells for, so they need the pricing capability. */
  @Put('products/:productId/modifiers')
  @RequireCapability(CAPABILITIES.PRICING_MANAGE)
  saveModifiers(
    @Param('productId') productId: string,
    @Body() dto: SaveModifierGroupsDto,
  ) {
    return this.menu.saveModifiers(productId, dto);
  }
}
