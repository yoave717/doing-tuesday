import { ObjectId } from 'mongodb';
import { VoteValue, VOTE_VALUES } from '@tripswipe/shared';
import { getVotesCollection, VoteDocument } from '../db/collections.js';

export interface SubmitVoteInput {
  roomId: string;
  playerId: string;
  cardId: string;
  vote: VoteValue;
}

export async function submitVote(input: SubmitVoteInput): Promise<VoteDocument> {
  const votes = getVotesCollection();

  const voteDoc: VoteDocument = {
    _id: new ObjectId(),
    roomId: new ObjectId(input.roomId),
    playerId: new ObjectId(input.playerId),
    cardId: new ObjectId(input.cardId),
    vote: input.vote,
    createdAt: new Date(),
  };

  // Upsert to handle duplicate votes (update if exists)
  await votes.updateOne(
    {
      roomId: voteDoc.roomId,
      playerId: voteDoc.playerId,
      cardId: voteDoc.cardId,
    },
    { $set: voteDoc },
    { upsert: true }
  );

  return voteDoc;
}

export async function getVotesForRoom(roomId: ObjectId): Promise<VoteDocument[]> {
  const votes = getVotesCollection();
  return votes.find({ roomId }).toArray();
}

export async function getVotesForPlayer(
  roomId: ObjectId,
  playerId: ObjectId
): Promise<VoteDocument[]> {
  const votes = getVotesCollection();
  return votes.find({ roomId, playerId }).toArray();
}

export async function getPlayerProgress(
  roomId: ObjectId,
  playerId: ObjectId,
  totalCards: number
): Promise<{ votedCount: number; totalCards: number }> {
  const votes = getVotesCollection();
  const votedCount = await votes.countDocuments({ roomId, playerId });
  return { votedCount, totalCards };
}
