import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateEnrollmentDto {
  @IsString()
  @IsNotEmpty()
  studentId: string;

  @IsString()
  @IsOptional()
  sessionId?: string;

  @IsString()
  @IsOptional()
  courseId?: string;

  @ValidateIf((o) => !o.courseId)
  @IsString()
  @IsNotEmpty()
  language: string;

  @ValidateIf((o) => !o.courseId)
  @IsString()
  @IsNotEmpty()
  level: string;

  @ValidateIf((o) => !o.courseId)
  @IsNumber()
  @IsNotEmpty()
  price: number;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;

  @IsNumber()
  @IsOptional()
  totalPaid?: number;

  @IsNumber()
  @IsOptional()
  totalAmount?: number;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}
