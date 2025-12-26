'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { youtube } from '@/lib/api';

interface Video {
  id: string;
  youtubeVideoId: string;
  title: string;
  duration: number;
  publishedAt: string;
  status: string;
}

export default function ManageVideosPage() {
  const router = useRouter();
  const params = useParams();
  const channelId = params.id as string;

  const [selectedVideos, setSelectedVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/auth');
      return;
    }
    fetchSelectedVideos();
  }, [channelId, router]);

  const fetchSelectedVideos = async () => {
    setLoading(true);
    setError('');

    const response = await youtube.getSavedVideos(channelId);
    if (response.error) {
      setError(response.error);
      setLoading(false);
      return;
    }

    setSelectedVideos(response.data || []);
    setLoading(false);
  };

  const handleRemoveVideo = async (videoId: string) => {
    if (!confirm('Are you sure you want to remove this video?')) {
      return;
    }

    setRemoving(videoId);
    setError('');

    const response = await youtube.removeVideo(channelId, videoId);

    if (response.error) {
      setError(response.error);
      setRemoving(null);
      return;
    }

    // Remove from local state
    setSelectedVideos(prev => prev.filter(v => v.id !== videoId));
    setRemoving(null);
  };

  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'text-yellow-600 dark:text-yellow-400 bg-yellow-100 dark:bg-yellow-900/30';
      case 'PROCESSING':
        return 'text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30';
      case 'INDEXED':
        return 'text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30';
      case 'FAILED':
        return 'text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30';
      default:
        return 'text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-900/30';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-300">Loading videos...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 min-h-screen">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Breadcrumb */}
          <nav className="mb-6 flex items-center space-x-2 text-sm">
            <button
              onClick={() => router.push('/')}
              className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
            >
              Channels
            </button>
            <span className="text-gray-400">/</span>
            <span className="text-gray-600 dark:text-gray-300">Manage Videos</span>
          </nav>

          {/* Header */}
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
                Manage Videos
              </h1>
              <p className="text-gray-600 dark:text-gray-300">
                {selectedVideos.length} video{selectedVideos.length !== 1 ? 's' : ''} selected for this channel
              </p>
            </div>
            <button
              onClick={() => router.push(`/channels/${channelId}/videos`)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
            >
              Add More Videos
            </button>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Video List */}
          {selectedVideos.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-12 text-center">
              <p className="text-gray-600 dark:text-gray-300 mb-4">
                No videos selected for this channel yet
              </p>
              <button
                onClick={() => router.push(`/channels/${channelId}/videos`)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200"
              >
                Select Videos
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedVideos.map((video) => (
                <div
                  key={video.id}
                  className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 hover:shadow-lg transition-shadow"
                >
                  <div className="flex items-start gap-4">
                    <img
                      src={`https://img.youtube.com/vi/${video.youtubeVideoId}/mqdefault.jpg`}
                      alt={video.title}
                      className="w-32 h-20 object-cover rounded"
                    />

                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {video.title}
                      </h3>
                      <div className="flex flex-wrap gap-3 text-sm text-gray-600 dark:text-gray-400 mb-2">
                        <span>Duration: {formatDuration(video.duration)}</span>
                        <span>Published: {new Date(video.publishedAt).toLocaleDateString()}</span>
                      </div>
                      <div>
                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${getStatusColor(video.status)}`}>
                          {video.status}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleRemoveVideo(video.id)}
                      disabled={removing === video.id}
                      className="bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                    >
                      {removing === video.id ? 'Removing...' : 'Remove'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
