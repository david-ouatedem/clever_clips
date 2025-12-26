'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { youtube, ingestion } from '@/lib/api';

interface Channel {
  id: string;
  youtubeChannelId: string;
  title: string;
  description: string;
  thumbnail: string;
  createdAt: string;
}

interface VideoStatus {
  total: number;
  pending: number;
  processing: number;
  indexed: number;
  failed: number;
}

export default function Home() {
  const router = useRouter();
  const [channelUrl, setChannelUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [showForm, setShowForm] = useState(true);
  const [videoStatuses, setVideoStatuses] = useState<Record<string, VideoStatus>>({});
  const [processingChannel, setProcessingChannel] = useState<string | null>(null);

  useEffect(() => {
    // Check if user is authenticated
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/auth');
      return;
    }
    // Fetch channels
    fetchChannels();
  }, [router]);

  const fetchChannels = async () => {
    const response = await youtube.getUserChannels();
    if (response.error) {
      setError(response.error);
      return;
    }
    setChannels(response.data || []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const response = await youtube.createChannel(channelUrl);

    if (response.error) {
      setError(response.error);
      setLoading(false);
      return;
    }

    // Add the new channel to the list
    setChannels([response.data, ...channels]);
    setChannelUrl('');
    setLoading(false);
    setShowForm(false);
  };

  const handleAddAnother = () => {
    setShowForm(true);
    setChannelUrl('');
    setError('');
  };

  const fetchVideoStatus = async (channelId: string) => {
    const response = await youtube.getSavedVideos(channelId);
    if (response.error || !response.data) return;

    const videos = response.data;
    const status: VideoStatus = {
      total: videos.length,
      pending: videos.filter((v: any) => v.status === 'PENDING').length,
      processing: videos.filter((v: any) => v.status === 'PROCESSING').length,
      indexed: videos.filter((v: any) => v.status === 'INDEXED').length,
      failed: videos.filter((v: any) => v.status === 'FAILED').length,
    };

    setVideoStatuses(prev => ({ ...prev, [channelId]: status }));
  };

  const handleProcessVideos = async (channelId: string) => {
    setProcessingChannel(channelId);
    setError('');

    const response = await ingestion.startIngestion(channelId);

    if (response.error) {
      setError(response.error);
      setProcessingChannel(null);
      return;
    }

    alert(`Started processing ${response.data.videoCount} videos. This may take a few minutes.`);
    setProcessingChannel(null);

    // Refresh video status
    await fetchVideoStatus(channelId);
  };

  const handleRetryFailedVideos = async (channelId: string) => {
    setProcessingChannel(channelId);
    setError('');

    const response = await ingestion.retryFailedVideos(channelId);

    if (response.error) {
      setError(response.error);
      setProcessingChannel(null);
      return;
    }

    alert(`Retrying ${response.data.videoCount} failed videos. This may take a few minutes.`);
    setProcessingChannel(null);

    // Refresh video status
    await fetchVideoStatus(channelId);
  };

  // Fetch video statuses when channels change
  useEffect(() => {
    channels.forEach(channel => {
      fetchVideoStatus(channel.id);
    });
  }, [channels]);

  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 min-h-screen">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
              My Channels
            </h1>
            <p className="text-gray-600 dark:text-gray-300">
              Manage your YouTube channels and process videos into searchable knowledge
            </p>
          </div>

          {showForm && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-8 mb-8">
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-6">
                Add a YouTube Channel
              </h2>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="channelUrl"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                  >
                    YouTube Channel URL
                  </label>
                  <input
                    type="url"
                    id="channelUrl"
                    value={channelUrl}
                    onChange={(e) => setChannelUrl(e.target.value)}
                    placeholder="https://youtube.com/@channelname"
                    className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent dark:bg-gray-700 dark:text-white"
                    required
                    disabled={loading}
                  />
                  <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                    Enter a YouTube channel URL (e.g., youtube.com/@channel or youtube.com/channel/UC...)
                  </p>
                </div>

                {error && (
                  <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 px-4 py-3 rounded-lg">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !channelUrl}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200"
                >
                  {loading ? 'Adding Channel...' : 'Add Channel'}
                </button>
              </form>
            </div>
          )}

          {channels.length > 0 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">
                  Your Channels
                </h2>
                {!showForm && (
                  <button
                    onClick={handleAddAnother}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                  >
                    Add Another
                  </button>
                )}
              </div>

              {channels.map((channel) => (
                <div
                  key={channel.id}
                  className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 hover:shadow-xl transition-shadow duration-200"
                >
                  <div className="flex items-start space-x-4">
                    {channel.thumbnail && (
                      <img
                        src={channel.thumbnail}
                        alt={channel.title}
                        className="w-24 h-24 rounded-lg object-cover"
                      />
                    )}
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                        {channel.title}
                      </h3>
                      {channel.description && (
                        <p className="text-gray-600 dark:text-gray-300 line-clamp-2 mb-3">
                          {channel.description}
                        </p>
                      )}
                      <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                        Added on {new Date(channel.createdAt).toLocaleDateString()}
                      </p>

                      {/* Video Status */}
                      {videoStatuses[channel.id] && videoStatuses[channel.id].total > 0 && (
                        <div className="mb-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                          <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Video Status: {videoStatuses[channel.id].total} total
                          </p>
                          <div className="flex gap-3 text-xs">
                            {videoStatuses[channel.id].pending > 0 && (
                              <span className="text-yellow-600 dark:text-yellow-400">
                                ⏳ {videoStatuses[channel.id].pending} pending
                              </span>
                            )}
                            {videoStatuses[channel.id].processing > 0 && (
                              <span className="text-blue-600 dark:text-blue-400">
                                ⚙️ {videoStatuses[channel.id].processing} processing
                              </span>
                            )}
                            {videoStatuses[channel.id].indexed > 0 && (
                              <span className="text-green-600 dark:text-green-400">
                                ✓ {videoStatuses[channel.id].indexed} indexed
                              </span>
                            )}
                            {videoStatuses[channel.id].failed > 0 && (
                              <span className="text-red-600 dark:text-red-400">
                                ✗ {videoStatuses[channel.id].failed} failed
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex gap-2 flex-wrap">
                        <button
                          onClick={() => router.push(`/channels/${channel.id}/videos`)}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                        >
                          Select Videos
                        </button>

                        {/* Manage Videos Button - shows when there are videos */}
                        {videoStatuses[channel.id]?.total > 0 && (
                          <button
                            onClick={() => router.push(`/channels/${channel.id}/manage`)}
                            className="bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                          >
                            Manage Videos ({videoStatuses[channel.id].total})
                          </button>
                        )}

                        {/* Process Videos Button - shows when there are pending videos */}
                        {videoStatuses[channel.id]?.pending > 0 && (
                          <button
                            onClick={() => handleProcessVideos(channel.id)}
                            disabled={processingChannel === channel.id}
                            className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                          >
                            {processingChannel === channel.id
                              ? 'Starting...'
                              : `Process ${videoStatuses[channel.id].pending} Videos`
                            }
                          </button>
                        )}

                        {/* Retry Failed Videos Button - shows when there are failed videos */}
                        {videoStatuses[channel.id]?.failed > 0 && (
                          <button
                            onClick={() => handleRetryFailedVideos(channel.id)}
                            disabled={processingChannel === channel.id}
                            className="bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                          >
                            {processingChannel === channel.id
                              ? 'Retrying...'
                              : `Retry ${videoStatuses[channel.id].failed} Failed`
                            }
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {channels.length === 0 && !showForm && (
            <div className="text-center py-12">
              <p className="text-gray-600 dark:text-gray-300 mb-4">
                No channels added yet
              </p>
              <button
                onClick={handleAddAnother}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200"
              >
                Add Your First Channel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
