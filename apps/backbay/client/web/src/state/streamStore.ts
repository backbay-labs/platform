// apps/backbay/client/web/src/state/streamStore.ts

import { create } from "zustand";
import type {
  LiveStream,
  StreamChatMessage,
  PlaybackState,
  StreamCategory,
  Streamer,
} from "../types/stream";

interface StreamState {
  // Discovery
  liveStreams: LiveStream[];
  isLoadingStreams: boolean;
  streamsError: string | null;

  // Current playback
  currentStream: LiveStream | null;
  playbackState: PlaybackState;

  // Chat
  chatMessages: StreamChatMessage[];
  isLoadingChat: boolean;

  // Filters
  categoryFilter: StreamCategory | null;

  // Following (local state for now)
  following: string[]; // DIDs

  // Actions - Discovery
  setLiveStreams: (streams: LiveStream[]) => void;
  setStreamsLoading: (loading: boolean) => void;
  setStreamsError: (error: string | null) => void;
  setCategoryFilter: (category: StreamCategory | null) => void;

  // Actions - Playback
  setCurrentStream: (stream: LiveStream | null) => void;
  setPlaybackState: (state: PlaybackState) => void;

  // Actions - Chat
  setChatMessages: (messages: StreamChatMessage[]) => void;
  addChatMessage: (message: StreamChatMessage) => void;
  setChatLoading: (loading: boolean) => void;

  // Actions - Following
  follow: (did: string) => void;
  unfollow: (did: string) => void;
  isFollowing: (did: string) => boolean;

  // Selectors
  getFilteredStreams: () => LiveStream[];
  getFollowingStreams: () => LiveStream[];
  getLiveFollowing: () => LiveStream[];
}

export const useStreamStore = create<StreamState>((set, get) => ({
  // Initial state
  liveStreams: [],
  isLoadingStreams: false,
  streamsError: null,
  currentStream: null,
  playbackState: "idle",
  chatMessages: [],
  isLoadingChat: false,
  categoryFilter: null,
  following: [],

  // Discovery actions
  setLiveStreams: (streams) => set({ liveStreams: streams }),
  setStreamsLoading: (loading) => set({ isLoadingStreams: loading }),
  setStreamsError: (error) => set({ streamsError: error }),
  setCategoryFilter: (category) => set({ categoryFilter: category }),

  // Playback actions
  setCurrentStream: (stream) => set({ currentStream: stream }),
  setPlaybackState: (state) => set({ playbackState: state }),

  // Chat actions
  setChatMessages: (messages) => set({ chatMessages: messages }),
  addChatMessage: (message) =>
    set((state) => ({
      chatMessages: [...state.chatMessages, message].slice(-200), // Keep last 200
    })),
  setChatLoading: (loading) => set({ isLoadingChat: loading }),

  // Following actions
  follow: (did) =>
    set((state) => ({
      following: state.following.includes(did)
        ? state.following
        : [...state.following, did],
    })),
  unfollow: (did) =>
    set((state) => ({
      following: state.following.filter((d) => d !== did),
    })),
  isFollowing: (did) => get().following.includes(did),

  // Selectors
  getFilteredStreams: () => {
    const { liveStreams, categoryFilter } = get();
    if (!categoryFilter) return liveStreams;
    return liveStreams.filter((s) => s.category === categoryFilter);
  },

  getFollowingStreams: () => {
    const { liveStreams, following } = get();
    return liveStreams.filter((s) => following.includes(s.streamer.did));
  },

  getLiveFollowing: () => {
    const { liveStreams, following } = get();
    return liveStreams.filter((s) => following.includes(s.streamer.did));
  },
}));
