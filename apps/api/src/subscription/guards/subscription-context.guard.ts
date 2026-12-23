import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ResolvedSubscriptionContext,
  SubscriptionService,
} from '../subscription.service';

export interface RequestWithSubscription extends Request {
  subscriptionContext?: ResolvedSubscriptionContext;
}

@Injectable()
export class SubscriptionContextGuard implements CanActivate {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<RequestWithSubscription>();
    const rawSessionId = request.params?.sessionId;
    const sessionId = Array.isArray(rawSessionId)
      ? rawSessionId[0]
      : rawSessionId;

    if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 128) {
      throw new BadRequestException({
        code: 'INVALID_SESSION_ID',
        message: 'A valid sessionId path parameter is required.',
      });
    }

    // Authoritative DB check: never trust client-supplied headers or query params for subscription_status
    request.subscriptionContext =
      await this.subscriptionService.resolveBySessionId(sessionId);
    return true;
  }
}
