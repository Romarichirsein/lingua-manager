import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class GenerateSchoolDocumentDto {
  @IsIn(['CERTIFICATE', 'ATTESTATION'])
  type: 'CERTIFICATE' | 'ATTESTATION';

  @IsString()
  enrollmentId: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  issuePlace?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatoryTitle?: string;
}
