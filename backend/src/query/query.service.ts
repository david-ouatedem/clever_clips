import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAI } from 'openai';
import { QdrantClient } from '@qdrant/js-client-rest';
import { PrismaService } from '../prisma.service';

interface SearchResult {
  text: string;
  videoId: string;
  videoTitle: string;
  startTime: number;
  endTime: number;
  score: number;
}

@Injectable()
export class QueryService {
  private readonly logger = new Logger(QueryService.name);
  private readonly openai: OpenAI;
  private readonly qdrant: QdrantClient;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });

    this.qdrant = new QdrantClient({
      url: this.configService.get<string>('QDRANT_URL'),
    });
  }

  async query(userId: string, channelId: string, question: string) {
    this.logger.log(`Processing query for user ${userId} on channel ${channelId}: "${question}"`);

    // 1. Generate embedding for the question
    const questionEmbedding = await this.generateEmbedding(question);

    // 2. Search Qdrant for similar chunks
    const searchResults = await this.searchSimilarChunks(channelId, questionEmbedding);

    if (searchResults.length === 0) {
      return {
        answer: "I couldn't find any relevant information in the videos to answer your question.",
        sources: [],
      };
    }

    // 3. Generate answer using GPT with retrieved context
    const answer = await this.generateAnswer(question, searchResults);

    return {
      answer,
      sources: searchResults.map(r => ({
        videoId: r.videoId,
        videoTitle: r.videoTitle,
        startTime: r.startTime,
        endTime: r.endTime,
        text: r.text,
        relevanceScore: r.score,
      })),
    };
  }

  private async generateEmbedding(text: string): Promise<number[]> {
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

  private async searchSimilarChunks(
    channelId: string,
    embedding: number[],
    limit: number = 5,
  ): Promise<SearchResult[]> {
    try {
      // Search Qdrant for similar vectors
      const searchResponse = await this.qdrant.search('transcripts', {
        vector: embedding,
        limit,
        filter: {
          must: [
            {
              key: 'channelId',
              match: { value: channelId },
            },
          ],
        },
        with_payload: true,
      });

      // Enrich with video information
      const results: SearchResult[] = [];
      for (const hit of searchResponse) {
        const payload = hit.payload as any;

        // Get video information from database
        const video = await this.prisma.video.findUnique({
          where: { id: payload.videoId },
          select: { title: true },
        });

        if (video) {
          results.push({
            text: payload.text,
            videoId: payload.videoId,
            videoTitle: video.title,
            startTime: payload.startTime,
            endTime: payload.endTime,
            score: hit.score,
          });
        }
      }

      return results;
    } catch (error) {
      this.logger.error('Failed to search similar chunks:', error.message);
      throw new Error(`Failed to search similar chunks: ${error.message}`);
    }
  }

  private async generateAnswer(
    question: string,
    searchResults: SearchResult[],
  ): Promise<string> {
    try {
      // Build context from search results
      const context = searchResults
        .map((r, i) => {
          const timestamp = this.formatTime(r.startTime);
          return `[Source ${i + 1} - "${r.videoTitle}" at ${timestamp}]\n${r.text}`;
        })
        .join('\n\n');

      // Create prompt for GPT
      const systemPrompt = `You are a helpful assistant that answers questions based on YouTube video transcripts.
Use the provided transcript excerpts to answer the user's question.
If the answer is not in the transcripts, say so clearly.
Always cite your sources by mentioning which video and timestamp the information came from.`;

      const userPrompt = `Based on the following transcript excerpts, please answer this question: "${question}"

Transcript excerpts:
${context}`;

      // Call GPT
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      return response.choices[0].message.content || "I couldn't generate a response. Please try again.";
    } catch (error) {
      this.logger.error('Failed to generate answer:', error.message);
      throw new Error(`Failed to generate answer: ${error.message}`);
    }
  }

  private formatTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }
}
