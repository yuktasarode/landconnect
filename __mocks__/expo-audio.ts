// Jest stand-in for expo-audio (no native audio in tests). Every player created is recorded in __players.
type FakePlayer = { source: unknown; loop: boolean; volume: number; play: jest.Mock; pause: jest.Mock; remove: jest.Mock };
export const __players: FakePlayer[] = [];

export function createAudioPlayer(source?: unknown): FakePlayer {
  const player = { source, loop: false, volume: 1, play: jest.fn(), pause: jest.fn(), remove: jest.fn() };
  __players.push(player);
  return player;
}
export const setAudioModeAsync = jest.fn(async () => {});
