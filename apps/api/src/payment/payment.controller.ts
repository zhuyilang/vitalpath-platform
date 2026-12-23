import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { SubscriptionService } from '../subscription/subscription.service';
import { PayDto } from './dto/pay.dto';
import { PaymentService } from './payment.service';

@ApiTags('Payments & Subscriptions')
@Controller()
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  @Post('api/v1/pay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Simulated payment callback — upgrades user subscription to ACTIVE atomically (idempotent)',
  })
  async payV1(@Body() dto: PayDto) {
    return this.paymentService.processSimulatedPayment(dto);
  }

  @Post('pay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Direct /pay alias for simulated payment callback (equivalent to POST /api/v1/pay)',
  })
  async payAlias(@Body() dto: PayDto) {
    return this.paymentService.processSimulatedPayment(dto);
  }

  @Get('api/v1/subscriptions/:sessionId')
  @ApiOperation({
    summary: 'Inspect verified subscription status and payment transaction log',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-paid-session-001' })
  async getSubscription(@Param('sessionId') sessionId: string) {
    return this.subscriptionService.getSubscriptionDetails(sessionId);
  }
}
