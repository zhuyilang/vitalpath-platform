import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { PRISMA_CLIENT_OPTIONS, PrismaService } from './prisma.service';

const logger = new Logger('PrismaModule');

@Global()
@Module({
  providers: [
    {
      provide: PRISMA_CLIENT_OPTIONS,
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        if (config.get<string>('USE_PGLITE') !== 'true') {
          return undefined;
        }

        process.env.DATABASE_URL =
          process.env.DATABASE_URL ||
          'postgresql://pglite:pglite@localhost:5432/vitalpath';

        // Lazy-load PGlite only when explicitly running in zero-Docker local dev mode
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PGlite } = require('@electric-sql/pglite');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PrismaPGlite } = require('pglite-prisma-adapter');

        const dataDir =
          process.env.PGLITE_DATA_DIR || join(process.cwd(), '.pglite-data');
        const pglite = new PGlite(dataDir);
        await pglite.waitReady;

        // Check if schema is already initialized in persistent PGlite storage
        const check = await pglite.query(
          `SELECT to_regclass('public.users') AS tbl;`,
        );
        if (!check.rows?.[0]?.tbl) {
          const candidatePaths = [
            join(
              process.cwd(),
              'prisma/migrations/20261222000000_init/migration.sql',
            ),
            join(
              __dirname,
              '../../prisma/migrations/20261222000000_init/migration.sql',
            ),
          ];
          const sqlPath = candidatePaths.find((p) => existsSync(p));
          if (!sqlPath) {
            throw new Error(
              'Unable to locate initial Prisma migration.sql for local PGlite bootstrap.',
            );
          }
          await pglite.exec(readFileSync(sqlPath, 'utf8'));
          logger.log(`Applied PostgreSQL migration to local PGlite (${dataDir})`);
        }

        logger.log(`Connected to local persistent PGlite PostgreSQL (${dataDir})`);
        return { adapter: new PrismaPGlite(pglite) };
      },
    },
    PrismaService,
  ],
  exports: [PrismaService],
})
export class PrismaModule {}
