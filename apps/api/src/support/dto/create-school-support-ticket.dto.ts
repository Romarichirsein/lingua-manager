import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSchoolSupportTicketDto {
  @IsString()
  @MaxLength(200)
  subject: string;

  @IsString()
  @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsString()
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsString()
  category?: 'TECHNIQUE' | 'FACTURATION' | 'FORMATION' | 'FEATURE' | 'BUG' | 'AUTRE';
}
