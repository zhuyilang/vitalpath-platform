import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SUBSCRIPTION_PLANS } from '../../assessment/assessment.constants';

export class PayDto {
  @ApiProperty({
    description: 'Assessment session ID whose owning user will be upgraded',
    example: 'demo-free-session-001',
  })
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  sessionId: string;

  @ApiPropertyOptional({
    description: 'Subscription plan code',
    enum: Object.keys(SUBSCRIPTION_PLANS),
    default: 'quarterly_pro',
  })
  @IsOptional()
  @IsString()
  @IsIn(Object.keys(SUBSCRIPTION_PLANS))
  planCode?: string;

  @ApiPropertyOptional({
    description: 'Optional override amount in cents (defaults to plan price)',
    example: 3999,
  })
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(1000000)
  amountCents?: number;

  @ApiPropertyOptional({
    description:
      'Optional idempotency key to prevent duplicate callback processing',
    example: 'idem_checkout_001',
  })
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey?: string;

  @ApiPropertyOptional({
    description: 'Optional receipt email captured at checkout',
    example: 'alex@example.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;
}
