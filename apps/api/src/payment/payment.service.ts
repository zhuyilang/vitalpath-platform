import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentStatus, Prisma, SubscriptionStatus } from '@prisma/client';
import { SUBSCRIPTION_PLANS } from '../assessment/assessment.constants';
import { PrismaService } from '../prisma/prisma.service';
import { PayDto } from './dto/pay.dto';

@Injectable()
export class PaymentService {
  constructor(private readonly prisma: PrismaService) {}

  async processSimulatedPayment(dto: PayDto) {
    const planCode = dto.planCode ?? 'quarterly_pro';
    const plan = SUBSCRIPTION_PLANS[planCode];
    if (!plan) {
      throw new BadRequestException({
        code: 'INVALID_PLAN_CODE',
        message: `Unsupported subscription plan '${planCode}'.`,
      });
    }

    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: dto.sessionId },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            id: true,
            email: true,
            subscription: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: `Assessment session '${dto.sessionId}' not found.`,
      });
    }

    const idempotencyKey =
      dto.idempotencyKey ?? `mock_pay:${session.id}:${plan.code}`;
    const amountCents = dto.amountCents ?? plan.amountCents;

    // Idempotent check: return original transaction receipt if already processed
    const existingTx = await this.prisma.paymentTransaction.findUnique({
      where: { idempotencyKey },
    });

    if (existingTx) {
      const latestSub = await this.prisma.subscription.findUnique({
        where: { userId: session.userId },
      });
      return {
        transactionId: existingTx.id,
        sessionId: session.id,
        userId: session.userId,
        planCode: existingTx.planCode,
        amountCents: existingTx.amountCents,
        currency: existingTx.currency,
        paymentStatus: existingTx.status,
        subscriptionStatus: latestSub?.status ?? SubscriptionStatus.ACTIVE,
        expiresAt: latestSub?.expiresAt?.toISOString() ?? null,
        paidAt: existingTx.paidAt.toISOString(),
        idempotentReplay: true,
      };
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000,
    );

    const { transaction, subscription } = await this.prisma.$transaction(
      async (tx) => {
        const createdTx = await tx.paymentTransaction.create({
          data: {
            userId: session.userId,
            sessionId: session.id,
            idempotencyKey,
            amountCents,
            currency: 'USD',
            planCode: plan.code,
            provider: 'mock_gateway',
            status: PaymentStatus.SUCCEEDED,
            paidAt: now,
            rawPayload: {
              simulated: true,
              sessionId: session.id,
              planCode: plan.code,
            } as Prisma.InputJsonValue,
          },
        });

        const updatedSub = await tx.subscription.upsert({
          where: { userId: session.userId },
          create: {
            userId: session.userId,
            status: SubscriptionStatus.ACTIVE,
            planCode: plan.code,
            startedAt: now,
            expiresAt,
          },
          update: {
            status: SubscriptionStatus.ACTIVE,
            planCode: plan.code,
            startedAt: now,
            expiresAt,
          },
        });

        // Keep denormalized user status consistent inside the same DB transaction
        const userUpdateData: Prisma.UserUpdateInput = {
          subscriptionStatus: SubscriptionStatus.ACTIVE,
        };
        if (dto.email && !session.user.email) {
          const emailTaken = await tx.user.findUnique({
            where: { email: dto.email },
            select: { id: true },
          });
          if (!emailTaken) {
            userUpdateData.email = dto.email;
          }
        }

        await tx.user.update({
          where: { id: session.userId },
          data: userUpdateData,
        });

        return { transaction: createdTx, subscription: updatedSub };
      },
    );

    return {
      transactionId: transaction.id,
      sessionId: session.id,
      userId: session.userId,
      planCode: transaction.planCode,
      amountCents: transaction.amountCents,
      currency: transaction.currency,
      paymentStatus: transaction.status,
      subscriptionStatus: subscription.status,
      expiresAt: subscription.expiresAt?.toISOString() ?? null,
      paidAt: transaction.paidAt.toISOString(),
      idempotentReplay: false,
    };
  }
}
