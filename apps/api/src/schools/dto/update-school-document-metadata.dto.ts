import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateSchoolDocumentMetadataDto {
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
