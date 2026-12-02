import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateNoteDto {
  @ApiProperty({ example: 'Spoke with hiring manager about system design expectations.' })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content!: string;
}
