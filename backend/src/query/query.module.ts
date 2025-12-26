import { Module } from '@nestjs/common';
import { QueryService } from './query.service';
import { QueryController } from './query.controller';
import { PrismaService } from '../prisma.service';

@Module({
  controllers: [QueryController],
  providers: [QueryService, PrismaService],
})
export class QueryModule {}
