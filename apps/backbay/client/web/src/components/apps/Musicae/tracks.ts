export interface Track {
  id: string;
  title: string;
  artist: string;
  duration: number; // seconds
  // Using royalty-free ambient tracks from Pixabay (CC0)
  url: string;
}

export const tracks: Track[] = [
  {
    id: 'ambient-1',
    title: 'The Machine Sleeps',
    artist: 'Ambient Ruins',
    duration: 180,
    url: 'https://cdn.pixabay.com/audio/2024/11/29/audio_5cae742365.mp3', // dark ambient
  },
  {
    id: 'ambient-2',
    title: 'Cathedral of Circuits',
    artist: 'Neural Drift',
    duration: 240,
    url: 'https://cdn.pixabay.com/audio/2024/02/14/audio_88a1d12c42.mp3', // atmospheric
  },
  {
    id: 'ambient-3',
    title: 'Void Transmission',
    artist: 'Stellar Decay',
    duration: 210,
    url: 'https://cdn.pixabay.com/audio/2023/10/24/audio_10f78696bc.mp3', // space ambient
  },
  {
    id: 'ambient-4',
    title: 'Iron Requiem',
    artist: 'Forge Echoes',
    duration: 195,
    url: 'https://cdn.pixabay.com/audio/2024/09/19/audio_e4cb26f620.mp3', // industrial ambient
  },
  {
    id: 'ambient-5',
    title: 'Digital Monastery',
    artist: 'Code Hymnal',
    duration: 225,
    url: 'https://cdn.pixabay.com/audio/2022/10/30/audio_f2b1b6b914.mp3', // meditation
  },
];

export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
