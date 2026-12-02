import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApplicationStage } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateStageDto {
  @ApiProperty({ enum: ApplicationStage })
  @IsEnum(ApplicationStage)
  stage!: ApplicationStage;

  @ApiPropertyOptional({ example: 'Passed recruiter screen, moving to tech.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  statusNote?: string;
}
