import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { BusinessTypesService } from './business-types.service';
import { AiMapBusinessTypeDto } from './dto/ai-map-business-type.dto';
import { Public } from '../common/decorators/public.decorator';

@Controller('business-types')
export class BusinessTypesController {
  constructor(private readonly businessTypesService: BusinessTypesService) {}

  @Public()
  @Get()
  search(@Query('q') q?: string) {
    return this.businessTypesService.search(q);
  }

  // Anonymous and AI-backed: a tight per-IP limit keeps it from being used as a free AI endpoint.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('ai-map')
  aiMap(@Body() dto: AiMapBusinessTypeDto) {
    return this.businessTypesService.aiMap(dto);
  }
}
