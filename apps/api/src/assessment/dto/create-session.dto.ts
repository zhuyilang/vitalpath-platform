import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSessionDto {
  @ApiPropertyOptional({
    description:
      'Optional client-persisted anonymous token to associate or resume sessions',
    example: 'anon_8f9c2a1b4d',
  })
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  anonymousToken?: string;

  @ApiPropertyOptional({
    description:
      'If true and anonymousToken matches an IN_PROGRESS session, resumes that session instead of creating a new one',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  resumeLatest?: boolean;

  @ApiPropertyOptional({
    description: 'Optional user email if already known',
    example: 'alex@example.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Optional funnel attribution metadata (e.g., flow, utm_source)',
    example: { flow: '2117', preferredUnit: 'metric' },
  })
  @IsOptional()
  @IsObject()
  extraMetadata?: Record<string, unknown>;
}
