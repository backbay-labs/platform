export interface Game {
  id: string;
  title: string;
  developer: string;
  publisher: string;
  genre: string[];
  tags: string[];
  price: number;
  discountPercent?: number;
  releaseDate: string;
  rating: number; // 0-100
  reviewCount: number;
  description: string;
  shortDescription: string;
  coverImage: string; // placeholder color/gradient
  installed: boolean;
  owned: boolean;
  hoursPlayed?: number;
  lastPlayed?: string;
  achievements?: { unlocked: number; total: number };
  size: string; // e.g. "42.3 GB"
  launchUrl?: string; // External URL for browser-based games
}

export interface GameCategory {
  id: string;
  name: string;
  icon: string;
}

export const gameCategories: GameCategory[] = [
  { id: 'action', name: 'Action', icon: '⚔' },
  { id: 'rpg', name: 'RPG', icon: '⚗' },
  { id: 'strategy', name: 'Strategy', icon: '♟' },
  { id: 'simulation', name: 'Simulation', icon: '⚙' },
  { id: 'indie', name: 'Indie', icon: '◇' },
  { id: 'multiplayer', name: 'Multiplayer', icon: '◈' },
  { id: 'educational', name: 'Educational', icon: '📚' },
];

export const stubGames: Game[] = [
  {
    id: 'openrct2-parkops',
    title: 'OpenRCT2 ParkOps',
    developer: 'OpenRCT2',
    publisher: 'Backbay Play',
    genre: ['Simulation', 'Strategy'],
    tags: ['Theme Park', 'Management', 'Agent Ops', 'Classic'],
    price: 0,
    releaseDate: '2026-02-01',
    rating: 92,
    reviewCount: 4120,
    description: 'Agent-enabled RollerCoaster Tycoon operations layer. Tune pricing, staffing, and park flow with explicit control APIs.',
    shortDescription: 'Agent-enabled park operations for a classic sim',
    coverImage: 'linear-gradient(135deg, #0b2b26 0%, #16524a 50%, #2b8a7b 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 12,
    lastPlayed: '2026-01-18T03:30:00Z',
    achievements: { unlocked: 3, total: 24 },
    size: '1.6 GB',
  },
  {
    id: 'bbdoom-aegis-drill',
    title: 'BB DOOM: Aegis Drill',
    developer: 'Backbay Industries',
    publisher: 'Backbay Play',
    genre: ['Action', 'FPS'],
    tags: ['Shooter', 'Retro', 'Agent Ops', 'Single-player'],
    price: 0,
    releaseDate: '2026-01-15',
    rating: 88,
    reviewCount: 1847,
    description: 'Agent-enabled DOOM gameplay with the Aegis Drill scenario. Control movement, combat, and objectives through explicit RPC APIs powered by GZDoom with LiveKit video streaming.',
    shortDescription: 'Agent-controlled FPS with GZDoom streaming',
    coverImage: 'linear-gradient(135deg, #1a0505 0%, #4a1010 50%, #8b0000 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 8,
    lastPlayed: '2026-01-17T22:15:00Z',
    achievements: { unlocked: 5, total: 18 },
    size: '2.1 GB',
  },
  {
    id: 'backbay-imperium',
    title: 'Backbay Imperium',
    developer: 'Backbay Industries',
    publisher: 'Backbay Industries',
    genre: ['Strategy', 'Simulation'],
    tags: ['Building', 'Economy', 'Multiplayer', 'Procedural'],
    price: 0,
    releaseDate: '2026-01-01',
    rating: 94,
    reviewCount: 12847,
    description: 'Build your empire in this procedurally generated world. Command legions, manage resources, and forge alliances in a living universe powered by verified autonomous agents.',
    shortDescription: 'Build your empire in a procedurally generated world',
    coverImage: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 247,
    lastPlayed: '2026-01-16T01:30:00Z',
    achievements: { unlocked: 42, total: 120 },
    size: '24.7 GB',
  },
  {
    id: 'void-runners',
    title: 'Void Runners',
    developer: 'Origin Forge',
    publisher: 'Backbay Industries',
    genre: ['Action', 'RPG'],
    tags: ['Roguelike', 'Fast-paced', 'Co-op', 'Sci-Fi'],
    price: 29.99,
    discountPercent: 40,
    releaseDate: '2025-11-15',
    rating: 89,
    reviewCount: 8234,
    description: 'Dash through procedurally generated voids, collect artifacts, and survive the entropy. Each run is unique, every death teaches.',
    shortDescription: 'Roguelike action through procedural voids',
    coverImage: 'linear-gradient(135deg, #2d132c 0%, #801336 50%, #c72c41 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 86,
    lastPlayed: '2026-01-14T22:15:00Z',
    achievements: { unlocked: 28, total: 65 },
    size: '12.3 GB',
  },
  {
    id: 'citadel-defense',
    title: 'Citadel Defense',
    developer: 'Forge Depths Studio',
    publisher: 'Backbay Industries',
    genre: ['Strategy', 'Tower Defense'],
    tags: ['Tactics', 'Single-player', 'Medieval', 'Waves'],
    price: 14.99,
    releaseDate: '2025-08-20',
    rating: 82,
    reviewCount: 3421,
    description: 'Defend your citadel against endless waves of invaders. Build towers, train units, and deploy powerful spells.',
    shortDescription: 'Strategic tower defense with medieval flair',
    coverImage: 'linear-gradient(135deg, #1b262c 0%, #0f4c75 50%, #3282b8 100%)',
    installed: false,
    owned: true,
    hoursPlayed: 24,
    lastPlayed: '2025-12-28T18:00:00Z',
    achievements: { unlocked: 12, total: 40 },
    size: '8.6 GB',
  },
  {
    id: 'neural-nexus',
    title: 'Neural Nexus',
    developer: 'Synapse Labs',
    publisher: 'Glia Network',
    genre: ['Puzzle', 'Simulation'],
    tags: ['Brain', 'Relaxing', 'Abstract', 'Procedural'],
    price: 19.99,
    releaseDate: '2025-06-01',
    rating: 91,
    reviewCount: 5678,
    description: 'Connect neurons, build networks, and watch consciousness emerge. A meditative journey through artificial minds.',
    shortDescription: 'Meditative puzzle through artificial minds',
    coverImage: 'linear-gradient(135deg, #0c0032 0%, #190061 50%, #240090 100%)',
    installed: false,
    owned: false,
    size: '4.2 GB',
  },
  {
    id: 'forge-master',
    title: 'Forge Master',
    developer: 'Anvil Works',
    publisher: 'Origin Collective',
    genre: ['Simulation', 'Crafting'],
    tags: ['Blacksmith', 'Management', 'Relaxing', 'Medieval'],
    price: 24.99,
    discountPercent: 25,
    releaseDate: '2025-03-15',
    rating: 87,
    reviewCount: 4123,
    description: 'Master the ancient art of forging. Craft legendary weapons, manage your smithy, and become the greatest forge master.',
    shortDescription: 'Craft legendary weapons in your smithy',
    coverImage: 'linear-gradient(135deg, #1a1a1a 0%, #4a3728 50%, #8b4513 100%)',
    installed: false,
    owned: false,
    size: '15.8 GB',
  },
  {
    id: 'aegis-protocol',
    title: 'Aegis Protocol',
    developer: 'Shield Systems',
    publisher: 'Backbay Industries',
    genre: ['Action', 'Stealth'],
    tags: ['Cyberpunk', 'Hacking', 'Story-rich', 'Single-player'],
    price: 49.99,
    releaseDate: '2025-12-01',
    rating: 95,
    reviewCount: 15234,
    description: 'In a world of surveillance, become the ghost in the machine. Hack systems, infiltrate megacorps, and uncover the truth.',
    shortDescription: 'Cyberpunk stealth through corporate networks',
    coverImage: 'linear-gradient(135deg, #000000 0%, #1a1a2e 50%, #00ff88 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 156,
    lastPlayed: '2026-01-15T23:45:00Z',
    achievements: { unlocked: 67, total: 85 },
    size: '68.4 GB',
  },
  {
    id: 'emudevz',
    title: 'EmuDevz',
    developer: '[r]labs',
    publisher: '[r]labs',
    genre: ['Puzzle', 'Educational'],
    tags: ['Programming', 'Retro', 'Indie', 'Single-player'],
    price: 0,
    releaseDate: '2026-01-01',
    rating: 94,
    reviewCount: 205,
    description: 'Build a NES emulator from scratch! Interactive 6502 assembly tutorial, implement CPU/PPU/APU in any order, powerful debugger with memory viewer and instruction log. Original retro-synthwave soundtrack.',
    shortDescription: 'Build NES emulators with interactive tutorials',
    coverImage: 'linear-gradient(135deg, #1a0a2e 0%, #3d1a5c 50%, #ff6b35 100%)',
    installed: true,
    owned: true,
    hoursPlayed: 0,
    size: '0 MB',
    launchUrl: 'https://afska.github.io/emudevz/',
  },
];

export const featuredGame = stubGames.find((game) => game.id === 'aegis-protocol') ?? stubGames[0];
export const saleGames = stubGames.filter(g => g.discountPercent);
export const ownedGames = stubGames.filter(g => g.owned);
export const installedGames = stubGames.filter(g => g.installed);
