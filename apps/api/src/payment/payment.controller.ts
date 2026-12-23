import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { SessionOwnershipGuard } from '../subscription/guards/session-ownership.guard';
import { SubscriptionService } from '../subscription/subscription.service';
import { PayDto } from './dto/pay.dto';
import { PaymentSignatureGuard } from './guards/payment-signature.guard';
import { PaymentService } from './payment.service';

@ApiTags('Payments & Subscriptions')
@Controller()
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  @Post('api/v1/pay')
  @UseGuards(PaymentSignatureGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'X-Payment-Timestamp',
    description: 'Unix timestamp in ms (must be within ±5 minutes)',
    required: true,
  })
  @ApiHeader({
    name: 'X-Payment-Signature',
    description:
      'HMAC-SHA256 hex digest of "<timestamp>.<sessionId>.<planCode>.<amountCents>.<idempotencyKey>"',
    required: true,
  })
  @ApiOperation({
    summary:
      'Signed payment callback — verifies HMAC-SHA256 webhook signature and upgrades subscription atomically (idempotent)',
  })
  async payV1(@Body() dto: PayDto) {
    return this.paymentService.processSimulatedPayment(dto);
  }

  @Post('pay')
  @UseGuards(PaymentSignatureGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'X-Payment-Timestamp', required: true })
  @ApiHeader({ name: 'X-Payment-Signature', required: true })
  @ApiOperation({
    summary:
      'Direct /pay alias for signed payment callback (equivalent to POST /api/v1/pay)',
  })
  async payAlias(@Body() dto: PayDto) {
    return this.paymentService.processSimulatedPayment(dto);
  }

  @Get('api/v1/subscriptions/:sessionId')
  @UseGuards(SessionOwnershipGuard)
  @ApiOperation({
    summary: 'Inspect verified subscription status and payment transaction log',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-paid-session-001' })
  async getSubscription(@Param('sessionId') sessionId: string) {
    return this.subscriptionService.getSubscriptionDetails(sessionId);
  }
}
