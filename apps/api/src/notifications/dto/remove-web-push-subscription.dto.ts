import { IsString } from 'class-validator';

export class RemoveWebPushSubscriptionDto {
  @IsString()
  endpoint!: string;
}
