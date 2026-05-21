import {
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class WebPushKeysDto {
  @IsOptional()
  @IsString()
  p256dh?: string;

  @IsOptional()
  @IsString()
  auth?: string;
}

class WebPushSubscriptionDto {
  @IsString()
  endpoint!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => WebPushKeysDto)
  keys?: WebPushKeysDto;

  @IsOptional()
  @IsObject()
  expirationTime?: unknown;
}

export class RegisterWebPushSubscriptionDto {
  @ValidateNested()
  @Type(() => WebPushSubscriptionDto)
  subscription!: WebPushSubscriptionDto;

  @IsOptional()
  @IsString()
  userAgent?: string;
}
