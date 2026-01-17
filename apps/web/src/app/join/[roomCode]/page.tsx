'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getRoom, joinRoom } from '@/lib/api';
import { getClientId } from '@/lib/clientId';
import { useGameStore } from '@/lib/store';

export default function JoinPage() {
  const params = useParams();
  const router = useRouter();
  const roomCode = (params.roomCode as string).toUpperCase();

  const { setRoom, setPlayer } = useGameStore();

  const [nickname, setNickname] = useState('');
  const [budgetScale, setBudgetScale] = useState(3);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState('');
  const [roomExists, setRoomExists] = useState<boolean | null>(null);

  useEffect(() => {
    async function checkRoom() {
      const { data, error } = await getRoom(roomCode);
      if (error || !data) {
        setRoomExists(false);
        setError('Room not found');
      } else {
        setRoomExists(true);

        // Auto-rejoin if we have a client ID
        const clientId = getClientId();
        if (clientId) {
          const existingPlayer = data.players.find(
            (p) => p._id === clientId || data.players.some((pl) => pl._id)
          );
          // Check if this client was already in the room
        }
      }
    }
    checkRoom();
  }, [roomCode]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nickname.trim()) {
      setError('Please enter a nickname');
      return;
    }

    setIsJoining(true);

    try {
      const clientId = getClientId();
      const { data, error: apiError } = await joinRoom(roomCode, {
        nickname: nickname.trim(),
        budgetScale,
        clientId,
      });

      if (apiError || !data) {
        setError(apiError || 'Failed to join room');
        return;
      }

      // Update store
      setRoom(data.roomId, roomCode);
      setPlayer(data.playerId, data.seed, data.isHost);

      // Navigate based on role
      if (data.isHost) {
        router.push(`/host/${roomCode}`);
      } else {
        router.push(`/room/${roomCode}`);
      }
    } catch (err) {
      setError('Failed to join room');
    } finally {
      setIsJoining(false);
    }
  };

  const budgetLabels = [
    'Backpacker',
    'Budget-Friendly',
    'Moderate',
    'Comfortable',
    'Luxury',
  ];

  if (roomExists === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  if (roomExists === false) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 shadow-lg text-center max-w-sm">
          <div className="text-6xl mb-4">404</div>
          <h1 className="text-2xl font-bold mb-2">Room Not Found</h1>
          <p className="text-gray-600 mb-6">
            The room code <span className="font-mono font-bold">{roomCode}</span> doesn&apos;t exist or has expired.
          </p>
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
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 shadow-lg w-full max-w-sm">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold mb-2">Join Room</h1>
          <p className="text-gray-600">
            Room Code: <span className="font-mono font-bold text-lg">{roomCode}</span>
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleJoin} className="space-y-6">
          {/* Nickname */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Your Nickname
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Enter your name"
              maxLength={20}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg"
            />
          </div>

          {/* Budget Scale */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Your Travel Budget
            </label>
            <div className="mb-2">
              <input
                type="range"
                min="1"
                max="5"
                value={budgetScale}
                onChange={(e) => setBudgetScale(parseInt(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>$</span>
              <span>$$$$$</span>
            </div>
            <div className="text-center mt-2">
              <span className="inline-block px-4 py-2 bg-blue-50 text-blue-700 rounded-full font-medium">
                {budgetLabels[budgetScale - 1]}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isJoining || !nickname.trim()}
            className="w-full py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isJoining ? 'Joining...' : 'Join Room'}
          </button>
        </form>
      </div>
    </div>
  );
}
