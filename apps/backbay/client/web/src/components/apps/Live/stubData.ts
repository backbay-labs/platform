export interface Channel {
  id: string;
  name: string;
  handle: string;
  avatar: string; // gradient placeholder
  subscribers: number;
  isLive: boolean;
  isVerified: boolean;
  category: string;
}

export interface Video {
  id: string;
  title: string;
  channelId: string;
  channelName: string;
  channelAvatar: string;
  thumbnail: string; // gradient placeholder
  duration: string;
  views: number;
  uploadedAt: string;
  isLive: boolean;
  viewers?: number;
  category: string;
  tags: string[];
}

export interface VideoCategory {
  id: string;
  name: string;
  icon: string;
}

export const videoCategories: VideoCategory[] = [
  { id: 'gaming', name: 'Gaming', icon: '▣' },
  { id: 'dev', name: 'Development', icon: '⟁' },
  { id: 'music', name: 'Music', icon: '♫' },
  { id: 'talk', name: 'Talk Shows', icon: '◎' },
  { id: 'education', name: 'Education', icon: '◈' },
  { id: 'creative', name: 'Creative', icon: '◇' },
];

export const stubChannels: Channel[] = [
  {
    id: 'backbay-official',
    name: 'Backbay Official',
    handle: '@backbay',
    avatar: 'linear-gradient(135deg, #d4a84b 0%, #8b6914 100%)',
    subscribers: 1247000,
    isLive: true,
    isVerified: true,
    category: 'gaming',
  },
  {
    id: 'origin-forge',
    name: 'Origin Forge',
    handle: '@originforge',
    avatar: 'linear-gradient(135deg, #c72c41 0%, #801336 100%)',
    subscribers: 524000,
    isLive: true,
    isVerified: true,
    category: 'dev',
  },
  {
    id: 'glia-streams',
    name: 'Glia Streams',
    handle: '@glia',
    avatar: 'linear-gradient(135deg, #3282b8 0%, #0f4c75 100%)',
    subscribers: 312000,
    isLive: false,
    isVerified: true,
    category: 'education',
  },
  {
    id: 'node-operator',
    name: 'Node Operator',
    handle: '@nodeop',
    avatar: 'linear-gradient(135deg, #2ecc71 0%, #1a8c4a 100%)',
    subscribers: 89000,
    isLive: false,
    isVerified: false,
    category: 'dev',
  },
  {
    id: 'imperium-esports',
    name: 'Imperium Esports',
    handle: '@imperiumgg',
    avatar: 'linear-gradient(135deg, #9b59b6 0%, #6c3483 100%)',
    subscribers: 892000,
    isLive: true,
    isVerified: true,
    category: 'gaming',
  },
  {
    id: 'synthwave-fm',
    name: 'Synthwave FM',
    handle: '@synthwavefm',
    avatar: 'linear-gradient(135deg, #e74c3c 0%, #9b2c2c 100%)',
    subscribers: 456000,
    isLive: true,
    isVerified: false,
    category: 'music',
  },
];

export const stubVideos: Video[] = [
  // Live streams
  {
    id: 'live-1',
    title: 'Backbay Imperium - Season 3 Launch Event',
    channelId: 'backbay-official',
    channelName: 'Backbay Official',
    channelAvatar: 'linear-gradient(135deg, #d4a84b 0%, #8b6914 100%)',
    thumbnail: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    duration: 'LIVE',
    views: 0,
    viewers: 24789,
    uploadedAt: '2026-01-16T00:00:00Z',
    isLive: true,
    category: 'gaming',
    tags: ['Live', 'Gaming', 'Strategy'],
  },
  {
    id: 'live-2',
    title: 'Building a Real-Time Trading Engine with Rust',
    channelId: 'origin-forge',
    channelName: 'Origin Forge',
    channelAvatar: 'linear-gradient(135deg, #c72c41 0%, #801336 100%)',
    thumbnail: 'linear-gradient(135deg, #2d132c 0%, #801336 50%, #1a1a1a 100%)',
    duration: 'LIVE',
    views: 0,
    viewers: 8432,
    uploadedAt: '2026-01-16T00:00:00Z',
    isLive: true,
    category: 'dev',
    tags: ['Live', 'Programming', 'Rust'],
  },
  {
    id: 'live-3',
    title: 'Imperium Championship Finals - Day 2',
    channelId: 'imperium-esports',
    channelName: 'Imperium Esports',
    channelAvatar: 'linear-gradient(135deg, #9b59b6 0%, #6c3483 100%)',
    thumbnail: 'linear-gradient(135deg, #1a1a2e 0%, #9b59b6 50%, #1a1a2e 100%)',
    duration: 'LIVE',
    views: 0,
    viewers: 156234,
    uploadedAt: '2026-01-16T00:00:00Z',
    isLive: true,
    category: 'gaming',
    tags: ['Live', 'Esports', 'Tournament'],
  },
  {
    id: 'live-4',
    title: 'Synthwave Radio - 24/7 Lo-fi Beats',
    channelId: 'synthwave-fm',
    channelName: 'Synthwave FM',
    channelAvatar: 'linear-gradient(135deg, #e74c3c 0%, #9b2c2c 100%)',
    thumbnail: 'linear-gradient(135deg, #1a0a0a 0%, #e74c3c 50%, #1a0a0a 100%)',
    duration: 'LIVE',
    views: 0,
    viewers: 12456,
    uploadedAt: '2026-01-16T00:00:00Z',
    isLive: true,
    category: 'music',
    tags: ['Live', 'Music', 'Radio'],
  },
  // VODs
  {
    id: 'vod-1',
    title: 'How Proof-of-Work Changed Everything: A Deep Dive',
    channelId: 'glia-streams',
    channelName: 'Glia Streams',
    channelAvatar: 'linear-gradient(135deg, #3282b8 0%, #0f4c75 100%)',
    thumbnail: 'linear-gradient(135deg, #0c0032 0%, #190061 50%, #3282b8 100%)',
    duration: '42:18',
    views: 892000,
    uploadedAt: '2026-01-14T12:00:00Z',
    isLive: false,
    category: 'education',
    tags: ['Crypto', 'Education', 'Technology'],
  },
  {
    id: 'vod-2',
    title: 'Void Runners - First Look & Review',
    channelId: 'backbay-official',
    channelName: 'Backbay Official',
    channelAvatar: 'linear-gradient(135deg, #d4a84b 0%, #8b6914 100%)',
    thumbnail: 'linear-gradient(135deg, #2d132c 0%, #801336 50%, #c72c41 100%)',
    duration: '18:24',
    views: 456000,
    uploadedAt: '2026-01-13T18:00:00Z',
    isLive: false,
    category: 'gaming',
    tags: ['Review', 'Gaming', 'Roguelike'],
  },
  {
    id: 'vod-3',
    title: 'Node Setup Tutorial: Running Your Own Validator',
    channelId: 'node-operator',
    channelName: 'Node Operator',
    channelAvatar: 'linear-gradient(135deg, #2ecc71 0%, #1a8c4a 100%)',
    thumbnail: 'linear-gradient(135deg, #0a0a0a 0%, #2ecc71 50%, #0a0a0a 100%)',
    duration: '1:24:56',
    views: 124000,
    uploadedAt: '2026-01-12T10:00:00Z',
    isLive: false,
    category: 'dev',
    tags: ['Tutorial', 'Blockchain', 'DevOps'],
  },
  {
    id: 'vod-4',
    title: 'Imperium Pro League Highlights - Week 8',
    channelId: 'imperium-esports',
    channelName: 'Imperium Esports',
    channelAvatar: 'linear-gradient(135deg, #9b59b6 0%, #6c3483 100%)',
    thumbnail: 'linear-gradient(135deg, #1a1a2e 0%, #9b59b6 50%, #1a1a2e 100%)',
    duration: '32:45',
    views: 678000,
    uploadedAt: '2026-01-11T20:00:00Z',
    isLive: false,
    category: 'gaming',
    tags: ['Esports', 'Highlights', 'Tournament'],
  },
  {
    id: 'vod-5',
    title: 'Making Music with Procedural Generation',
    channelId: 'synthwave-fm',
    channelName: 'Synthwave FM',
    channelAvatar: 'linear-gradient(135deg, #e74c3c 0%, #9b2c2c 100%)',
    thumbnail: 'linear-gradient(135deg, #1a0a0a 0%, #e74c3c 30%, #d4a84b 100%)',
    duration: '56:12',
    views: 234000,
    uploadedAt: '2026-01-10T14:00:00Z',
    isLive: false,
    category: 'music',
    tags: ['Music', 'Tutorial', 'Creative'],
  },
  {
    id: 'vod-6',
    title: 'Aegis Protocol - Complete Walkthrough (No Commentary)',
    channelId: 'backbay-official',
    channelName: 'Backbay Official',
    channelAvatar: 'linear-gradient(135deg, #d4a84b 0%, #8b6914 100%)',
    thumbnail: 'linear-gradient(135deg, #000000 0%, #1a1a2e 50%, #00ff88 100%)',
    duration: '4:23:17',
    views: 1240000,
    uploadedAt: '2026-01-08T12:00:00Z',
    isLive: false,
    category: 'gaming',
    tags: ['Walkthrough', 'Gaming', 'Stealth'],
  },
];

export const liveStreams = stubVideos.filter(v => v.isLive);
export const recentVideos = stubVideos.filter(v => !v.isLive);
export const subscribedChannels = stubChannels.filter(c => ['backbay-official', 'glia-streams', 'imperium-esports'].includes(c.id));
