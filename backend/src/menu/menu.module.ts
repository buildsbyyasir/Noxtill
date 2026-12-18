import { Module } from '@nestjs/common';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';
import { MenuStockService } from './menu-stock.service';

@Module({
  controllers: [MenuController],
  providers: [MenuService, MenuStockService],
  exports: [MenuStockService],
})
export class MenuModule {}
