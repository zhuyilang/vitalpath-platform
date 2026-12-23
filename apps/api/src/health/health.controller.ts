import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'API root metadata and documentation links' })
  root() {
    return {
      service: 'VitalPath Health Assessment API',
      version: '1.0.0',
      docs: '/api/docs',
      health: '/api/v1/health',
    };
  }

  @Get('api/v1/health')
  @ApiOperation({ summary: 'Service & PostgreSQL connectivity health check' })
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      database: 'connected',
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
