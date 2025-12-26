import { Module } from '@nestjs/common';
import { YoutubeService } from './youtube.service';
import { YoutubeController } from './youtube.controller';
import { PrismaService } from '../prisma.service';

@Module({
  providers: [YoutubeService, PrismaService],
  controllers: [YoutubeController],
  exports: [YoutubeService],
})
export class YoutubeModule {}
