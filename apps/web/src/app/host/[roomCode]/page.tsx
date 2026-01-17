'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getRoom, startSwiping, generateResults, getResults } from '@/lib/api';
import { connectSocket, socketEvents, disconnectSocket } from '@/lib/socket';
import { getClientId } from '@/lib/clientId';
import { useGameStore } from '@/lib/store';
import ReactMarkdown from 'react-markdown';

type RoomStatus = 'lobby' | 'swiping' | 'generating' | 'done';

interface Player {
  id: string;
  nickname: string;
  isHost: boolean;
  finished: boolean;
}

export default function HostPage() {
  const params = useParams();
  const router = useRouter();
  const roomCode = (params.roomCode as string).toUpperCase();

  const {
    roomId,
    setRoom,
    setStatus,
    status,
    results,
    setResults,
    setProgress,
    progress,
  } = useGameStore();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [players, setPlayers] = useState<Player[]>([]);
  const [isStarting, setIsStarting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [shareLink, setShareLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedResult, setSelectedResult] = useState(0);

  // Load room data and connect socket
  useEffect(() => {
    async function initialize() {
      try {
        const { data: roomData, error: roomError } = await getRoom(roomCode);
        if (roomError || !roomData) {
          setError('Room not found');
          setIsLoading(false);
          return;
        }

        setRoom(roomData.room._id, roomCode);
        setStatus(roomData.room.status as RoomStatus);
        setProgress(roomData.room.progress);
        setPlayers(roomData.players.map((p) => ({
          id: p._id,
          nickname: p.nickname,
          isHost: p.isHost,
          finished: p.finished,
        })));

        // Set share link
        const baseUrl = window.location.origin;
        setShareLink(`${baseUrl}/join/${roomCode}`);

        // If done, load results
        if (roomData.room.status === 'done') {
          const { data: resultsData } = await getResults(roomData.room._id);
          if (resultsData) {
            setResults(resultsData.results.topDestinations);
          }
        }

        // Connect to socket
        const socket = connectSocket();
        const clientId = getClientId();

        socket.emit(socketEvents.ROOM_JOIN, {
          roomCode,
          nickname: 'Host',
          budgetScale: 3,
          clientId,
        });

        socket.on(socketEvents.ROOM_STATE, (data: {
          status: RoomStatus;
          players: Player[];
          progress?: { totalPlayers: number; finishedPlayersCount: number };
        }) => {
          setStatus(data.status);
          setPlayers(data.players);
          if (data.progress) {
            setProgress(data.progress);
          }
        });

        socket.on(socketEvents.PLAYER_JOINED, (player: Player) => {
          setPlayers((prev) => [...prev.filter((p) => p.id !== player.id), player]);
        });

        socket.on(socketEvents.PROGRESS_UPDATE, (data: { totalPlayers: number; finishedPlayersCount: number }) => {
          setProgress(data);
        });

        socket.on(socketEvents.RESULTS_READY, (data: { top3: typeof results }) => {
          setResults(data.top3);
          setStatus('done');
          setIsGenerating(false);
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
  }, [roomCode, setRoom, setStatus, setProgress, setResults]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      // Fallback
      const input = document.createElement('input');
      input.value = shareLink;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleStart = async () => {
    if (!roomId) return;

    setIsStarting(true);
    try {
      const socket = connectSocket();
      socket.emit(socketEvents.HOST_START, { roomId });
    } catch (err) {
      setError('Failed to start swiping');
    } finally {
      setIsStarting(false);
    }
  };

  const handleGenerateResults = async () => {
    if (!roomId) return;

    setIsGenerating(true);
    try {
      const socket = connectSocket();
      socket.emit(socketEvents.HOST_GENERATE_RESULTS, { roomId });
    } catch (err) {
      setError('Failed to generate results');
      setIsGenerating(false);
    }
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

  return (
    <div className="min-h-screen p-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Host Dashboard</h1>
          <div className="flex items-center justify-center gap-2">
            <span className="text-gray-600">Room Code:</span>
            <span className="font-mono font-bold text-2xl">{roomCode}</span>
          </div>
        </div>

        {/* Share Link */}
        {status === 'lobby' && (
          <div className="bg-white rounded-2xl p-6 shadow-lg mb-6">
            <h2 className="text-lg font-semibold mb-3">Share with Friends</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={shareLink}
                readOnly
                className="flex-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
              />
              <button
                onClick={handleCopyLink}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  copied
                    ? 'bg-green-500 text-white'
                    : 'bg-blue-500 text-white hover:bg-blue-600'
                }`}
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        {/* Players */}
        <div className="bg-white rounded-2xl p-6 shadow-lg mb-6">
          <h2 className="text-lg font-semibold mb-3">
            Players ({players.length})
          </h2>
          <div className="space-y-2">
            {players.map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full ${
                    player.finished ? 'bg-green-500' : 'bg-gray-300'
                  }`} />
                  <span className="font-medium">{player.nickname}</span>
                  {player.isHost && (
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">
                      Host
                    </span>
                  )}
                </div>
                {status === 'swiping' && (
                  <span className="text-sm text-gray-500">
                    {player.finished ? 'Done' : 'Swiping...'}
                  </span>
                )}
              </div>
            ))}
            {players.length === 0 && (
              <p className="text-gray-500 text-center py-4">
                Waiting for players to join...
              </p>
            )}
          </div>
        </div>

        {/* Progress (during swiping) */}
        {status === 'swiping' && (
          <div className="bg-white rounded-2xl p-6 shadow-lg mb-6">
            <h2 className="text-lg font-semibold mb-3">Progress</h2>
            <div className="text-center mb-2">
              <span className="text-3xl font-bold">
                {progress.finishedPlayersCount}
              </span>
              <span className="text-gray-500 text-xl">
                {' / '}{progress.totalPlayers}
              </span>
              <span className="text-gray-500 ml-2">players finished</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-green-500 h-3 rounded-full transition-all duration-300"
                style={{
                  width: `${progress.totalPlayers > 0
                    ? (progress.finishedPlayersCount / progress.totalPlayers) * 100
                    : 0}%`
                }}
              />
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-4">
          {status === 'lobby' && (
            <button
              onClick={handleStart}
              disabled={isStarting || players.length < 1}
              className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-semibold text-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isStarting ? 'Starting...' : 'Start Swiping'}
            </button>
          )}

          {status === 'swiping' && (
            <button
              onClick={handleGenerateResults}
              disabled={isGenerating || progress.finishedPlayersCount === 0}
              className="w-full py-4 bg-gradient-to-r from-purple-500 to-indigo-600 text-white rounded-xl font-semibold text-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? 'Generating...' : 'Generate Results'}
            </button>
          )}

          {status === 'generating' && (
            <div className="bg-white rounded-2xl p-8 shadow-lg text-center">
              <div className="animate-spin w-16 h-16 mx-auto mb-4 border-4 border-purple-500 border-t-transparent rounded-full"></div>
              <h2 className="text-xl font-bold mb-2">Generating Results</h2>
              <p className="text-gray-600">
                Creating personalized itineraries for your group...
              </p>
            </div>
          )}

          {status === 'done' && results && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-center">Your Trip Results</h2>

              {/* Result tabs */}
              <div className="flex justify-center gap-2">
                {results.map((result, index) => (
                  <button
                    key={result.destinationId}
                    onClick={() => setSelectedResult(index)}
                    className={`px-6 py-3 rounded-lg font-medium transition-colors ${
                      selectedResult === index
                        ? 'bg-blue-500 text-white'
                        : 'bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    #{index + 1} - {result.destinationId}
                  </button>
                ))}
              </div>

              {/* Selected result */}
              <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
                <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-6 text-white">
                  <div className="text-sm opacity-75 mb-1">#{selectedResult + 1} Choice</div>
                  <h2 className="text-2xl font-bold capitalize">
                    {results[selectedResult].destinationId.replace(/-/g, ' ')}
                  </h2>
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
              <div className="text-center">
                <button
                  onClick={() => router.push('/')}
                  className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Plan Another Trip
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
