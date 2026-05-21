import { IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class UpdateEnrollmentStatusDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  refundAmount?: number;
}
