import { Module } from '@nestjs/common';
import { EmailCampaignsService } from './email-campaigns.service';
import { EmailCampaignsController } from './email-campaigns.controller';
import { CustomersModule } from '../../customers/customers.module';
import { MarketingMailModule } from '../../common/mail/marketing-mail.module';

@Module({
  imports: [CustomersModule, MarketingMailModule],
  controllers: [EmailCampaignsController],
  providers: [EmailCampaignsService],
})
export class EmailCampaignsModule {}
