import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CheckoutDto {
  @IsString()
  planId: string;

  @IsString()
  @IsIn(['mtn', 'orange', 'MTN', 'ORANGE'])
  provider: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(12)
  durationMonths?: number;
}
