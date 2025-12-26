import { IsString, IsUrl } from 'class-validator';

export class CreateChannelDto {
  @IsString()
  @IsUrl()
  url: string;
}
