import { Controller, Get, Post, Delete, Body, Query, Param, UseGuards, Request } from '@nestjs/common';
import { YoutubeService } from './youtube.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateChannelDto } from './dto/create-channel.dto';
import { SaveVideosDto } from './dto/save-videos.dto';

@Controller('youtube')
@UseGuards(JwtAuthGuard)
export class YoutubeController {
  constructor(private youtubeService: YoutubeService) {}

  @Get('channel')
  async getChannel(@Query('url') url: string) {
    const channelId = this.youtubeService.extractChannelId(url);
    return this.youtubeService.getChannelMetadata(channelId);
  }

  @Get('videos')
  async getVideos(@Query('channelId') channelId: string) {
    return this.youtubeService.getChannelVideos(channelId, 100);
  }

  @Post('channels')
  async createChannel(@Body() createChannelDto: CreateChannelDto, @Request() req) {
    return this.youtubeService.createChannel(req.user.id, createChannelDto.url);
  }

  @Get('channels')
  async getUserChannels(@Request() req) {
    return this.youtubeService.getUserChannels(req.user.id);
  }

  @Get('channels/:id')
  async getChannelById(@Param('id') id: string, @Request() req) {
    return this.youtubeService.getChannelById(id, req.user.id);
  }

  @Post('channels/:id/videos')
  async saveVideos(
    @Param('id') channelId: string,
    @Body() saveVideosDto: SaveVideosDto,
    @Request() req
  ) {
    return this.youtubeService.saveSelectedVideos(
      channelId,
      req.user.id,
      saveVideosDto.videoIds
    );
  }

  @Get('channels/:id/videos')
  async getChannelVideosFromDb(@Param('id') channelId: string, @Request() req) {
    return this.youtubeService.getChannelVideosFromDb(channelId, req.user.id);
  }

  @Delete('channels/:channelId/videos/:videoId')
  async removeVideo(
    @Param('channelId') channelId: string,
    @Param('videoId') videoId: string,
    @Request() req
  ) {
    return this.youtubeService.removeVideo(channelId, videoId, req.user.id);
  }
}
