/**
 * Deterministic seeded shuffle implementation
 * Uses mulberry32 PRNG + Fisher-Yates shuffle
 */

/**
 * Mulberry32 is a simple 32-bit PRNG with good statistical properties
 * @param seed - numeric seed value
 * @returns A function that returns pseudo-random numbers between 0 and 1
 */
export function mulberry32(seed: number): () => number {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * Convert a string to a numeric seed using a simple hash
 * @param str - string to hash
 * @returns A 32-bit integer suitable for seeding
 */
export function stringToSeed(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Fisher-Yates shuffle algorithm with deterministic seed
 * @param seed - string seed for deterministic ordering
 * @param array - array to shuffle (not mutated)
 * @returns A new shuffled array
 */
export function shuffleWithSeed<T>(seed: string, array: T[]): T[] {
  const numericSeed = stringToSeed(seed);
  const random = mulberry32(numericSeed);

  // Create a copy to avoid mutating the original
  const shuffled = [...array];

  // Fisher-Yates shuffle
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

/**
 * Generate a deterministic seed for a player in a room
 * @param roomId - the room ID
 * @param playerId - the player ID
 * @returns A seed string
 */
export function generatePlayerSeed(roomId: string, playerId: string): string {
  return `${roomId}:${playerId}`;
}
