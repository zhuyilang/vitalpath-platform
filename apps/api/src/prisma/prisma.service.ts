import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { seedDemoSessions } from './seed-demo';

export const PRISMA_CLIENT_OPTIONS = Symbol('PRISMA_CLIENT_OPTIONS');

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(
    @Optional()
    @Inject(PRISMA_CLIENT_OPTIONS)
    options?: Prisma.PrismaClientOptions,
  ) {
    super(options);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();

    const shouldAutoSeed =
      (process.env.USE_PGLITE === 'true' ||
        process.env.AUTO_SEED_DEMO === 'true') &&
      process.env.NODE_ENV !== 'test';

    if (shouldAutoSeed) {
      const existing = await this.assessmentSession.findUnique({
        where: { id: 'demo-paid-session-001' },
        select: { id: true },
      });
      if (!existing) {
        await seedDemoSessions(this);
        this.logger.log(
          'Seeded demo sessions: demo-paid-session-001 (ACTIVE) & demo-free-session-001 (FREE)',
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
