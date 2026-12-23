import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { verifyPaymentSignature } from '../../common/security/security.util';

@Injectable()
export class PaymentSignatureGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const rawSig = request.headers['x-payment-signature'];
    const rawTs = request.headers['x-payment-timestamp'];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    const timestamp = Array.isArray(rawTs) ? rawTs[0] : rawTs;

    const body = (request.body ?? {}) as Record<string, unknown>;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const planCode =
      typeof body.planCode === 'string' ? body.planCode : undefined;
    const amountCents =
      typeof body.amountCents === 'number' ? body.amountCents : undefined;
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;

    const result = verifyPaymentSignature({
      signature,
      timestamp,
      sessionId,
      planCode,
      amountCents,
      idempotencyKey,
    });

    if (!result.valid) {
      throw new UnauthorizedException({
        code: 'INVALID_PAYMENT_SIGNATURE',
        message: result.reason || 'Invalid or missing payment signature.',
      });
    }

    return true;
  }
}
