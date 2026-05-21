import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateKnowledgeBaseArticleDto {
  @IsString()
  @MaxLength(180)
  title: string;

  @IsString()
  @MaxLength(120)
  category: string;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  summary?: string;

  @IsString()
  @MaxLength(30000)
  content: string;

  @IsOptional()
  @IsString()
  status?: 'DRAFT' | 'PUBLISHED';

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsArray()
  tags?: string[];
}
