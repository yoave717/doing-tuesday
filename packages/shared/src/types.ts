import { z } from 'zod';

// ==================== Constants ====================

export const VOTE_VALUES = {
  LEFT: -1,      // No
  RIGHT: 1,      // Yes
  SUPERLIKE: 3,  // Strong Yes
  VETO: -999,    // Hard No (exclude)
} as const;

export const ROOM_STATUS = {
  LOBBY: 'lobby',
  SWIPING: 'swiping',
  GENERATING: 'generating',
  DONE: 'done',
} as const;

export const CARD_TYPES = {
  VIBE: 'vibe',
  DESTINATION: 'destination',
  ATTRACTION: 'attraction',
  CONSTRAINT: 'constraint',
} as const;

export const DATES_MODES = {
  EXACT: 'exact',
  SEASON: 'season',
} as const;

export const LENGTH_MODES = {
  HOST_FIXED: 'hostFixed',
  PLAYERS_DECIDE: 'playersDecide',
} as const;

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

export const BUDGET_SCALE_MIN = 1;
export const BUDGET_SCALE_MAX = 5;

export const MAX_DESTINATIONS = 50;
export const CONTENT_FRESH_DAYS = 3;

// ==================== Zod Schemas ====================

// Constraints
export const dateRangeSchema = z.object({
  start: z.string(), // ISO date
  end: z.string(),   // ISO date
});

export const constraintsSchema = z.object({
  departureAirport: z.string().min(1),
  datesMode: z.enum(['exact', 'season']),
  dateRange: dateRangeSchema.optional(),
  season: z.enum(['spring', 'summer', 'autumn', 'winter']).optional(),
  lengthMode: z.enum(['hostFixed', 'playersDecide']),
  lengthDays: z.number().int().min(1).max(30).optional(),
});

// Room
export const roomProgressSchema = z.object({
  totalPlayers: z.number().int().min(0),
  finishedPlayersCount: z.number().int().min(0),
});

export const roomSchema = z.object({
  _id: z.string(),
  roomCode: z.string().length(6),
  status: z.enum(['lobby', 'swiping', 'generating', 'done']),
  createdAt: z.string(),
  expiresAt: z.string().optional(),
  constraints: constraintsSchema,
  destinationsPool: z.array(z.string()),
  cardSetId: z.string().optional(),
  progress: roomProgressSchema,
  contentStaleWarning: z.boolean().optional(),
});

// Player
export const playerSchema = z.object({
  _id: z.string(),
  roomId: z.string(),
  nickname: z.string().min(1).max(20),
  budgetScale: z.number().int().min(1).max(5),
  joinedAt: z.string(),
  isHost: z.boolean(),
  clientId: z.string().uuid(),
  seed: z.string(),
  finished: z.boolean(),
});

// Card
export const budgetRangeSchema = z.object({
  min: z.number(),
  max: z.number(),
});

export const seasonalitySchema = z.object({
  bestMonths: z.array(z.number().int().min(1).max(12)).optional(),
  bestSeasons: z.array(z.enum(['spring', 'summer', 'autumn', 'winter'])).optional(),
});

export const cardSchema = z.object({
  _id: z.string(),
  type: z.enum(['vibe', 'destination', 'attraction', 'constraint']),
  destinationId: z.string().optional(),
  title: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  imageUrl: z.string().optional(),
  budgetRange: budgetRangeSchema.optional(),
  seasonality: seasonalitySchema.optional(),
  generatedAt: z.string(),
  freshUntil: z.string(),
  sourceMeta: z.object({
    query: z.string().optional(),
    provider: z.string().optional(),
  }).optional(),
});

// Room Card Set
export const roomCardSetSchema = z.object({
  _id: z.string(),
  roomId: z.string(),
  createdAt: z.string(),
  cardIds: z.array(z.string()),
});

// Vote
export const voteValueSchema = z.union([
  z.literal(-1),
  z.literal(1),
  z.literal(3),
  z.literal(-999),
]);

export const voteSchema = z.object({
  _id: z.string(),
  roomId: z.string(),
  playerId: z.string(),
  cardId: z.string(),
  vote: voteValueSchema,
  createdAt: z.string(),
});

// Results
export const destinationResultSchema = z.object({
  destinationId: z.string(),
  score: z.number(),
  vetoedBy: z.array(z.string()),
  itineraryMarkdown: z.string(),
  perPlayerScores: z.array(z.object({
    playerId: z.string(),
    score: z.number(),
  })),
});

export const resultsSchema = z.object({
  _id: z.string(),
  roomId: z.string(),
  createdAt: z.string(),
  topDestinations: z.array(destinationResultSchema),
});

// ==================== API Request/Response Schemas ====================

// Create Room
export const createRoomRequestSchema = z.object({
  constraints: constraintsSchema,
});

export const createRoomResponseSchema = z.object({
  roomId: z.string(),
  roomCode: z.string(),
  link: z.string(),
  playerId: z.string(),
});

// Join Room
export const joinRoomRequestSchema = z.object({
  nickname: z.string().min(1).max(20),
  budgetScale: z.number().int().min(1).max(5),
  clientId: z.string().uuid(),
});

export const joinRoomResponseSchema = z.object({
  roomId: z.string(),
  playerId: z.string(),
  seed: z.string(),
  isHost: z.boolean(),
});

// Vote
export const submitVoteRequestSchema = z.object({
  playerId: z.string(),
  cardId: z.string(),
  vote: voteValueSchema,
});

// ==================== Socket Events ====================

export const socketEvents = {
  // Client -> Server
  ROOM_JOIN: 'room:join',
  SWIPE_VOTE: 'swipe:vote',
  SWIPE_FINISH: 'swipe:finish',
  HOST_START: 'host:start',
  HOST_GENERATE_RESULTS: 'host:generateResults',

  // Server -> Clients
  ROOM_STATE: 'room:state',
  PROGRESS_UPDATE: 'progress:update',
  RESULTS_READY: 'results:ready',
  PLAYER_JOINED: 'player:joined',
  PLAYER_LEFT: 'player:left',
  ERROR: 'error',
} as const;

// Socket Event Payloads
export const socketRoomJoinSchema = z.object({
  roomCode: z.string(),
  nickname: z.string().min(1).max(20),
  budgetScale: z.number().int().min(1).max(5),
  clientId: z.string().uuid(),
});

export const socketSwipeVoteSchema = z.object({
  roomId: z.string(),
  playerId: z.string(),
  cardId: z.string(),
  vote: voteValueSchema,
});

export const socketSwipeFinishSchema = z.object({
  roomId: z.string(),
  playerId: z.string(),
});

export const socketHostStartSchema = z.object({
  roomId: z.string(),
});

export const socketHostGenerateResultsSchema = z.object({
  roomId: z.string(),
});

// ==================== Type Exports ====================

export type DateRange = z.infer<typeof dateRangeSchema>;
export type Constraints = z.infer<typeof constraintsSchema>;
export type RoomProgress = z.infer<typeof roomProgressSchema>;
export type Room = z.infer<typeof roomSchema>;
export type Player = z.infer<typeof playerSchema>;
export type BudgetRange = z.infer<typeof budgetRangeSchema>;
export type Seasonality = z.infer<typeof seasonalitySchema>;
export type Card = z.infer<typeof cardSchema>;
export type RoomCardSet = z.infer<typeof roomCardSetSchema>;
export type VoteValue = z.infer<typeof voteValueSchema>;
export type Vote = z.infer<typeof voteSchema>;
export type DestinationResult = z.infer<typeof destinationResultSchema>;
export type Results = z.infer<typeof resultsSchema>;

export type CreateRoomRequest = z.infer<typeof createRoomRequestSchema>;
export type CreateRoomResponse = z.infer<typeof createRoomResponseSchema>;
export type JoinRoomRequest = z.infer<typeof joinRoomRequestSchema>;
export type JoinRoomResponse = z.infer<typeof joinRoomResponseSchema>;
export type SubmitVoteRequest = z.infer<typeof submitVoteRequestSchema>;

export type SocketRoomJoin = z.infer<typeof socketRoomJoinSchema>;
export type SocketSwipeVote = z.infer<typeof socketSwipeVoteSchema>;
export type SocketSwipeFinish = z.infer<typeof socketSwipeFinishSchema>;
export type SocketHostStart = z.infer<typeof socketHostStartSchema>;
export type SocketHostGenerateResults = z.infer<typeof socketHostGenerateResultsSchema>;

// Room state broadcast type
export type RoomStatePayload = {
  status: Room['status'];
  players: Player[];
  progress: RoomProgress;
  contentStaleWarning?: boolean;
};

export type ProgressUpdatePayload = {
  finishedPlayersCount: number;
  totalPlayers: number;
};

export type ResultsReadyPayload = {
  top3: DestinationResult[];
};
