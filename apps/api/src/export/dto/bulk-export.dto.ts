import { IsArray, ArrayNotEmpty, IsString } from 'class-validator';

export class BulkExportDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  items!: string[];
}
