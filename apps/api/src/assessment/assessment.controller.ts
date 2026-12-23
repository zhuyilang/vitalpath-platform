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
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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
      'Create a new assessment session (or resume latest IN_PROGRESS session by anonymousToken)',
  })
  async createOrResume(@Body() dto: CreateSessionDto) {
    return this.assessmentService.createOrResumeSession(dto);
  }

  @Get(':sessionId')
  @ApiOperation({
    summary:
      'Recover saved progress, answers, version, and subscription status for a session',
  })
  @ApiParam({ name: 'sessionId', example: 'demo-free-session-001' })
  async getSession(@Param('sessionId') sessionId: string) {
    return this.assessmentService.getSession(sessionId);
  }

  @Patch(':sessionId/steps/:stepKey')
  @ApiOperation({
    summary:
      'Incrementally save a single quiz step with strict validation and optional optimistic locking',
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
  @UseGuards(SubscriptionContextGuard)
  @ApiOperation({
    summary:
      'Fetch subscription-gated assessment result (FREE: redacted teaser; ACTIVE: full forecast curve & plan)',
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
