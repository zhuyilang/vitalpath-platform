import { Injectable, NotFoundException } from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ResolvedSubscriptionContext {
  sessionId: string;
  userId: string;
  status: SubscriptionStatus;
  planCode: string | null;
  startedAt: Date | null;
  expiresAt: Date | null;
}

@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveBySessionId(
    sessionId: string,
    now: Date = new Date(),
  ): Promise<ResolvedSubscriptionContext> {
    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            subscriptionStatus: true,
            subscription: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: `Assessment session '${sessionId}' not found.`,
      });
    }

    const sub = session.user.subscription;
    let effectiveStatus: SubscriptionStatus =
      sub?.status ?? session.user.subscriptionStatus ?? SubscriptionStatus.FREE;

    // Enforce real-time expiration check even if background cron has not flipped status yet
    if (
      effectiveStatus === SubscriptionStatus.ACTIVE &&
      sub?.expiresAt &&
      sub.expiresAt.getTime() <= now.getTime()
    ) {
      effectiveStatus = SubscriptionStatus.EXPIRED;
      await this.prisma.$transaction([
        this.prisma.subscription.update({
          where: { userId: session.userId },
          data: { status: SubscriptionStatus.EXPIRED },
        }),
        this.prisma.user.update({
          where: { id: session.userId },
          data: { subscriptionStatus: SubscriptionStatus.EXPIRED },
        }),
      ]);
    }

    return {
      sessionId: session.id,
      userId: session.userId,
      status: effectiveStatus,
      planCode: sub?.planCode ?? null,
      startedAt: sub?.startedAt ?? null,
      expiresAt: sub?.expiresAt ?? null,
    };
  }

  async getSubscriptionDetails(sessionId: string) {
    const ctx = await this.resolveBySessionId(sessionId);
    const payments = await this.prisma.paymentTransaction.findMany({
      where: { userId: ctx.userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        idempotencyKey: true,
        planCode: true,
        amountCents: true,
        currency: true,
        status: true,
        provider: true,
        paidAt: true,
      },
    });

    return {
      sessionId: ctx.sessionId,
      userId: ctx.userId,
      subscriptionStatus: ctx.status,
      planCode: ctx.planCode,
      startedAt: ctx.startedAt?.toISOString() ?? null,
      expiresAt: ctx.expiresAt?.toISOString() ?? null,
      payments,
    };
  }
}
