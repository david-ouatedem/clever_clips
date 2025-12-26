import { Controller, Post, Param, UseGuards, Request } from '@nestjs/common';
import { IngestionService } from './ingestion.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('ingestion')
@UseGuards(JwtAuthGuard)
export class IngestionController {
  constructor(private ingestionService: IngestionService) {}

  @Post('channels/:id/start')
  async startIngestion(@Param('id') channelId: string, @Request() req) {
    return this.ingestionService.startIngestion(channelId);
  }

  @Post('channels/:id/retry')
  async retryFailedVideos(@Param('id') channelId: string, @Request() req) {
    return this.ingestionService.retryFailedVideos(channelId);
  }
}
