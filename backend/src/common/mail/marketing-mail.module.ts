import { Module } from '@nestjs/common';
import { MarketingMailerService } from './marketing-mailer.service';

/** The marketing email stream (seam C14) — kept apart from every transactional sender. */
@Module({
  providers: [MarketingMailerService],
  exports: [MarketingMailerService],
})
export class MarketingMailModule {}
