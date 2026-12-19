import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { OrdersModule } from '../orders/orders.module';
import { CommerceModule } from '../commerce/commerce.module';
import { RecurringInvoicesService } from './recurring-invoices.service';
import { RecurringInvoicesController } from './recurring-invoices.controller';
import { RecurringBillingScheduler } from './recurring-billing.scheduler';
import { RecurringBillingProcessor } from './recurring-billing.processor';
import { RECURRING_BILLING_QUEUE } from './recurring-billing.constants';

@Module({
  imports: [
    OrdersModule,
    CommerceModule,
    BullModule.registerQueue({ name: RECURRING_BILLING_QUEUE }),
  ],
  controllers: [RecurringInvoicesController],
  providers: [
    RecurringInvoicesService,
    RecurringBillingScheduler,
    RecurringBillingProcessor,
  ],
  exports: [RecurringInvoicesService],
})
export class RecurringBillingModule {}
