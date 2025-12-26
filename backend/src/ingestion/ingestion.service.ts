import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { YoutubeTranscript } from 'youtube-transcript';
import { OpenAI } from 'openai';
import { QdrantClient } from '@qdrant/js-client-rest';
import { PrismaService } from '../prisma.service';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);
  private openai: OpenAI;
  private qdrant: QdrantClient;
  private ingestionQueue: Queue;

  constructor(private prisma: PrismaService) {
    // Initialize OpenAI
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    // Initialize Qdrant
    this.qdrant = new QdrantClient({
      url: process.env.QDRANT_URL || 'http://localhost:6333',
      apiKey: process.env.QDRANT_API_KEY,
    });

    // Initialize BullMQ queue
    this.ingestionQueue = new Queue('video-ingestion', {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6380'),
      },
    });
  }

  async startIngestion(channelId: string) {
    const videos = await this.prisma.video.findMany({
      where: { channelId, status: 'PENDING' },
    });

    this.logger.log(`Starting ingestion for ${videos.length} videos in channel ${channelId}`);

    for (const video of videos) {
      await this.ingestionQueue.add('process-video', {
        videoId: video.id,
        youtubeVideoId: video.youtubeVideoId,
      });

      await this.prisma.video.update({
        where: { id: video.id },
        data: { status: 'PROCESSING' },
      });
    }

    return {
      message: `Ingestion started for ${videos.length} videos`,
      videoCount: videos.length,
    };
  }

  async retryFailedVideos(channelId: string) {
    // Reset failed videos to PENDING
    const result = await this.prisma.video.updateMany({
      where: { channelId, status: 'FAILED' },
      data: { status: 'PENDING' },
    });

    this.logger.log(`Reset ${result.count} failed videos to PENDING status for channel ${channelId}`);

    // Start ingestion for the reset videos
    return this.startIngestion(channelId);
  }

  async fetchTranscript(youtubeVideoId: string): Promise<string> {
    try {
      const transcript = await YoutubeTranscript.fetchTranscript(youtubeVideoId);
      return transcript.map(item => item.text).join(' ');
    } catch (error) {
      this.logger.error(`Failed to fetch transcript for ${youtubeVideoId}:`, error.message);
      throw new Error(`Failed to fetch transcript: ${error.message}`);
    }
  }

  cleanTranscript(transcript: string): string {
    // Remove extra whitespace
    let cleaned = transcript.replace(/\s+/g, ' ').trim();

    // Remove common caption artifacts
    cleaned = cleaned.replace(/\[Music\]/gi, '');
    cleaned = cleaned.replace(/\[Applause\]/gi, '');
    cleaned = cleaned.replace(/\[Laughter\]/gi, '');

    return cleaned;
  }

  chunkTranscript(transcript: string, chunkSize: number = 1000, overlap: number = 200): Array<{ text: string; startIndex: number; endIndex: number }> {
    const chunks: Array<{ text: string; startIndex: number; endIndex: number }> = [];
    const words = transcript.split(' ');

    let currentIndex = 0;

    while (currentIndex < words.length) {
      const chunkWords = words.slice(currentIndex, currentIndex + chunkSize);
      const chunkText = chunkWords.join(' ');

      chunks.push({
        text: chunkText,
        startIndex: currentIndex,
        endIndex: currentIndex + chunkWords.length,
      });

      currentIndex += chunkSize - overlap;
    }

    return chunks;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await this.openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      this.logger.error('Failed to generate embedding:', error.message);
      throw new Error(`Failed to generate embedding: ${error.message}`);
    }
  }

  async ensureCollection(collectionName: string) {
    try {
      const collections = await this.qdrant.getCollections();
      const exists = collections.collections.some(c => c.name === collectionName);

      if (!exists) {
        await this.qdrant.createCollection(collectionName, {
          vectors: {
            size: 1536, // text-embedding-3-small dimension
            distance: 'Cosine',
          },
        });
        this.logger.log(`Created collection: ${collectionName}`);
      }
    } catch (error) {
      this.logger.error(`Failed to ensure collection: ${error.message}`);
      throw error;
    }
  }

  async storeEmbeddings(
    channelId: string,
    videoId: string,
    chunks: Array<{ text: string; embedding: number[]; startTime: number; endTime: number }>
  ) {
    const collectionName = `channel_${channelId}`;

    await this.ensureCollection(collectionName);

    const points = chunks.map((chunk, index) => ({
      id: `${videoId}_${index}`,
      vector: chunk.embedding,
      payload: {
        videoId,
        text: chunk.text,
        startTime: chunk.startTime,
        endTime: chunk.endTime,
      },
    }));

    await this.qdrant.upsert(collectionName, {
      wait: true,
      points,
    });

    this.logger.log(`Stored ${chunks.length} embeddings for video ${videoId}`);
  }

  async processVideo(videoId: string, youtubeVideoId: string) {
    try {
      this.logger.log(`Processing video ${videoId} (${youtubeVideoId})`);

      // Fetch transcript
      const rawTranscript = await this.fetchTranscript(youtubeVideoId);
      const cleanedTranscript = this.cleanTranscript(rawTranscript);

      // Chunk transcript
      const chunks = this.chunkTranscript(cleanedTranscript);

      // Get video info for timing
      const video = await this.prisma.video.findUnique({
        where: { id: videoId },
      });

      if (!video) {
        throw new Error('Video not found');
      }

      // Generate embeddings and store
      const embeddedChunks: Array<{
        text: string;
        embedding: number[];
        startTime: number;
        endTime: number;
      }> = [];

      for (const chunk of chunks) {
        const embedding = await this.generateEmbedding(chunk.text);

        // Calculate approximate timing based on chunk position
        const startTime = (chunk.startIndex / chunks.length) * video.duration;
        const endTime = (chunk.endIndex / chunks.length) * video.duration;

        // Save to database
        const transcriptChunk = await this.prisma.transcriptChunk.create({
          data: {
            videoId,
            text: chunk.text,
            startTime,
            endTime,
            embeddingId: `${videoId}_${embeddedChunks.length}`,
          },
        });

        embeddedChunks.push({
          text: chunk.text,
          embedding,
          startTime,
          endTime,
        });
      }

      // Store in Qdrant
      await this.storeEmbeddings(video.channelId, videoId, embeddedChunks);

      // Update video status
      await this.prisma.video.update({
        where: { id: videoId },
        data: { status: 'INDEXED' },
      });

      this.logger.log(`Successfully processed video ${videoId}`);

      return { success: true, chunksProcessed: embeddedChunks.length };
    } catch (error) {
      this.logger.error(`Failed to process video ${videoId}:`, error.message);

      // Update video status to failed
      await this.prisma.video.update({
        where: { id: videoId },
        data: { status: 'FAILED' },
      });

      throw error;
    }
  }
}
