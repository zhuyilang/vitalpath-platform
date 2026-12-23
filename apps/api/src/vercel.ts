import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, Request, Response } from 'express';
import { configureApp } from './app.factory';
import { AppModule } from './app.module';

let cachedExpressApp: Express | null = null;
let bootstrapPromise: Promise<Express> | null = null;

export async function getExpressApp(): Promise<Express> {
  if (cachedExpressApp) return cachedExpressApp;
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const expressApp = express();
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
