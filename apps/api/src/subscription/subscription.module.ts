import { Module } from '@nestjs/common';
import { SessionOwnershipGuard } from './guards/session-ownership.guard';
import { SubscriptionContextGuard } from './guards/subscription-context.guard';
import { SubscriptionService } from './subscription.service';

@Module({
  providers: [
    SubscriptionService,
    SubscriptionContextGuard,
    SessionOwnershipGuard,
  ],
  exports: [
    SubscriptionService,
    SubscriptionContextGuard,
    SessionOwnershipGuard,
  ],
})
export class SubscriptionModule {}
