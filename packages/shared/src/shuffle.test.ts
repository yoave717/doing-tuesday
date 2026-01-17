import { describe, it, expect } from 'vitest';
import { shuffleWithSeed, stringToSeed, mulberry32, generatePlayerSeed } from './shuffle.js';

describe('mulberry32', () => {
  it('should generate deterministic values from the same seed', () => {
    const rng1 = mulberry32(12345);
    const rng2 = mulberry32(12345);

    const values1 = [rng1(), rng1(), rng1()];
    const values2 = [rng2(), rng2(), rng2()];

    expect(values1).toEqual(values2);
  });

  it('should generate different values from different seeds', () => {
    const rng1 = mulberry32(12345);
    const rng2 = mulberry32(54321);

    expect(rng1()).not.toEqual(rng2());
  });

  it('should generate values between 0 and 1', () => {
    const rng = mulberry32(42);

    for (let i = 0; i < 100; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('stringToSeed', () => {
  it('should generate consistent seeds for the same string', () => {
    const seed1 = stringToSeed('test-seed');
    const seed2 = stringToSeed('test-seed');

    expect(seed1).toEqual(seed2);
  });

  it('should generate different seeds for different strings', () => {
    const seed1 = stringToSeed('seed-one');
    const seed2 = stringToSeed('seed-two');

    expect(seed1).not.toEqual(seed2);
  });

  it('should return a positive integer', () => {
    const seed = stringToSeed('any-string');

    expect(seed).toBeGreaterThan(0);
    expect(Number.isInteger(seed)).toBe(true);
  });
});

describe('shuffleWithSeed', () => {
  const testArray = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it('should return a shuffled array with the same elements', () => {
    const shuffled = shuffleWithSeed('test-seed', testArray);

    expect(shuffled).toHaveLength(testArray.length);
    expect(shuffled.sort()).toEqual(testArray.sort());
  });

  it('should be deterministic - same seed produces same order', () => {
    const shuffled1 = shuffleWithSeed('my-seed', testArray);
    const shuffled2 = shuffleWithSeed('my-seed', testArray);

    expect(shuffled1).toEqual(shuffled2);
  });

  it('should produce different orders for different seeds', () => {
    const shuffled1 = shuffleWithSeed('seed-a', testArray);
    const shuffled2 = shuffleWithSeed('seed-b', testArray);

    // Unlikely to be the same order
    expect(shuffled1).not.toEqual(shuffled2);
  });

  it('should not mutate the original array', () => {
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];

    shuffleWithSeed('test', original);

    expect(original).toEqual(copy);
  });

  it('should handle empty arrays', () => {
    const shuffled = shuffleWithSeed('test', []);

    expect(shuffled).toEqual([]);
  });

  it('should handle single-element arrays', () => {
    const shuffled = shuffleWithSeed('test', [42]);

    expect(shuffled).toEqual([42]);
  });

  it('should work with objects', () => {
    const cards = [
      { id: 'a', name: 'Card A' },
      { id: 'b', name: 'Card B' },
      { id: 'c', name: 'Card C' },
    ];

    const shuffled = shuffleWithSeed('test-seed', cards);

    expect(shuffled).toHaveLength(3);
    expect(shuffled.map((c) => c.id).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('generatePlayerSeed', () => {
  it('should generate a seed combining room and player IDs', () => {
    const seed = generatePlayerSeed('room123', 'player456');

    expect(seed).toBe('room123:player456');
  });

  it('should generate different seeds for different players in same room', () => {
    const seed1 = generatePlayerSeed('room1', 'playerA');
    const seed2 = generatePlayerSeed('room1', 'playerB');

    expect(seed1).not.toEqual(seed2);
  });

  it('should generate different seeds for same player in different rooms', () => {
    const seed1 = generatePlayerSeed('room1', 'player1');
    const seed2 = generatePlayerSeed('room2', 'player1');

    expect(seed1).not.toEqual(seed2);
  });
});

describe('integration: shuffleWithSeed with generatePlayerSeed', () => {
  it('should give each player a different card order in the same room', () => {
    const cards = ['card1', 'card2', 'card3', 'card4', 'card5'];
    const roomId = 'room-abc';

    const player1Seed = generatePlayerSeed(roomId, 'player1');
    const player2Seed = generatePlayerSeed(roomId, 'player2');

    const player1Cards = shuffleWithSeed(player1Seed, cards);
    const player2Cards = shuffleWithSeed(player2Seed, cards);

    // Same cards, different order
    expect(player1Cards.sort()).toEqual(player2Cards.sort());
    expect(player1Cards).not.toEqual(player2Cards);
  });

  it('should give the same player the same order on reconnect', () => {
    const cards = ['card1', 'card2', 'card3', 'card4', 'card5'];
    const seed = generatePlayerSeed('room-xyz', 'player123');

    const firstConnection = shuffleWithSeed(seed, cards);
    const reconnection = shuffleWithSeed(seed, cards);

    expect(firstConnection).toEqual(reconnection);
  });
});
