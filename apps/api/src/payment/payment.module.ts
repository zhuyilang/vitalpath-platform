import { Module } from '@nestjs/common';
import { SubscriptionModule } from '../subscription/subscription.module';
import { PaymentSignatureGuard } from './guards/payment-signature.guard';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';

@Module({
  imports: [SubscriptionModule],
  controllers: [PaymentController],
  providers: [PaymentService, PaymentSignatureGuard],
  exports: [PaymentService],
})
export class PaymentModule {}
