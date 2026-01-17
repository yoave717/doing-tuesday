import { Collection, ObjectId } from 'mongodb';
import { getDb } from './connection.js';

// ==================== Database Document Types ====================

export interface RoomDocument {
  _id: ObjectId;
  roomCode: string;
  status: 'lobby' | 'swiping' | 'generating' | 'done';
  createdAt: Date;
  expiresAt?: Date;
  constraints: {
    departureAirport: string;
    datesMode: 'exact' | 'season';
    dateRange?: { start: string; end: string };
    season?: 'spring' | 'summer' | 'autumn' | 'winter';
    lengthMode: 'hostFixed' | 'playersDecide';
    lengthDays?: number;
  };
  destinationsPool: string[];
  cardSetId?: ObjectId;
  progress: {
    totalPlayers: number;
    finishedPlayersCount: number;
  };
  contentStaleWarning?: boolean;
}

export interface PlayerDocument {
  _id: ObjectId;
  roomId: ObjectId;
  nickname: string;
  budgetScale: number;
  joinedAt: Date;
  isHost: boolean;
  clientId: string;
  seed: string;
  finished: boolean;
}

export interface CardDocument {
  _id: ObjectId;
  type: 'vibe' | 'destination' | 'attraction' | 'constraint';
  destinationId?: string;
  title: string;
  description: string;
  tags: string[];
  imageUrl?: string;
  budgetRange?: { min: number; max: number };
  seasonality?: { bestMonths?: number[]; bestSeasons?: string[] };
  generatedAt: Date;
  freshUntil: Date;
  sourceMeta?: { query?: string; provider?: string };
}

export interface RoomCardSetDocument {
  _id: ObjectId;
  roomId: ObjectId;
  createdAt: Date;
  cardIds: ObjectId[];
}

export interface VoteDocument {
  _id: ObjectId;
  roomId: ObjectId;
  playerId: ObjectId;
  cardId: ObjectId;
  vote: -1 | 1 | 3 | -999;
  createdAt: Date;
}

export interface ResultsDocument {
  _id: ObjectId;
  roomId: ObjectId;
  createdAt: Date;
  topDestinations: Array<{
    destinationId: string;
    score: number;
    vetoedBy: string[];
    itineraryMarkdown: string;
    perPlayerScores: Array<{ playerId: string; score: number }>;
  }>;
}

// ==================== Collection Getters ====================

export function getRoomsCollection(): Collection<RoomDocument> {
  return getDb().collection<RoomDocument>('rooms');
}

export function getPlayersCollection(): Collection<PlayerDocument> {
  return getDb().collection<PlayerDocument>('players');
}

export function getCardsCollection(): Collection<CardDocument> {
  return getDb().collection<CardDocument>('cards');
}

export function getRoomCardSetsCollection(): Collection<RoomCardSetDocument> {
  return getDb().collection<RoomCardSetDocument>('room_card_sets');
}

export function getVotesCollection(): Collection<VoteDocument> {
  return getDb().collection<VoteDocument>('votes');
}

export function getResultsCollection(): Collection<ResultsDocument> {
  return getDb().collection<ResultsDocument>('results');
}

// ==================== Index Setup ====================

export async function ensureIndexes(): Promise<void> {
  const rooms = getRoomsCollection();
  const players = getPlayersCollection();
  const cards = getCardsCollection();
  const votes = getVotesCollection();

  await Promise.all([
    rooms.createIndex({ roomCode: 1 }, { unique: true }),
    rooms.createIndex({ createdAt: 1 }),
    rooms.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),

    players.createIndex({ roomId: 1 }),
    players.createIndex({ roomId: 1, clientId: 1 }, { unique: true }),

    cards.createIndex({ type: 1 }),
    cards.createIndex({ freshUntil: 1 }),
    cards.createIndex({ destinationId: 1 }),

    votes.createIndex({ roomId: 1, playerId: 1 }),
    votes.createIndex({ roomId: 1, playerId: 1, cardId: 1 }, { unique: true }),
  ]);

  console.log('Database indexes ensured');
}
