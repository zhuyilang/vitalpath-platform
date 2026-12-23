import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, NextFunction, Request, Response } from 'express';
import { configureApp } from './app.factory';
import { AppModule } from './app.module';

let cachedExpressApp: Express | null = null;
let bootstrapPromise: Promise<Express> | null = null;

export async function getExpressApp(): Promise<Express> {
  if (cachedExpressApp) return cachedExpressApp;
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const expressApp = express();
      expressApp.use((req: Request, _res: Response, next: NextFunction) => {
        const contentType = String(
          req.headers['content-type'] || '',
        ).toLowerCase();
        if (contentType.includes('application/json')) {
          if (Buffer.isBuffer(req.body)) {
            const raw = req.body.toString('utf8').trim();
            try {
              req.body = raw ? JSON.parse(raw) : {};
            } catch {
              // ignore malformed JSON
            }
          } else if (typeof req.body === 'string') {
            const raw = req.body.trim();
            try {
              req.body = raw ? JSON.parse(raw) : {};
            } catch {
              // ignore malformed JSON
            }
          }
        }
        next();
      });

      const app = await NestFactory.create(
        AppModule,
        new ExpressAdapter(expressApp),
      );
      configureApp(app, { enableSwagger: true });
      await app.init();
      cachedExpressApp = expressApp;
      return expressApp;
    })();
  }
  return bootstrapPromise;
}

export default async function handler(req: Request, res: Response) {
  const expressApp = await getExpressApp();
  return expressApp(req, res);
}
