import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { OnboardingV2Controller } from './v2/onboarding-v2.controller';
import { OnboardingV2Service } from './v2/onboarding-v2.service';

@Module({
  imports: [AiModule],
  controllers: [OnboardingController, OnboardingV2Controller],
  providers: [OnboardingService, OnboardingV2Service],
})
export class OnboardingModule {}
