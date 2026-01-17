import { Server, Socket } from 'socket.io';
import { ObjectId } from 'mongodb';
import {
  socketEvents,
  socketRoomJoinSchema,
  socketSwipeVoteSchema,
  socketSwipeFinishSchema,
  socketHostStartSchema,
  socketHostGenerateResultsSchema,
} from '@tripswipe/shared';
import {
  getRoomByCode,
  joinRoom,
  getPlayersInRoom,
  startSwiping,
  markPlayerFinished,
  getRoomProgress,
  updateRoomStatus,
  getCardsForRoom,
} from '../services/roomService.js';
import { submitVote } from '../services/voteService.js';
import {
  computeTopDestinations,
  saveResults,
} from '../services/scoringService.js';
import { generateAllItineraries } from '../services/itineraryService.js';

interface SocketData {
  playerId?: string;
  roomId?: string;
  roomCode?: string;
}

export function setupSocketHandlers(io: Server) {
  io.on('connection', (socket: Socket) => {
    console.log('Client connected:', socket.id);

    const socketData: SocketData = {};

    // Join room
    socket.on(socketEvents.ROOM_JOIN, async (data: unknown) => {
      const parsed = socketRoomJoinSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(socketEvents.ERROR, { message: 'Invalid join data' });
        return;
      }

      try {
        const { room, player, isReconnect } = await joinRoom({
          roomCode: parsed.data.roomCode,
          nickname: parsed.data.nickname,
          budgetScale: parsed.data.budgetScale,
          clientId: parsed.data.clientId,
        });

        socketData.playerId = player._id.toString();
        socketData.roomId = room._id.toString();
        socketData.roomCode = room.roomCode;

        // Join socket room
        socket.join(room.roomCode);

        // Get all players in room
        const players = await getPlayersInRoom(room._id);

        // Send room state to joining player
        socket.emit(socketEvents.ROOM_STATE, {
          status: room.status,
          players: players.map((p) => ({
            id: p._id.toString(),
            nickname: p.nickname,
            isHost: p.isHost,
            finished: p.finished,
          })),
          progress: room.progress,
          isReconnect,
          playerId: player._id.toString(),
          seed: player.seed,
          isHost: player.isHost,
        });

        // Notify others about new player (if not reconnect)
        if (!isReconnect) {
          socket.to(room.roomCode).emit(socketEvents.PLAYER_JOINED, {
            id: player._id.toString(),
            nickname: player.nickname,
            isHost: player.isHost,
          });

          // Broadcast updated state
          io.to(room.roomCode).emit(socketEvents.PROGRESS_UPDATE, {
            finishedPlayersCount: room.progress.finishedPlayersCount,
            totalPlayers: players.length,
          });
        }

        console.log(
          `Player ${player.nickname} ${isReconnect ? 'reconnected to' : 'joined'} room ${room.roomCode}`
        );
      } catch (error) {
        console.error('Join room error:', error);
        socket.emit(socketEvents.ERROR, {
          message: error instanceof Error ? error.message : 'Failed to join room',
        });
      }
    });

    // Submit vote
    socket.on(socketEvents.SWIPE_VOTE, async (data: unknown) => {
      const parsed = socketSwipeVoteSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(socketEvents.ERROR, { message: 'Invalid vote data' });
        return;
      }

      try {
        await submitVote({
          roomId: parsed.data.roomId,
          playerId: parsed.data.playerId,
          cardId: parsed.data.cardId,
          vote: parsed.data.vote,
        });

        // Acknowledge vote
        socket.emit('vote:ack', { cardId: parsed.data.cardId });
      } catch (error) {
        console.error('Vote error:', error);
        socket.emit(socketEvents.ERROR, { message: 'Failed to submit vote' });
      }
    });

    // Player finished swiping
    socket.on(socketEvents.SWIPE_FINISH, async (data: unknown) => {
      const parsed = socketSwipeFinishSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(socketEvents.ERROR, { message: 'Invalid finish data' });
        return;
      }

      try {
        await markPlayerFinished(new ObjectId(parsed.data.playerId));

        const progress = await getRoomProgress(new ObjectId(parsed.data.roomId));

        // Broadcast progress update
        if (socketData.roomCode) {
          io.to(socketData.roomCode).emit(socketEvents.PROGRESS_UPDATE, {
            finishedPlayersCount: progress.finishedPlayersCount,
            totalPlayers: progress.totalPlayers,
          });
        }

        console.log(
          `Player ${parsed.data.playerId} finished. Progress: ${progress.finishedPlayersCount}/${progress.totalPlayers}`
        );
      } catch (error) {
        console.error('Finish error:', error);
        socket.emit(socketEvents.ERROR, { message: 'Failed to mark finished' });
      }
    });

    // Host starts swiping
    socket.on(socketEvents.HOST_START, async (data: unknown) => {
      const parsed = socketHostStartSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(socketEvents.ERROR, { message: 'Invalid start data' });
        return;
      }

      try {
        const room = await startSwiping(new ObjectId(parsed.data.roomId));
        const players = await getPlayersInRoom(room._id);
        const cards = await getCardsForRoom(room._id);

        // Broadcast new room state
        io.to(room.roomCode).emit(socketEvents.ROOM_STATE, {
          status: room.status,
          players: players.map((p) => ({
            id: p._id.toString(),
            nickname: p.nickname,
            isHost: p.isHost,
            finished: p.finished,
          })),
          progress: room.progress,
          cards: cards.map((c) => ({
            _id: c._id.toString(),
            type: c.type,
            destinationId: c.destinationId,
            title: c.title,
            description: c.description,
            tags: c.tags,
            imageUrl: c.imageUrl,
          })),
        });

        console.log(`Room ${room.roomCode} started swiping`);
      } catch (error) {
        console.error('Start error:', error);
        socket.emit(socketEvents.ERROR, { message: 'Failed to start swiping' });
      }
    });

    // Host generates results
    socket.on(socketEvents.HOST_GENERATE_RESULTS, async (data: unknown) => {
      const parsed = socketHostGenerateResultsSchema.safeParse(data);
      if (!parsed.success) {
        socket.emit(socketEvents.ERROR, { message: 'Invalid generate data' });
        return;
      }

      try {
        const roomId = new ObjectId(parsed.data.roomId);
        const room = await getRoomByCode(socketData.roomCode || '');

        if (!room) {
          socket.emit(socketEvents.ERROR, { message: 'Room not found' });
          return;
        }

        // Update status to generating
        await updateRoomStatus(roomId, 'generating');

        // Broadcast generating status
        io.to(room.roomCode).emit(socketEvents.ROOM_STATE, {
          status: 'generating',
          players: (await getPlayersInRoom(room._id)).map((p) => ({
            id: p._id.toString(),
            nickname: p.nickname,
            isHost: p.isHost,
            finished: p.finished,
          })),
          progress: room.progress,
        });

        // Compute scores
        const scoringResult = await computeTopDestinations(roomId);

        if (scoringResult.top3.length === 0) {
          socket.emit(socketEvents.ERROR, {
            message: 'No valid destinations found. All may have been vetoed.',
          });
          await updateRoomStatus(roomId, 'swiping');
          return;
        }

        // Generate itineraries
        const itineraries = await generateAllItineraries(
          roomId,
          scoringResult.top3,
          scoringResult.debugBreakdown.tagWeights
        );

        // Build final results
        const topDestinations = scoringResult.top3.map((dest) => ({
          destinationId: dest.destinationId,
          score: dest.score,
          vetoedBy: dest.vetoedBy,
          itineraryMarkdown: itineraries.get(dest.destinationId) || '',
          perPlayerScores: dest.perPlayerScores,
        }));

        // Save results
        await saveResults(roomId, topDestinations);

        // Update status to done
        await updateRoomStatus(roomId, 'done');

        // Broadcast results
        io.to(room.roomCode).emit(socketEvents.RESULTS_READY, {
          top3: topDestinations,
        });

        io.to(room.roomCode).emit(socketEvents.ROOM_STATE, {
          status: 'done',
          players: (await getPlayersInRoom(room._id)).map((p) => ({
            id: p._id.toString(),
            nickname: p.nickname,
            isHost: p.isHost,
            finished: p.finished,
          })),
          progress: await getRoomProgress(room._id),
        });

        console.log(`Room ${room.roomCode} results generated`);
      } catch (error) {
        console.error('Generate results error:', error);
        socket.emit(socketEvents.ERROR, { message: 'Failed to generate results' });
        if (socketData.roomId) {
          await updateRoomStatus(new ObjectId(socketData.roomId), 'swiping');
        }
      }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
      // Player stays in room (can reconnect with clientId)
    });
  });
}
