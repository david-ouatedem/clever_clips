'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { youtube, ingestion } from '@/lib/api';

interface Video {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  duration: number;
  viewCount: string;
}

export default function VideoSelectionPage() {
  const router = useRouter();
  const params = useParams();
  const channelId = params.id as string;

  const [videos, setVideos] = useState<Video[]>([]);
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'views'>('date');
  const [excludeShorts, setExcludeShorts] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/auth');
      return;
    }
    fetchVideos();
  }, [channelId, router]);

  const fetchVideos = async () => {
    setLoading(true);
    setError('');

    // First get channel details to get the YouTube channel ID
    const channelResponse = await youtube.getChannelById(channelId);
    if (channelResponse.error) {
      setError(channelResponse.error);
      setLoading(false);
      return;
    }

    const youtubeChannelId = channelResponse.data.youtubeChannelId;

    // Fetch videos from YouTube
    const response = await youtube.getVideos(youtubeChannelId);

    if (response.error) {
      setError(response.error);
      setLoading(false);
      return;
    }

    setVideos(response.data || []);
    setLoading(false);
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

  const toggleVideoSelection = (videoId: string) => {
    const newSelected = new Set(selectedVideoIds);
    if (newSelected.has(videoId)) {
      newSelected.delete(videoId);
    } else {
      if (newSelected.size >= 50) {
        setError('Maximum 50 videos allowed');
        return;
      }
      newSelected.add(videoId);
    }
    setSelectedVideoIds(newSelected);
    setError('');
  };

  const handleSelectAll = () => {
    const filteredVids = getFilteredAndSortedVideos();
    const newSelected = new Set<string>();
    filteredVids.slice(0, 50).forEach(v => newSelected.add(v.id));
    setSelectedVideoIds(newSelected);
  };

  const handleDeselectAll = () => {
    setSelectedVideoIds(new Set());
  };

  const handleSaveVideos = async () => {
    if (selectedVideoIds.size === 0) {
      setError('Please select at least one video');
      return;
    }

    setSaving(true);
    setError('');

    // Save videos
    const response = await youtube.saveVideos(channelId, Array.from(selectedVideoIds));

    if (response.error) {
      setError(response.error);
      setSaving(false);
      return;
    }

    // Start ingestion process
    const ingestionResponse = await ingestion.startIngestion(channelId);

    if (ingestionResponse.error) {
      setError(`Videos saved, but ingestion failed to start: ${ingestionResponse.error}`);
      setSaving(false);
      return;
    }

    setSaving(false);
    alert(`Success! Processing ${ingestionResponse.data.videoCount} videos. This may take a few minutes.`);
    router.push('/');
  };

  const getFilteredAndSortedVideos = () => {
    let filtered = [...videos];

    // Filter out shorts if enabled
    if (excludeShorts) {
      filtered = filtered.filter(v => v.duration >= 60);
    }

    // Sort
    if (sortBy === 'date') {
      filtered.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    } else {
      filtered.sort((a, b) => parseInt(b.viewCount) - parseInt(a.viewCount));
    }

    return filtered;
  };

  const filteredVideos = getFilteredAndSortedVideos();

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
            <span className="text-gray-600 dark:text-gray-300">Select Videos</span>
          </nav>

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
              Select Videos
            </h1>
            <p className="text-gray-600 dark:text-gray-300">
              Choose up to 50 videos to include in your knowledge base
            </p>
          </div>

          {/* Controls */}
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 mb-6">
            <div className="flex flex-wrap gap-4 items-center justify-between">
              <div className="flex gap-4 items-center">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Sort by
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'date' | 'views')}
                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                  >
                    <option value="date">Publish Date</option>
                    <option value="views">View Count</option>
                  </select>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="excludeShorts"
                    checked={excludeShorts}
                    onChange={(e) => setExcludeShorts(e.target.checked)}
                    className="mr-2 h-4 w-4"
                  />
                  <label htmlFor="excludeShorts" className="text-sm text-gray-700 dark:text-gray-300">
                    Exclude Shorts (&lt;60s)
                  </label>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleSelectAll}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
                >
                  Select First 50
                </button>
                <button
                  onClick={handleDeselectAll}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Selected: <span className="font-semibold">{selectedVideoIds.size}</span> / 50
              </p>

              {error && (
                <div className="text-red-600 dark:text-red-400 text-sm">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Video List */}
          <div className="space-y-4 mb-6">
            {filteredVideos.map((video) => (
              <div
                key={video.id}
                className={`bg-white dark:bg-gray-800 rounded-lg shadow p-4 cursor-pointer transition-all ${
                  selectedVideoIds.has(video.id)
                    ? 'ring-2 ring-indigo-500'
                    : 'hover:shadow-lg'
                }`}
                onClick={() => toggleVideoSelection(video.id)}
              >
                <div className="flex items-start gap-4">
                  <input
                    type="checkbox"
                    checked={selectedVideoIds.has(video.id)}
                    onChange={() => toggleVideoSelection(video.id)}
                    className="mt-1 h-5 w-5"
                    onClick={(e) => e.stopPropagation()}
                  />

                  <img
                    src={video.thumbnail}
                    alt={video.title}
                    className="w-32 h-20 object-cover rounded"
                  />

                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                      {video.title}
                    </h3>
                    <div className="flex gap-4 text-sm text-gray-600 dark:text-gray-400">
                      <span>Duration: {formatDuration(video.duration)}</span>
                      <span>Views: {parseInt(video.viewCount).toLocaleString()}</span>
                      <span>Published: {new Date(video.publishedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Save Button */}
          <div className="sticky bottom-4 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
            <button
              onClick={handleSaveVideos}
              disabled={saving || selectedVideoIds.size === 0}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200"
            >
              {saving ? 'Saving...' : `Save ${selectedVideoIds.size} Selected Videos`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
