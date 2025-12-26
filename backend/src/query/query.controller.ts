import { Controller, Post, Body, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { QueryService } from './query.service';

class QueryDto {
  channelId: string;
  question: string;
}

@Controller('query')
@UseGuards(JwtAuthGuard)
export class QueryController {
  constructor(private readonly queryService: QueryService) {}

  @Post()
  async query(@Request() req, @Body() queryDto: QueryDto) {
    const userId = req.user.userId;
    const { channelId, question } = queryDto;

    return this.queryService.query(userId, channelId, question);
  }
}
