import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateStudentPrivacyDto {
  @IsOptional()
  @IsBoolean()
  consentGranted?: boolean;

  @IsOptional()
  @IsDateString()
  consentDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  consentSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
