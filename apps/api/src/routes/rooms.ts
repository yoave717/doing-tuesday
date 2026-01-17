import { FastifyInstance } from 'fastify';
import { ObjectId } from 'mongodb';
import {
  createRoomRequestSchema,
  joinRoomRequestSchema,
  submitVoteRequestSchema,
} from '@tripswipe/shared';
import {
  createRoom,
  getRoomByCode,
  getRoomById,
  joinRoom,
  getPlayersInRoom,
  startSwiping,
  getCardsForRoom,
  markPlayerFinished,
  updateRoomStatus,
} from '../services/roomService.js';
import { submitVote, getVotesForPlayer } from '../services/voteService.js';
import {
  computeTopDestinations,
  saveResults,
  getResultsForRoom,
} from '../services/scoringService.js';
import { generateAllItineraries } from '../services/itineraryService.js';
import { config } from '../config.js';

export async function roomRoutes(fastify: FastifyInstance) {
  // Create a new room
  fastify.post('/rooms', async (request, reply) => {
    const body = createRoomRequestSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: body.error.message });
    }

    try {
      const { room, player } = await createRoom({
        constraints: body.data.constraints,
      });

      const host = request.headers.host || `localhost:${config.port}`;
      const protocol = request.protocol || 'http';
      const link = `${protocol}://${host}/join/${room.roomCode}`;

      return {
        roomId: room._id.toString(),
        roomCode: room.roomCode,
        link,
        playerId: player._id.toString(),
        clientId: player.clientId,
      };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: 'Failed to create room' });
    }
  });

  // Get room by code
  fastify.get<{ Params: { roomCode: string } }>(
    '/rooms/:roomCode',
    async (request, reply) => {
      const { roomCode } = request.params;

      try {
        const room = await getRoomByCode(roomCode);
        if (!room) {
          return reply.status(404).send({ error: 'Room not found' });
        }

        const players = await getPlayersInRoom(room._id);

        return {
          room: {
            ...room,
            _id: room._id.toString(),
            cardSetId: room.cardSetId?.toString(),
          },
          players: players.map((p) => ({
            ...p,
            _id: p._id.toString(),
            roomId: p.roomId.toString(),
          })),
        };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to get room' });
      }
    }
  );

  // Join a room
  fastify.post<{ Params: { roomCode: string } }>(
    '/rooms/:roomCode/join',
    async (request, reply) => {
      const { roomCode } = request.params;
      const body = joinRoomRequestSchema.safeParse(request.body);

      if (!body.success) {
        return reply.status(400).send({ error: body.error.message });
      }

      try {
        const { room, player, isReconnect } = await joinRoom({
          roomCode,
          nickname: body.data.nickname,
          budgetScale: body.data.budgetScale,
          clientId: body.data.clientId,
        });

        return {
          roomId: room._id.toString(),
          playerId: player._id.toString(),
          seed: player.seed,
          isHost: player.isHost,
          isReconnect,
        };
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'Room not found') {
            return reply.status(404).send({ error: error.message });
          }
          if (error.message === 'Room is not accepting new players') {
            return reply.status(400).send({ error: error.message });
          }
        }
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to join room' });
      }
    }
  );

  // Start swiping
  fastify.post<{ Params: { roomId: string } }>(
    '/rooms/:roomId/start',
    async (request, reply) => {
      const { roomId } = request.params;

      try {
        const room = await startSwiping(new ObjectId(roomId));
        return {
          room: {
            ...room,
            _id: room._id.toString(),
            cardSetId: room.cardSetId?.toString(),
          },
        };
      } catch (error) {
        if (error instanceof Error) {
          return reply.status(400).send({ error: error.message });
        }
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to start swiping' });
      }
    }
  );

  // Get cards for a room
  fastify.get<{ Params: { roomId: string } }>(
    '/rooms/:roomId/cards',
    async (request, reply) => {
      const { roomId } = request.params;

      try {
        const cards = await getCardsForRoom(new ObjectId(roomId));
        return {
          cards: cards.map((c) => ({
            ...c,
            _id: c._id.toString(),
          })),
        };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to get cards' });
      }
    }
  );

  // Submit a vote
  fastify.post<{ Params: { roomId: string } }>(
    '/rooms/:roomId/vote',
    async (request, reply) => {
      const { roomId } = request.params;
      const body = submitVoteRequestSchema.safeParse(request.body);

      if (!body.success) {
        return reply.status(400).send({ error: body.error.message });
      }

      try {
        const vote = await submitVote({
          roomId,
          playerId: body.data.playerId,
          cardId: body.data.cardId,
          vote: body.data.vote,
        });

        return {
          vote: {
            ...vote,
            _id: vote._id.toString(),
            roomId: vote.roomId.toString(),
            playerId: vote.playerId.toString(),
            cardId: vote.cardId.toString(),
          },
        };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to submit vote' });
      }
    }
  );

  // Mark player as finished
  fastify.post<{ Params: { roomId: string; playerId: string } }>(
    '/rooms/:roomId/players/:playerId/finish',
    async (request, reply) => {
      const { playerId } = request.params;

      try {
        await markPlayerFinished(new ObjectId(playerId));
        return { success: true };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to mark player finished' });
      }
    }
  );

  // Get player votes
  fastify.get<{ Params: { roomId: string; playerId: string } }>(
    '/rooms/:roomId/players/:playerId/votes',
    async (request, reply) => {
      const { roomId, playerId } = request.params;

      try {
        const votes = await getVotesForPlayer(
          new ObjectId(roomId),
          new ObjectId(playerId)
        );
        return {
          votes: votes.map((v) => ({
            cardId: v.cardId.toString(),
            vote: v.vote,
          })),
        };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to get votes' });
      }
    }
  );

  // Generate results
  fastify.post<{ Params: { roomId: string } }>(
    '/rooms/:roomId/generate-results',
    async (request, reply) => {
      const { roomId } = request.params;
      const roomObjectId = new ObjectId(roomId);

      try {
        // Update status to generating
        await updateRoomStatus(roomObjectId, 'generating');

        // Compute top 3 destinations
        const scoringResult = await computeTopDestinations(roomObjectId);

        if (scoringResult.top3.length === 0) {
          return reply.status(400).send({
            error: 'No valid destinations found. All destinations may have been vetoed.',
          });
        }

        // Generate itineraries
        const itineraries = await generateAllItineraries(
          roomObjectId,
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
        const results = await saveResults(roomObjectId, topDestinations);

        // Update room status to done
        await updateRoomStatus(roomObjectId, 'done');

        return {
          results: {
            ...results,
            _id: results._id.toString(),
            roomId: results.roomId.toString(),
          },
        };
      } catch (error) {
        fastify.log.error(error);
        // Reset status on error
        await updateRoomStatus(roomObjectId, 'swiping');
        return reply.status(500).send({ error: 'Failed to generate results' });
      }
    }
  );

  // Get results for a room
  fastify.get<{ Params: { roomId: string } }>(
    '/rooms/:roomId/results',
    async (request, reply) => {
      const { roomId } = request.params;

      try {
        const results = await getResultsForRoom(new ObjectId(roomId));
        if (!results) {
          return reply.status(404).send({ error: 'Results not found' });
        }

        return {
          results: {
            ...results,
            _id: results._id.toString(),
            roomId: results.roomId.toString(),
          },
        };
      } catch (error) {
        fastify.log.error(error);
        return reply.status(500).send({ error: 'Failed to get results' });
      }
    }
  );
}
