import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CardData, RoomData, ResultsData } from './api';

interface Player {
  id: string;
  nickname: string;
  isHost: boolean;
  finished: boolean;
}

interface GameState {
  // Room state
  roomId: string | null;
  roomCode: string | null;
  status: RoomData['room']['status'] | null;
  players: Player[];
  progress: { totalPlayers: number; finishedPlayersCount: number };

  // Player state
  playerId: string | null;
  seed: string | null;
  isHost: boolean;

  // Cards
  cards: CardData[];
  currentCardIndex: number;
  votedCardIds: Set<string>;

  // Results
  results: ResultsData['results']['topDestinations'] | null;

  // Actions
  setRoom: (roomId: string, roomCode: string) => void;
  setPlayer: (playerId: string, seed: string, isHost: boolean) => void;
  setStatus: (status: RoomData['room']['status']) => void;
  setPlayers: (players: Player[]) => void;
  setProgress: (progress: { totalPlayers: number; finishedPlayersCount: number }) => void;
  setCards: (cards: CardData[]) => void;
  nextCard: () => void;
  markVoted: (cardId: string) => void;
  setResults: (results: ResultsData['results']['topDestinations']) => void;
  reset: () => void;
}

const initialState = {
  roomId: null,
  roomCode: null,
  status: null,
  players: [],
  progress: { totalPlayers: 0, finishedPlayersCount: 0 },
  playerId: null,
  seed: null,
  isHost: false,
  cards: [],
  currentCardIndex: 0,
  votedCardIds: new Set<string>(),
  results: null,
};

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      ...initialState,

      setRoom: (roomId, roomCode) => set({ roomId, roomCode }),

      setPlayer: (playerId, seed, isHost) => set({ playerId, seed, isHost }),

      setStatus: (status) => set({ status }),

      setPlayers: (players) => set({ players }),

      setProgress: (progress) => set({ progress }),

      setCards: (cards) => set({ cards, currentCardIndex: 0 }),

      nextCard: () => set((state) => ({
        currentCardIndex: state.currentCardIndex + 1
      })),

      markVoted: (cardId) => set((state) => ({
        votedCardIds: new Set(state.votedCardIds).add(cardId),
      })),

      setResults: (results) => set({ results }),

      reset: () => set(initialState),
    }),
    {
      name: 'tripswipe-game',
      partialize: (state) => ({
        roomId: state.roomId,
        roomCode: state.roomCode,
        playerId: state.playerId,
        seed: state.seed,
        isHost: state.isHost,
      }),
    }
  )
);
