import { Module } from '@nestjs/common';
import { SubscriptionContextGuard } from './guards/subscription-context.guard';
import { SubscriptionService } from './subscription.service';

@Module({
  providers: [SubscriptionService, SubscriptionContextGuard],
  exports: [SubscriptionService, SubscriptionContextGuard],
})
export class SubscriptionModule {}
