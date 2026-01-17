'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { shuffleWithSeed } from '@tripswipe/shared';
import { getRoom, getCards, submitVote, markPlayerFinished, getPlayerVotes, getResults, type CardData } from '@/lib/api';
import { connectSocket, socketEvents, disconnectSocket } from '@/lib/socket';
import { getClientId } from '@/lib/clientId';
import { useGameStore } from '@/lib/store';
import { SwipeCard, SwipeButtons } from '@/components/SwipeCard';
import ReactMarkdown from 'react-markdown';

type RoomStatus = 'lobby' | 'swiping' | 'generating' | 'done';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const roomCode = (params.roomCode as string).toUpperCase();

  const {
    roomId,
    playerId,
    seed,
    setRoom,
    setPlayer,
    setStatus,
    status,
    cards,
    setCards,
    currentCardIndex,
    nextCard,
    markVoted,
    votedCardIds,
    results,
    setResults,
    setProgress,
    progress,
  } = useGameStore();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [shuffledCards, setShuffledCards] = useState<CardData[]>([]);
  const [isSwipeAnimating, setIsSwipeAnimating] = useState(false);
  const [selectedResult, setSelectedResult] = useState(0);

  // Load room data and connect socket
  useEffect(() => {
    async function initialize() {
      try {
        // Get room data
        const { data: roomData, error: roomError } = await getRoom(roomCode);
        if (roomError || !roomData) {
          setError('Room not found');
          return;
        }

        setStatus(roomData.room.status as RoomStatus);
        setProgress(roomData.room.progress);

        // Check if player is in this room
        const clientId = getClientId();
        const player = roomData.players.find((p) => {
          // This is a simplification - in real app we'd need to check clientId
          return playerId === p._id;
        });

        if (!player && !playerId) {
          // Redirect to join page
          router.push(`/join/${roomCode}`);
          return;
        }

        setRoom(roomData.room._id, roomCode);

        // If swiping, load cards
        if (roomData.room.status === 'swiping' || roomData.room.status === 'generating') {
          await loadCards(roomData.room._id);
        }

        // If done, load results
        if (roomData.room.status === 'done') {
          const { data: resultsData } = await getResults(roomData.room._id);
          if (resultsData) {
            setResults(resultsData.results.topDestinations);
          }
        }

        // Connect to socket
        const socket = connectSocket();

        socket.on(socketEvents.ROOM_STATE, (data: { status: RoomStatus; cards?: CardData[]; progress?: { totalPlayers: number; finishedPlayersCount: number } }) => {
          setStatus(data.status);
          if (data.cards && data.cards.length > 0) {
            setCards(data.cards);
          }
          if (data.progress) {
            setProgress(data.progress);
          }
        });

        socket.on(socketEvents.PROGRESS_UPDATE, (data: { totalPlayers: number; finishedPlayersCount: number }) => {
          setProgress(data);
        });

        socket.on(socketEvents.RESULTS_READY, (data: { top3: typeof results }) => {
          setResults(data.top3);
          setStatus('done');
        });

        socket.emit(socketEvents.ROOM_JOIN, {
          roomCode,
          nickname: 'Player',
          budgetScale: 3,
          clientId,
        });

        setIsLoading(false);
      } catch (err) {
        setError('Failed to load room');
        setIsLoading(false);
      }
    }

    initialize();

    return () => {
      disconnectSocket();
    };
  }, [roomCode, playerId, router, setRoom, setPlayer, setStatus, setCards, setResults, setProgress]);

  // Load and shuffle cards
  const loadCards = useCallback(async (roomIdToUse: string) => {
    const { data, error } = await getCards(roomIdToUse);
    if (error || !data) {
      console.error('Failed to load cards:', error);
      return;
    }

    setCards(data.cards);

    // Load existing votes to resume
    if (playerId) {
      const { data: votesData } = await getPlayerVotes(roomIdToUse, playerId);
      if (votesData) {
        votesData.votes.forEach((v) => markVoted(v.cardId));
      }
    }
  }, [playerId, setCards, markVoted]);

  // Shuffle cards when seed and cards are available
  useEffect(() => {
    if (cards.length > 0 && seed) {
      const shuffled = shuffleWithSeed(seed, cards);
      setShuffledCards(shuffled);
    }
  }, [cards, seed]);

  // Handle swipe
  const handleSwipe = async (direction: 'left' | 'right' | 'super' | 'veto') => {
    if (!roomId || !playerId || isSwipeAnimating) return;

    const currentCard = shuffledCards[currentCardIndex];
    if (!currentCard) return;

    setIsSwipeAnimating(true);

    const voteValue = direction === 'left' ? -1 :
      direction === 'right' ? 1 :
      direction === 'super' ? 3 : -999;

    // Submit vote
    await submitVote(roomId, playerId, currentCard._id, voteValue as -1 | 1 | 3 | -999);
    markVoted(currentCard._id);

    // Emit socket event
    const socket = connectSocket();
    socket.emit(socketEvents.SWIPE_VOTE, {
      roomId,
      playerId,
      cardId: currentCard._id,
      vote: voteValue,
    });

    // Move to next card after animation
    setTimeout(() => {
      nextCard();
      setIsSwipeAnimating(false);

      // Check if finished
      if (currentCardIndex >= shuffledCards.length - 1) {
        handleFinish();
      }
    }, 300);
  };

  // Handle finish
  const handleFinish = async () => {
    if (!roomId || !playerId) return;

    await markPlayerFinished(roomId, playerId);

    const socket = connectSocket();
    socket.emit(socketEvents.SWIPE_FINISH, {
      roomId,
      playerId,
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 shadow-lg text-center">
          <h1 className="text-2xl font-bold mb-4">Error</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-3 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 transition-colors"
          >
            Go Home
          </button>
        </div>
      </div>
    );
  }

  // Lobby state
  if (status === 'lobby') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 shadow-lg text-center max-w-sm">
          <h1 className="text-2xl font-bold mb-4">Waiting for Host</h1>
          <p className="text-gray-600 mb-6">
            The host will start the swiping session soon.
          </p>
          <div className="animate-pulse">
            <div className="w-16 h-16 mx-auto rounded-full bg-blue-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Swiping state
  if (status === 'swiping') {
    const remainingCards = shuffledCards.length - currentCardIndex;
    const isFinished = currentCardIndex >= shuffledCards.length;

    if (isFinished) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 shadow-lg text-center max-w-sm">
            <div className="text-6xl mb-4">Done!</div>
            <h1 className="text-2xl font-bold mb-4">You&apos;re Done!</h1>
            <p className="text-gray-600 mb-6">
              Waiting for others to finish swiping...
            </p>
            <div className="text-sm text-gray-500">
              {progress.finishedPlayersCount} of {progress.totalPlayers} players finished
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all"
                style={{ width: `${(progress.finishedPlayersCount / progress.totalPlayers) * 100}%` }}
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        {/* Progress bar */}
        <div className="w-full max-w-sm mb-4">
          <div className="flex justify-between text-sm text-gray-500 mb-1">
            <span>{shuffledCards.length - remainingCards} / {shuffledCards.length}</span>
            <span>{remainingCards} remaining</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all"
              style={{ width: `${((shuffledCards.length - remainingCards) / shuffledCards.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Card stack */}
        <div className="relative w-full max-w-sm h-[450px] flex items-center justify-center">
          {shuffledCards.slice(currentCardIndex, currentCardIndex + 3).map((card, index) => (
            <SwipeCard
              key={card._id}
              card={card}
              onSwipe={handleSwipe}
              isActive={index === 0}
            />
          ))}
        </div>

        {/* Swipe buttons */}
        <SwipeButtons
          onSwipe={handleSwipe}
          disabled={isSwipeAnimating || !shuffledCards[currentCardIndex]}
        />

        {/* Legend */}
        <div className="mt-8 flex flex-wrap justify-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-gray-900"></span> Veto
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-red-500"></span> No
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-green-500"></span> Yes
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-amber-400"></span> Super Like
          </span>
        </div>
      </div>
    );
  }

  // Generating state
  if (status === 'generating') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 shadow-lg text-center max-w-sm">
          <div className="animate-spin w-16 h-16 mx-auto mb-4 border-4 border-blue-500 border-t-transparent rounded-full"></div>
          <h1 className="text-2xl font-bold mb-4">Generating Results</h1>
          <p className="text-gray-600">
            Creating personalized itineraries for your group...
          </p>
        </div>
      </div>
    );
  }

  // Done state - show results
  if (status === 'done' && results) {
    return (
      <div className="min-h-screen p-4 pb-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-3xl font-bold text-center mb-2">Your Trip Results</h1>
          <p className="text-gray-600 text-center mb-8">Top 3 destinations for your group</p>

          {/* Result tabs */}
          <div className="flex justify-center gap-2 mb-6">
            {results.map((result, index) => (
              <button
                key={result.destinationId}
                onClick={() => setSelectedResult(index)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  selectedResult === index
                    ? 'bg-blue-500 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                #{index + 1}
              </button>
            ))}
          </div>

          {/* Selected result */}
          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-6 text-white">
              <div className="text-sm opacity-75 mb-1">#{selectedResult + 1} Choice</div>
              <h2 className="text-2xl font-bold">{results[selectedResult].destinationId}</h2>
              <div className="mt-2 text-sm opacity-75">
                Score: {results[selectedResult].score.toFixed(1)} points
              </div>
            </div>

            <div className="p-6">
              <div className="prose max-w-none">
                <ReactMarkdown>
                  {results[selectedResult].itineraryMarkdown}
                </ReactMarkdown>
              </div>
            </div>
          </div>

          {/* Back to home */}
          <div className="mt-8 text-center">
            <button
              onClick={() => router.push('/')}
              className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
            >
              Plan Another Trip
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
