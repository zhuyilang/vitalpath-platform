import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  OWNER_COOKIE_NAME,
  signOwnerCookieValue,
} from '../common/security/security.util';
import { SessionOwnershipGuard } from '../subscription/guards/session-ownership.guard';
import {
  RequestWithSubscription,
  SubscriptionContextGuard,
} from '../subscription/guards/subscription-context.guard';
import { AssessmentService } from './assessment.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { SaveStepDto } from './dto/save-step.dto';

@ApiTags('Assessments')
@Controller('api/v1/assessments/sessions')
export class AssessmentController {
  constructor(private readonly assessmentService: AssessmentService) {}

  @Post()
  @ApiOperation({
    summary:
      'Create a new assessment session (or resume latest IN_PROGRESS session) and issue a signed HttpOnly ownership cookie',
  })
  async createOrResume(
    @Body() dto: CreateSessionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.assessmentService.createOrResumeSession(dto);
    res.cookie(OWNER_COOKIE_NAME, signOwnerCookieValue(session.userId), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return session;
  }

  @Get(':sessionId')
  @UseGuards(SessionOwnershipGuard)
  @ApiOperation({
    summary:
      'Recover saved progress, answers, version, and subscription status for an owned session',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-free-session-001' })
  async getSession(@Param('sessionId') sessionId: string) {
    return this.assessmentService.getSession(sessionId);
  }

  @Patch(':sessionId/steps/:stepKey')
  @UseGuards(SessionOwnershipGuard)
  @ApiOperation({
    summary:
      'Incrementally save a single quiz step with strict validation, ownership check, and optional optimistic locking',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-free-session-001' })
  @ApiParam({
    name: 'stepKey',
    enum: [
      'gender',
      'goal',
      'body_metrics',
      'exercise_frequency',
      'lifestyle',
    ],
  })
  async saveStep(
    @Param('sessionId') sessionId: string,
    @Param('stepKey') stepKey: string,
    @Body() dto: SaveStepDto,
  ) {
    return this.assessmentService.saveStep(sessionId, stepKey, dto);
  }

  @Post(':sessionId/calculate')
  @UseGuards(SessionOwnershipGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Run server-side health assessment algorithm, persist result, and return subscription-aware view',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-free-session-001' })
  async calculate(@Param('sessionId') sessionId: string) {
    return this.assessmentService.calculateAndPersist(sessionId);
  }

  @Get(':sessionId/result')
  @UseGuards(SessionOwnershipGuard, SubscriptionContextGuard)
  @ApiOperation({
    summary:
      'Fetch ownership-verified & subscription-gated assessment result (FREE: redacted teaser; ACTIVE: full forecast curve & plan)',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-paid-session-001' })
  async getResult(
    @Param('sessionId') sessionId: string,
    @Req() req: RequestWithSubscription,
  ) {
    return this.assessmentService.getResult(
      sessionId,
      req.subscriptionContext!.status,
    );
  }
}
