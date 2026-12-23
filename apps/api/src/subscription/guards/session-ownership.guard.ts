import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  OWNER_COOKIE_NAME,
  parseCookieHeader,
  PUBLIC_DEMO_SESSION_IDS,
  verifyOwnerCookieValue,
} from '../../common/security/security.util';
import { PrismaService } from '../../prisma/prisma.service';

export interface RequestWithOwner extends Request {
  verifiedOwnerUserId?: string;
}

@Injectable()
export class SessionOwnershipGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithOwner>();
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

    const session = await this.prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            anonymousToken: true,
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

    // Allow read-only GET showcase access for pre-seeded reviewer demo sessions
    if (
      request.method === 'GET' &&
      PUBLIC_DEMO_SESSION_IDS.has(session.id)
    ) {
      request.verifiedOwnerUserId = session.userId;
      return true;
    }

    // Check 1: Signed HttpOnly ownership cookie (`vp_owner`)
    const cookies = parseCookieHeader(request.headers.cookie);
    const ownerCookie = cookies[OWNER_COOKIE_NAME];
    if (ownerCookie) {
      const cookieUserId = verifyOwnerCookieValue(ownerCookie);
      if (cookieUserId && cookieUserId === session.userId) {
        request.verifiedOwnerUserId = session.userId;
        return true;
      }
    }

    // Check 2: Matching `x-anonymous-token` header (API/Postman/SDK clients)
    const rawToken = request.headers['x-anonymous-token'];
    const tokenHeader = Array.isArray(rawToken) ? rawToken[0] : rawToken;
    if (
      typeof tokenHeader === 'string' &&
      tokenHeader.length > 0 &&
      tokenHeader === session.user.anonymousToken
    ) {
      request.verifiedOwnerUserId = session.userId;
      return true;
    }

    throw new ForbiddenException({
      code: 'SESSION_OWNERSHIP_REQUIRED',
      message:
        'Access denied. You are not authorized to access this assessment session.',
    });
  }
}
