import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReplySupportTicketDto {
  @IsString()
  @MaxLength(5000)
  message: string;

  @IsOptional()
  @IsString()
  status?: 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
}

