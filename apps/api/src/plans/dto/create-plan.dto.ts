import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Min,
  IsObject,
  IsBoolean,
} from 'class-validator';

export class CreatePlanDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  displayName?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  priceMonth: number;

  @IsNumber()
  @Min(0)
  priceYear: number;

  @IsNumber()
  @Min(1)
  durationDays: number;

  @IsNumber()
  @IsOptional()
  @Min(1)
  maxStudents?: number;

  @IsObject()
  @IsOptional()
  features?: Record<string, boolean>;

  @IsString()
  @IsOptional()
  badgeColor?: string;

  @IsBoolean()
  @IsOptional()
  isRecommended?: boolean;

  @IsNumber()
  @IsOptional()
  displayOrder?: number;
}

