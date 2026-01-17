import { describe, it, expect } from 'vitest';
import { VOTE_VALUES } from '@tripswipe/shared';

// Simple scoring logic tests (without MongoDB dependency)

interface Vote {
  playerId: string;
  cardId: string;
  vote: number;
}

interface Card {
  id: string;
  type: 'vibe' | 'destination' | 'attraction' | 'constraint';
  destinationId?: string;
  tags: string[];
}

interface DestinationScore {
  destinationId: string;
  score: number;
  vetoedBy: string[];
  perPlayerScores: { playerId: string; score: number }[];
}

function computeScores(
  cards: Card[],
  votes: Vote[],
  playerIds: string[]
): DestinationScore[] {
  // Get all destinations
  const destinations = cards.filter((c) => c.type === 'destination');

  // Initialize scores
  const scores: Map<string, DestinationScore> = new Map();
  for (const dest of destinations) {
    if (dest.destinationId) {
      scores.set(dest.destinationId, {
        destinationId: dest.destinationId,
        score: 0,
        vetoedBy: [],
        perPlayerScores: playerIds.map((id) => ({ playerId: id, score: 0 })),
      });
    }
  }

  // Calculate tag weights from vibe votes
  const tagWeights: Record<string, Record<string, number>> = {};
  for (const playerId of playerIds) {
    tagWeights[playerId] = {};
  }

  for (const vote of votes) {
    const card = cards.find((c) => c.id === vote.cardId);
    if (!card) continue;

    if (card.type === 'vibe') {
      for (const tag of card.tags) {
        tagWeights[vote.playerId][tag] =
          (tagWeights[vote.playerId][tag] || 0) + vote.vote;
      }
    }
  }

  // Process destination and attraction votes
  for (const vote of votes) {
    const card = cards.find((c) => c.id === vote.cardId);
    if (!card) continue;

    if (card.type === 'destination' && card.destinationId) {
      const destScore = scores.get(card.destinationId);
      if (!destScore) continue;

      if (vote.vote === VOTE_VALUES.VETO) {
        destScore.vetoedBy.push(vote.playerId);
      } else {
        const playerScore = destScore.perPlayerScores.find(
          (p) => p.playerId === vote.playerId
        );
        if (playerScore) {
          playerScore.score += vote.vote;
        }
      }
    }

    if (card.type === 'attraction' && card.destinationId) {
      const destScore = scores.get(card.destinationId);
      if (!destScore) continue;

      if (vote.vote === VOTE_VALUES.VETO) {
        if (!destScore.vetoedBy.includes(vote.playerId)) {
          destScore.vetoedBy.push(vote.playerId);
        }
      } else {
        const playerScore = destScore.perPlayerScores.find(
          (p) => p.playerId === vote.playerId
        );
        if (playerScore) {
          playerScore.score += vote.vote;
        }
      }
    }
  }

  // Apply tag weights
  for (const [destId, destScore] of scores) {
    const destCard = cards.find(
      (c) => c.type === 'destination' && c.destinationId === destId
    );
    if (!destCard) continue;

    for (const playerScore of destScore.perPlayerScores) {
      const playerTags = tagWeights[playerScore.playerId] || {};
      for (const tag of destCard.tags) {
        if (playerTags[tag]) {
          playerScore.score += playerTags[tag] * 0.5;
        }
      }
    }

    // Calculate total
    destScore.score = destScore.perPlayerScores.reduce(
      (sum, p) => sum + p.score,
      0
    );
  }

  return Array.from(scores.values());
}

function getTop3(scores: DestinationScore[]): DestinationScore[] {
  return scores
    .filter((s) => s.vetoedBy.length === 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

describe('scoring algorithm', () => {
  const testCards: Card[] = [
    { id: 'vibe1', type: 'vibe', tags: ['beach', 'relaxation'] },
    { id: 'vibe2', type: 'vibe', tags: ['adventure', 'hiking'] },
    { id: 'dest1', type: 'destination', destinationId: 'bali', tags: ['beach', 'culture'] },
    { id: 'dest2', type: 'destination', destinationId: 'iceland', tags: ['adventure', 'nature'] },
    { id: 'dest3', type: 'destination', destinationId: 'japan', tags: ['culture', 'food'] },
    { id: 'attr1', type: 'attraction', destinationId: 'bali', tags: ['beach'] },
  ];

  const playerIds = ['player1', 'player2'];

  it('should calculate positive scores from right swipes', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'dest1', vote: VOTE_VALUES.RIGHT },
      { playerId: 'player2', cardId: 'dest1', vote: VOTE_VALUES.RIGHT },
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const baliScore = scores.find((s) => s.destinationId === 'bali');

    expect(baliScore?.score).toBe(2);
  });

  it('should calculate higher scores from super likes', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'dest1', vote: VOTE_VALUES.SUPERLIKE },
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const baliScore = scores.find((s) => s.destinationId === 'bali');

    expect(baliScore?.score).toBe(3);
  });

  it('should exclude vetoed destinations', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'dest1', vote: VOTE_VALUES.VETO },
      { playerId: 'player2', cardId: 'dest1', vote: VOTE_VALUES.SUPERLIKE },
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const top3 = getTop3(scores);

    expect(top3.find((s) => s.destinationId === 'bali')).toBeUndefined();
  });

  it('should apply tag weights from vibe cards', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'vibe1', vote: VOTE_VALUES.SUPERLIKE }, // beach, relaxation
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const baliScore = scores.find((s) => s.destinationId === 'bali');

    // Bali has 'beach' tag, player1 super-liked beach vibe (+3)
    // Tag weight: 3 * 0.5 = 1.5
    expect(baliScore?.perPlayerScores[0].score).toBe(1.5);
  });

  it('should veto destination when attraction is vetoed', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'attr1', vote: VOTE_VALUES.VETO }, // Bali attraction
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const baliScore = scores.find((s) => s.destinationId === 'bali');

    expect(baliScore?.vetoedBy).toContain('player1');
  });

  it('should return top 3 destinations sorted by score', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'dest1', vote: VOTE_VALUES.RIGHT },
      { playerId: 'player1', cardId: 'dest2', vote: VOTE_VALUES.SUPERLIKE },
      { playerId: 'player1', cardId: 'dest3', vote: VOTE_VALUES.LEFT },
      { playerId: 'player2', cardId: 'dest1', vote: VOTE_VALUES.SUPERLIKE },
      { playerId: 'player2', cardId: 'dest2', vote: VOTE_VALUES.RIGHT },
      { playerId: 'player2', cardId: 'dest3', vote: VOTE_VALUES.RIGHT },
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const top3 = getTop3(scores);

    expect(top3[0].destinationId).toBe('bali'); // 1 + 3 = 4
    expect(top3[1].destinationId).toBe('iceland'); // 3 + 1 = 4 (but comes second due to order)
  });

  it('should handle empty votes', () => {
    const scores = computeScores(testCards, [], playerIds);

    expect(scores.every((s) => s.score === 0)).toBe(true);
  });

  it('should track per-player scores', () => {
    const votes: Vote[] = [
      { playerId: 'player1', cardId: 'dest1', vote: VOTE_VALUES.SUPERLIKE },
      { playerId: 'player2', cardId: 'dest1', vote: VOTE_VALUES.LEFT },
    ];

    const scores = computeScores(testCards, votes, playerIds);
    const baliScore = scores.find((s) => s.destinationId === 'bali');

    expect(baliScore?.perPlayerScores[0].score).toBe(3); // player1: superlike
    expect(baliScore?.perPlayerScores[1].score).toBe(-1); // player2: left
  });
});
