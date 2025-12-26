import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async onModuleInit() {
    await this.prisma.$connect();
  }

  async onModuleDestroy() {
    await this.prisma.$disconnect();
  }

  // Proxy all Prisma client properties
  get channel() {
    return this.prisma.channel;
  }

  get user() {
    return this.prisma.user;
  }

  get video() {
    return this.prisma.video;
  }

  get transcriptChunk() {
    return this.prisma.transcriptChunk;
  }
}
