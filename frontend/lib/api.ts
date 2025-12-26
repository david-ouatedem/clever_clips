const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export interface ApiResponse<T = any> {
  data?: T;
  error?: string;
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const token = localStorage.getItem('token');

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    };

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'An error occurred' }));
      return { error: error.message || 'An error occurred' };
    }

    const data = await response.json();
    return { data };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Network error' };
  }
}

export const auth = {
  register: (email: string, password: string) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => apiRequest('/auth/me'),
};

export const youtube = {
  getChannel: (url: string) =>
    apiRequest(`/youtube/channel?url=${encodeURIComponent(url)}`),

  getVideos: (channelId: string) =>
    apiRequest(`/youtube/videos?channelId=${encodeURIComponent(channelId)}`),

  createChannel: (url: string) =>
    apiRequest('/youtube/channels', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  getUserChannels: () =>
    apiRequest('/youtube/channels'),

  getChannelById: (id: string) =>
    apiRequest(`/youtube/channels/${id}`),

  saveVideos: (channelId: string, videoIds: string[]) =>
    apiRequest(`/youtube/channels/${channelId}/videos`, {
      method: 'POST',
      body: JSON.stringify({ channelId, videoIds }),
    }),

  getSavedVideos: (channelId: string) =>
    apiRequest(`/youtube/channels/${channelId}/videos`),

  removeVideo: (channelId: string, videoId: string) =>
    apiRequest(`/youtube/channels/${channelId}/videos/${videoId}`, {
      method: 'DELETE',
    }),
};

export const ingestion = {
  startIngestion: (channelId: string) =>
    apiRequest(`/ingestion/channels/${channelId}/start`, {
      method: 'POST',
    }),

  retryFailedVideos: (channelId: string) =>
    apiRequest(`/ingestion/channels/${channelId}/retry`, {
      method: 'POST',
    }),
};
