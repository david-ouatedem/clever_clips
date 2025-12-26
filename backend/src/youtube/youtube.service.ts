import { Injectable, BadRequestException } from '@nestjs/common';
import { google, youtube_v3 } from 'googleapis';
import { PrismaService } from '../prisma.service';

@Injectable()
export class YoutubeService {
  private youtube: youtube_v3.Youtube;

  constructor(private prisma: PrismaService) {
    this.youtube = google.youtube({
      version: 'v3',
      auth: process.env.YOUTUBE_API_KEY,
    });
  }

  extractChannelId(url: string): string {
    const patterns = [
      /youtube\.com\/channel\/([a-zA-Z0-9_-]+)/,
      /youtube\.com\/@([a-zA-Z0-9_-]+)/,
      /youtube\.com\/c\/([a-zA-Z0-9_-]+)/,
      /youtube\.com\/user\/([a-zA-Z0-9_-]+)/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        return match[1];
      }
    }

    throw new BadRequestException('Invalid YouTube channel URL');
  }

  async getChannelMetadata(channelIdOrUsername: string) {
    try {
      let channelId = channelIdOrUsername;

      if (!channelIdOrUsername.startsWith('UC')) {
        const response = await this.youtube.channels.list({
          part: ['id'],
          forHandle: channelIdOrUsername,
        });

        if (!response.data.items || response.data.items.length === 0) {
          throw new BadRequestException('Channel not found');
        }

        const foundId = response.data.items[0].id;
        if (!foundId) {
          throw new BadRequestException('Channel ID not found');
        }
        channelId = foundId;
      }

      const response = await this.youtube.channels.list({
        part: ['snippet', 'contentDetails', 'statistics'],
        id: [channelId],
      });

      if (!response.data.items || response.data.items.length === 0) {
        throw new BadRequestException('Channel not found');
      }

      const channel = response.data.items[0];

      if (!channel.id || !channel.snippet || !channel.contentDetails || !channel.statistics) {
        throw new BadRequestException('Incomplete channel data');
      }

      return {
        id: channel.id,
        title: channel.snippet.title || '',
        description: channel.snippet.description || '',
        thumbnail: channel.snippet.thumbnails?.default?.url || '',
        subscriberCount: channel.statistics.subscriberCount || '0',
        videoCount: channel.statistics.videoCount || '0',
        uploadsPlaylistId: channel.contentDetails.relatedPlaylists?.uploads || '',
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      console.error('YouTube API Error:', error.message || error);
      throw new BadRequestException(
        error.message || 'Failed to fetch channel metadata'
      );
    }
  }

  async getChannelVideos(channelId: string, maxResults: number = 50) {
    try {
      const channelData = await this.getChannelMetadata(channelId);
      const uploadsPlaylistId = channelData.uploadsPlaylistId;

      const videos: any[] = [];
      let pageToken: string | undefined = undefined;

      while (videos.length < maxResults) {
        const response = await this.youtube.playlistItems.list({
          part: ['snippet', 'contentDetails'],
          playlistId: uploadsPlaylistId,
          maxResults: Math.min(50, maxResults - videos.length),
          pageToken,
        });

        if (!response.data.items || response.data.items.length === 0) {
          break;
        }

        const videoIds = response.data.items
          .map(item => item.contentDetails?.videoId)
          .filter((id): id is string => !!id);

        const detailsResponse = await this.youtube.videos.list({
          part: ['contentDetails', 'snippet', 'statistics'],
          id: videoIds,
        });

        for (const video of detailsResponse.data.items || []) {
          if (!video.contentDetails?.duration) continue;

          const duration = this.parseDuration(video.contentDetails.duration);

          if (duration < 60) {
            continue;
          }

          videos.push({
            id: video.id,
            title: video.snippet?.title || '',
            description: video.snippet?.description || '',
            thumbnail: video.snippet?.thumbnails?.medium?.url || '',
            publishedAt: video.snippet?.publishedAt || new Date().toISOString(),
            duration,
            viewCount: video.statistics?.viewCount || '0',
          });

          if (videos.length >= maxResults) {
            break;
          }
        }

        pageToken = response.data.nextPageToken || undefined;
        if (!pageToken) {
          break;
        }
      }

      return videos;
    } catch (error) {
      throw new BadRequestException('Failed to fetch channel videos');
    }
  }

  private parseDuration(duration: string): number {
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return 0;

    const hours = parseInt(match[1] || '0');
    const minutes = parseInt(match[2] || '0');
    const seconds = parseInt(match[3] || '0');

    return hours * 3600 + minutes * 60 + seconds;
  }

  async createChannel(userId: string, channelUrl: string) {
    const channelIdOrUsername = this.extractChannelId(channelUrl);
    const metadata = await this.getChannelMetadata(channelIdOrUsername);

    if (!metadata.id) {
      throw new BadRequestException('Invalid channel ID');
    }

    // Check if channel already exists for this user
    const existingChannel = await this.prisma.channel.findFirst({
      where: {
        userId,
        youtubeChannelId: metadata.id,
      },
    });

    if (existingChannel) {
      return existingChannel;
    }

    // Create new channel
    return this.prisma.channel.create({
      data: {
        userId,
        youtubeChannelId: metadata.id,
        title: metadata.title || 'Untitled Channel',
        description: metadata.description || null,
        thumbnail: metadata.thumbnail || null,
      },
    });
  }

  async getUserChannels(userId: string) {
    return this.prisma.channel.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getChannelById(channelId: string, userId: string) {
    return this.prisma.channel.findFirst({
      where: {
        id: channelId,
        userId,
      },
    });
  }

  async saveSelectedVideos(channelId: string, userId: string, videoIds: string[]) {
    // Verify channel belongs to user
    const channel = await this.getChannelById(channelId, userId);
    if (!channel) {
      throw new BadRequestException('Channel not found or does not belong to user');
    }

    // Fetch video details from YouTube API
    const detailsResponse = await this.youtube.videos.list({
      part: ['contentDetails', 'snippet', 'statistics'],
      id: videoIds,
    });

    if (!detailsResponse.data.items || detailsResponse.data.items.length === 0) {
      throw new BadRequestException('No valid videos found');
    }

    // Delete existing videos for this channel
    await this.prisma.video.deleteMany({
      where: { channelId },
    });

    // Create video records
    const videos: Array<{
      channelId: string;
      youtubeVideoId: string;
      title: string;
      duration: number;
      publishedAt: Date;
      status: 'PENDING';
    }> = [];
    for (const video of detailsResponse.data.items) {
      if (!video.contentDetails?.duration || !video.snippet) continue;

      const duration = this.parseDuration(video.contentDetails.duration);

      videos.push({
        channelId,
        youtubeVideoId: video.id || '',
        title: video.snippet.title || '',
        duration,
        publishedAt: new Date(video.snippet.publishedAt || new Date()),
        status: 'PENDING',
      });
    }

    if (videos.length === 0) {
      throw new BadRequestException('No valid videos to save');
    }

    // Bulk create videos
    await this.prisma.video.createMany({
      data: videos,
    });

    return {
      message: `Successfully saved ${videos.length} videos`,
      count: videos.length,
    };
  }

  async getChannelVideosFromDb(channelId: string, userId: string) {
    // Verify channel belongs to user
    const channel = await this.getChannelById(channelId, userId);
    if (!channel) {
      throw new BadRequestException('Channel not found or does not belong to user');
    }

    return this.prisma.video.findMany({
      where: { channelId },
      orderBy: { publishedAt: 'desc' },
    });
  }

  async removeVideo(channelId: string, videoId: string, userId: string) {
    // Verify channel belongs to user
    const channel = await this.getChannelById(channelId, userId);
    if (!channel) {
      throw new BadRequestException('Channel not found or does not belong to user');
    }

    // Delete the video (will cascade delete transcript chunks)
    await this.prisma.video.delete({
      where: { id: videoId },
    });

    return {
      message: 'Video removed successfully',
    };
  }
}
