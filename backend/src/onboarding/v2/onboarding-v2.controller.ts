import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { detectCountry } from './detect-country';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/tenancy/auth-context';
import {
  CategoryDto,
  DetailsDto,
  OperationsDto,
  SelectionDto,
  StepDto,
  TeamDto,
} from './onboarding-v2.dto';
import { OnboardingV2Service } from './onboarding-v2.service';

/** Five-screen onboarding. Auth/tenancy come from the global guards; the service enforces owner-only. */
@Controller('onboarding/v2')
export class OnboardingV2Controller {
  constructor(private readonly svc: OnboardingV2Service) {}

  @Get('catalog')
  catalog() {
    return this.svc.catalog();
  }

  /** Visitor's country from the edge's IP geolocation header; `{ country: null }` when it isn't available. */
  @Get('detect-country')
  detectCountry(@Req() req: Request) {
    const hit = detectCountry(req.headers);
    return { country: hit?.country ?? null, source: hit?.source ?? null };
  }

  @Get()
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.svc.get(user);
  }

  @Put('details')
  details(@CurrentUser() user: AuthenticatedUser, @Body() dto: DetailsDto) {
    return this.svc.saveDetails(user, dto);
  }

  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  analyze(@CurrentUser() user: AuthenticatedUser) {
    return this.svc.startAnalysis(user);
  }

  @Put('category')
  category(@CurrentUser() user: AuthenticatedUser, @Body() dto: CategoryDto) {
    return this.svc.confirmCategory(user, dto.categoryId, dto.subcategoryId);
  }

  @Put('operations')
  operations(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OperationsDto,
  ) {
    return this.svc.saveOperations(user, dto.answers);
  }

  @Put('team')
  team(@CurrentUser() user: AuthenticatedUser, @Body() dto: TeamDto) {
    return this.svc.saveTeam(user, dto);
  }

  @Get('preview')
  preview(@CurrentUser() user: AuthenticatedUser) {
    return this.svc.preview(user);
  }

  @Put('selection')
  selection(@CurrentUser() user: AuthenticatedUser, @Body() dto: SelectionDto) {
    return this.svc.saveSelection(user, dto.selectedModuleIds);
  }

  @Put('step')
  step(@CurrentUser() user: AuthenticatedUser, @Body() dto: StepDto) {
    return this.svc.setStep(user, dto.step);
  }

  @Post('provision')
  @HttpCode(HttpStatus.OK)
  provision(@CurrentUser() user: AuthenticatedUser) {
    return this.svc.startProvisioning(user);
  }
}
