import { Module } from '@nestjs/common';
import { SubscriptionModule } from '../subscription/subscription.module';
import { AssessmentController } from './assessment.controller';
import { AssessmentService } from './assessment.service';
import { HealthCalculatorService } from './health-calculator.service';
import { ResultPresenterService } from './result-presenter.service';

@Module({
  imports: [SubscriptionModule],
  controllers: [AssessmentController],
  providers: [
    AssessmentService,
    HealthCalculatorService,
    ResultPresenterService,
  ],
  exports: [AssessmentService, HealthCalculatorService, ResultPresenterService],
})
export class AssessmentModule {}
