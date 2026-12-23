import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response.interceptor';

export function configureApp(
  app: INestApplication,
  options: { enableSwagger?: boolean } = {},
): void {
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());

  if (options.enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('VitalPath Health Assessment API')
      .setDescription(
        'Production-grade health assessment quiz funnel, server-side metabolic calculator, subscription gating, and simulated payment callback API.',
      )
      .setVersion('1.0.0')
      .addTag('Assessments', 'Step-by-step quiz persistence, recovery & calculation')
      .addTag('Payments & Subscriptions', 'Simulated /pay callback & subscription lookup')
      .addTag('Health', 'Service & PostgreSQL liveness checks')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      customCssUrl:
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.18.2/swagger-ui.min.css',
      customJs: [
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.18.2/swagger-ui-bundle.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.18.2/swagger-ui-standalone-preset.min.js',
      ],
    });
  }
}
