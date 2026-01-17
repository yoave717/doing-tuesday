import { ObjectId } from 'mongodb';
import { VOTE_VALUES } from '@tripswipe/shared';
import {
  getCardsCollection,
  getVotesCollection,
  getPlayersCollection,
  getRoomsCollection,
  getResultsCollection,
  CardDocument,
  VoteDocument,
  PlayerDocument,
  ResultsDocument,
} from '../db/collections.js';

export interface DestinationScore {
  destinationId: string;
  score: number;
  vetoedBy: string[];
  perPlayerScores: Array<{ playerId: string; score: number }>;
}

export interface ScoringResult {
  top3: DestinationScore[];
  debugBreakdown: {
    allDestinations: DestinationScore[];
    tagWeights: Record<string, Record<string, number>>; // playerId -> tag -> weight
    vetoedDestinations: string[];
  };
}

/**
 * Compute top 3 destinations based on votes
 */
export async function computeTopDestinations(roomId: ObjectId): Promise<ScoringResult> {
  const cards = getCardsCollection();
  const votes = getVotesCollection();
  const players = getPlayersCollection();
  const rooms = getRoomsCollection();

  const room = await rooms.findOne({ _id: roomId });
  if (!room) {
    throw new Error('Room not found');
  }

  const allCards = await cards.find({ _id: { $in: room.cardSetId ? [room.cardSetId] : [] } }).toArray();

  // Get cards from the room's card set
  const roomCardIds = room.cardSetId
    ? (await import('../db/collections.js').then((m) => m.getRoomCardSetsCollection().findOne({ _id: room.cardSetId })))?.cardIds || []
    : [];

  const roomCards = await cards.find({ _id: { $in: roomCardIds } }).toArray();
  const roomVotes = await votes.find({ roomId }).toArray();
  const roomPlayers = await players.find({ roomId }).toArray();

  // Build card lookup
  const cardById = new Map<string, CardDocument>();
  for (const card of roomCards) {
    cardById.set(card._id.toString(), card);
  }

  // Get all destination IDs
  const destinationIds = new Set<string>();
  for (const card of roomCards) {
    if (card.type === 'destination' && card.destinationId) {
      destinationIds.add(card.destinationId);
    }
  }

  // Step 1: Calculate tag weights from vibe votes
  const tagWeights: Record<string, Record<string, number>> = {};

  for (const player of roomPlayers) {
    tagWeights[player._id.toString()] = {};
  }

  for (const vote of roomVotes) {
    const card = cardById.get(vote.cardId.toString());
    if (!card) continue;

    if (card.type === 'vibe') {
      const playerId = vote.playerId.toString();
      if (!tagWeights[playerId]) {
        tagWeights[playerId] = {};
      }

      // Positive votes on vibe cards increase tag weights
      for (const tag of card.tags) {
        tagWeights[playerId][tag] = (tagWeights[playerId][tag] || 0) + vote.vote;
      }
    }
  }

  // Step 2: Calculate scores per destination
  const destinationScores: Map<string, DestinationScore> = new Map();

  // Initialize all destinations
  for (const destId of destinationIds) {
    destinationScores.set(destId, {
      destinationId: destId,
      score: 0,
      vetoedBy: [],
      perPlayerScores: roomPlayers.map((p) => ({
        playerId: p._id.toString(),
        score: 0,
      })),
    });
  }

  // Process votes
  for (const vote of roomVotes) {
    const card = cardById.get(vote.cardId.toString());
    if (!card) continue;

    const playerId = vote.playerId.toString();

    if (card.type === 'destination' && card.destinationId) {
      const destScore = destinationScores.get(card.destinationId)!;

      // Handle veto
      if (vote.vote === VOTE_VALUES.VETO) {
        destScore.vetoedBy.push(playerId);
      }

      // Add direct score
      const playerScore = destScore.perPlayerScores.find((p) => p.playerId === playerId);
      if (playerScore) {
        playerScore.score += vote.vote === VOTE_VALUES.VETO ? 0 : vote.vote;
      }
    }

    if (card.type === 'attraction' && card.destinationId) {
      const destScore = destinationScores.get(card.destinationId);
      if (!destScore) continue;

      // Handle veto on attraction -> veto destination
      if (vote.vote === VOTE_VALUES.VETO) {
        if (!destScore.vetoedBy.includes(playerId)) {
          destScore.vetoedBy.push(playerId);
        }
      }

      // Add attraction score to destination
      const playerScore = destScore.perPlayerScores.find((p) => p.playerId === playerId);
      if (playerScore) {
        playerScore.score += vote.vote === VOTE_VALUES.VETO ? 0 : vote.vote;
      }
    }
  }

  // Step 3: Apply tag weights to destination scores
  for (const [destId, destScore] of destinationScores) {
    const destCard = roomCards.find(
      (c) => c.type === 'destination' && c.destinationId === destId
    );
    if (!destCard) continue;

    for (const playerScoreEntry of destScore.perPlayerScores) {
      const playerTags = tagWeights[playerScoreEntry.playerId] || {};

      // Add bonus based on matching tags
      for (const tag of destCard.tags) {
        if (playerTags[tag]) {
          playerScoreEntry.score += playerTags[tag] * 0.5; // 50% weight from vibe tags
        }
      }
    }

    // Calculate total score
    destScore.score = destScore.perPlayerScores.reduce((sum, p) => sum + p.score, 0);
  }

  // Step 4: Filter out vetoed destinations and sort
  const vetoedDestinations: string[] = [];
  const validDestinations: DestinationScore[] = [];

  for (const [destId, destScore] of destinationScores) {
    if (destScore.vetoedBy.length > 0) {
      vetoedDestinations.push(destId);
    } else {
      validDestinations.push(destScore);
    }
  }

  // Sort by total score descending
  validDestinations.sort((a, b) => b.score - a.score);

  // Get top 3
  const top3 = validDestinations.slice(0, 3);

  return {
    top3,
    debugBreakdown: {
      allDestinations: Array.from(destinationScores.values()),
      tagWeights,
      vetoedDestinations,
    },
  };
}

export async function saveResults(
  roomId: ObjectId,
  topDestinations: Array<{
    destinationId: string;
    score: number;
    vetoedBy: string[];
    itineraryMarkdown: string;
    perPlayerScores: Array<{ playerId: string; score: number }>;
  }>
): Promise<ResultsDocument> {
  const results = getResultsCollection();

  const result: ResultsDocument = {
    _id: new ObjectId(),
    roomId,
    createdAt: new Date(),
    topDestinations,
  };

  await results.insertOne(result);
  return result;
}

export async function getResultsForRoom(roomId: ObjectId): Promise<ResultsDocument | null> {
  const results = getResultsCollection();
  return results.findOne({ roomId });
}
