import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class GenerateSchoolDocumentsBatchDto {
  @IsIn(['CERTIFICATE', 'ATTESTATION'])
  type: 'CERTIFICATE' | 'ATTESTATION';

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  enrollmentIds: string[];

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
