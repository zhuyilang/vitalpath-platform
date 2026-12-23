import { PGlite } from '@electric-sql/pglite';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { configureApp } from '../../src/app.factory';
import { AppModule } from '../../src/app.module';
import {
  PRISMA_CLIENT_OPTIONS,
  PrismaService,
} from '../../src/prisma/prisma.service';

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  resetDb: () => Promise<void>;
  close: () => Promise<void>;
}

const MIGRATION_SQL_PATH = join(
  __dirname,
  '../../prisma/migrations/20261222000000_init/migration.sql',
);

export async function createTestApp(): Promise<TestContext> {
  const useExternalPostgres =
    process.env.USE_EXTERNAL_TEST_DB === 'true' ||
    Boolean(process.env.CI && process.env.DATABASE_URL);

  let pglite: PGlite | null = null;
  const builder = Test.createTestingModule({
    imports: [AppModule],
  });

  if (!useExternalPostgres) {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL || 'postgresql://pglite:pglite@localhost:5432/pglite';
    pglite = new PGlite();
    const migrationSql = readFileSync(MIGRATION_SQL_PATH, 'utf8');
    await pglite.exec(migrationSql);

    const adapter = new PrismaPGlite(pglite);
    builder.overrideProvider(PRISMA_CLIENT_OPTIONS).useValue({ adapter });
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app, { enableSwagger: false });
  await app.init();

  const prisma = moduleRef.get(PrismaService);

  const resetDb = async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "payment_transactions", "assessment_results", "assessment_step_answers", "assessment_sessions", "subscriptions", "users" RESTART IDENTITY CASCADE;',
    );
  };

  const close = async () => {
    await app.close();
    if (pglite) {
      await pglite.close();
    }
  };

  return { app, prisma, resetDb, close };
}
