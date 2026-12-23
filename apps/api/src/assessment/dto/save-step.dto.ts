import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsObject, IsOptional, Min } from 'class-validator';

export class SaveStepDto {
  @ApiProperty({
    description:
      'Step-specific payload. Examples: { gender: "FEMALE" } | { goal: "LOSE_WEIGHT" } | { age: 28, heightCm: 165, weightKg: 68, targetWeightKg: 58 } | { exerciseFrequency: "MODERATE" } | { sleepHours: 7, preferredUnit: "metric", email: "user@example.com" }',
    example: { age: 28, heightCm: 165, weightKg: 68, targetWeightKg: 58 },
  })
  @IsObject()
  payload: Record<string, unknown>;

  @ApiPropertyOptional({
    description:
      'Optional optimistic locking version. If provided and mismatched with server version, returns 409 Conflict.',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}
