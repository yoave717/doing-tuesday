import { ObjectId } from 'mongodb';
import { generatePlayerSeed } from '@tripswipe/shared';
import {
  getRoomsCollection,
  getPlayersCollection,
  getCardsCollection,
  getRoomCardSetsCollection,
  RoomDocument,
  PlayerDocument,
  CardDocument,
} from '../db/collections.js';
import { generateRoomCode } from '../utils/roomCode.js';
import { seedCards, getSeedCardsWithIds } from '../db/seedCards.js';

export interface CreateRoomInput {
  constraints: RoomDocument['constraints'];
}

export interface JoinRoomInput {
  roomCode: string;
  nickname: string;
  budgetScale: number;
  clientId: string;
}

export async function createRoom(input: CreateRoomInput): Promise<{
  room: RoomDocument;
  player: PlayerDocument;
}> {
  const rooms = getRoomsCollection();
  const players = getPlayersCollection();

  // Generate unique room code
  let roomCode: string;
  let attempts = 0;
  do {
    roomCode = generateRoomCode();
    const existing = await rooms.findOne({ roomCode });
    if (!existing) break;
    attempts++;
  } while (attempts < 10);

  if (attempts >= 10) {
    throw new Error('Failed to generate unique room code');
  }

  const now = new Date();
  const roomId = new ObjectId();

  // Create the room
  const room: RoomDocument = {
    _id: roomId,
    roomCode,
    status: 'lobby',
    createdAt: now,
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000), // 24 hours
    constraints: input.constraints,
    destinationsPool: [],
    progress: {
      totalPlayers: 1,
      finishedPlayersCount: 0,
    },
  };

  await rooms.insertOne(room);

  // Create host player with a generated clientId
  const hostClientId = crypto.randomUUID();
  const playerId = new ObjectId();
  const player: PlayerDocument = {
    _id: playerId,
    roomId: roomId,
    nickname: 'Host',
    budgetScale: 3,
    joinedAt: now,
    isHost: true,
    clientId: hostClientId,
    seed: generatePlayerSeed(roomId.toString(), playerId.toString()),
    finished: false,
  };

  await players.insertOne(player);

  return { room, player };
}

export async function getRoomByCode(roomCode: string): Promise<RoomDocument | null> {
  const rooms = getRoomsCollection();
  return rooms.findOne({ roomCode: roomCode.toUpperCase() });
}

export async function getRoomById(roomId: string): Promise<RoomDocument | null> {
  const rooms = getRoomsCollection();
  return rooms.findOne({ _id: new ObjectId(roomId) });
}

export async function joinRoom(input: JoinRoomInput): Promise<{
  room: RoomDocument;
  player: PlayerDocument;
  isReconnect: boolean;
}> {
  const rooms = getRoomsCollection();
  const players = getPlayersCollection();

  const room = await rooms.findOne({ roomCode: input.roomCode.toUpperCase() });
  if (!room) {
    throw new Error('Room not found');
  }

  if (room.status !== 'lobby' && room.status !== 'swiping') {
    throw new Error('Room is not accepting new players');
  }

  // Check for existing player with same clientId (reconnect)
  const existingPlayer = await players.findOne({
    roomId: room._id,
    clientId: input.clientId,
  });

  if (existingPlayer) {
    return { room, player: existingPlayer, isReconnect: true };
  }

  // Create new player
  const playerId = new ObjectId();
  const player: PlayerDocument = {
    _id: playerId,
    roomId: room._id,
    nickname: input.nickname,
    budgetScale: input.budgetScale,
    joinedAt: new Date(),
    isHost: false,
    clientId: input.clientId,
    seed: generatePlayerSeed(room._id.toString(), playerId.toString()),
    finished: false,
  };

  await players.insertOne(player);

  // Update room player count
  await rooms.updateOne(
    { _id: room._id },
    { $inc: { 'progress.totalPlayers': 1 } }
  );

  const updatedRoom = await rooms.findOne({ _id: room._id });

  return { room: updatedRoom!, player, isReconnect: false };
}

export async function getPlayersInRoom(roomId: ObjectId): Promise<PlayerDocument[]> {
  const players = getPlayersCollection();
  return players.find({ roomId }).toArray();
}

export async function freezeCardSetForRoom(roomId: ObjectId): Promise<ObjectId[]> {
  const cards = getCardsCollection();
  const cardSets = getRoomCardSetsCollection();
  const rooms = getRoomsCollection();

  // Check if we have fresh cards
  const now = new Date();
  let freshCards = await cards
    .find({ freshUntil: { $gt: now } })
    .toArray();

  let contentStaleWarning = false;

  // If no fresh cards, seed the database
  if (freshCards.length === 0) {
    console.log('No fresh cards found, seeding database...');
    const seedCardsWithIds = getSeedCardsWithIds();
    await cards.insertMany(seedCardsWithIds);
    freshCards = seedCardsWithIds;
    contentStaleWarning = false; // Fresh seed data is fine
  }

  // Extract destination IDs and limit to 50
  const destinations = freshCards
    .filter((c) => c.type === 'destination')
    .slice(0, 50);

  const destinationIds = destinations.map((d) => d.destinationId!);

  // Get all cards for these destinations + vibes + constraints
  const cardIds = freshCards
    .filter(
      (c) =>
        c.type === 'vibe' ||
        c.type === 'constraint' ||
        (c.type === 'destination' && destinationIds.includes(c.destinationId!)) ||
        (c.type === 'attraction' && destinationIds.includes(c.destinationId!))
    )
    .map((c) => c._id);

  // Create room card set
  const cardSet = {
    _id: new ObjectId(),
    roomId,
    createdAt: now,
    cardIds,
  };

  await cardSets.insertOne(cardSet);

  // Update room with card set and destination pool
  await rooms.updateOne(
    { _id: roomId },
    {
      $set: {
        cardSetId: cardSet._id,
        destinationsPool: destinationIds,
        contentStaleWarning,
      },
    }
  );

  return cardIds;
}

export async function startSwiping(roomId: ObjectId): Promise<RoomDocument> {
  const rooms = getRoomsCollection();

  const room = await rooms.findOne({ _id: roomId });
  if (!room) {
    throw new Error('Room not found');
  }

  if (room.status !== 'lobby') {
    throw new Error('Room is not in lobby state');
  }

  // Freeze card set for this room
  await freezeCardSetForRoom(roomId);

  // Update room status
  await rooms.updateOne(
    { _id: roomId },
    { $set: { status: 'swiping' } }
  );

  return (await rooms.findOne({ _id: roomId }))!;
}

export async function getCardsForRoom(roomId: ObjectId): Promise<CardDocument[]> {
  const cardSets = getRoomCardSetsCollection();
  const cards = getCardsCollection();

  const cardSet = await cardSets.findOne({ roomId });
  if (!cardSet) {
    throw new Error('Card set not found for room');
  }

  return cards.find({ _id: { $in: cardSet.cardIds } }).toArray();
}

export async function updateRoomStatus(
  roomId: ObjectId,
  status: RoomDocument['status']
): Promise<void> {
  const rooms = getRoomsCollection();
  await rooms.updateOne({ _id: roomId }, { $set: { status } });
}

export async function markPlayerFinished(playerId: ObjectId): Promise<void> {
  const players = getPlayersCollection();
  const rooms = getRoomsCollection();

  const player = await players.findOne({ _id: playerId });
  if (!player) {
    throw new Error('Player not found');
  }

  if (player.finished) {
    return; // Already finished
  }

  await players.updateOne({ _id: playerId }, { $set: { finished: true } });

  await rooms.updateOne(
    { _id: player.roomId },
    { $inc: { 'progress.finishedPlayersCount': 1 } }
  );
}

export async function getRoomProgress(roomId: ObjectId): Promise<{
  totalPlayers: number;
  finishedPlayersCount: number;
}> {
  const room = await getRoomById(roomId.toString());
  if (!room) {
    throw new Error('Room not found');
  }
  return room.progress;
}
