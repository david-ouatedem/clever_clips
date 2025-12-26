import { IsArray, IsString, ArrayMaxSize, ArrayMinSize } from 'class-validator';

export class SaveVideosDto {
  @IsString()
  channelId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'At least one video must be selected' })
  @ArrayMaxSize(50, { message: 'Maximum 50 videos allowed per channel' })
  @IsString({ each: true })
  videoIds: string[];
}
