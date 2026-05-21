import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SendSchoolNotificationDto {
  @IsIn(['OVERDUE', 'DUE_SOON', 'STUDENT_IDS'])
  targetType: 'OVERDUE' | 'DUE_SOON' | 'STUDENT_IDS';

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(['EMAIL', 'WHATSAPP'], { each: true })
  channels: Array<'EMAIL' | 'WHATSAPP'>;

  @IsString()
  @MaxLength(1000)
  message: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  subject?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];
}
