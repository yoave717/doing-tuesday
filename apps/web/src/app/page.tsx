'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createRoom } from '@/lib/api';
import { setClientId } from '@/lib/clientId';
import { useGameStore } from '@/lib/store';

export default function Home() {
  const router = useRouter();
  const { setRoom, setPlayer } = useGameStore();
  const [isCreating, setIsCreating] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');

  // Form state
  const [departureAirport, setDepartureAirport] = useState('');
  const [datesMode, setDatesMode] = useState<'exact' | 'season'>('season');
  const [season, setSeason] = useState<'spring' | 'summer' | 'autumn' | 'winter'>('summer');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [lengthMode, setLengthMode] = useState<'hostFixed' | 'playersDecide'>('hostFixed');
  const [lengthDays, setLengthDays] = useState(7);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!departureAirport.trim()) {
      setError('Please enter a departure airport');
      return;
    }

    setIsCreating(true);

    try {
      const { data, error: apiError } = await createRoom({
        constraints: {
          departureAirport: departureAirport.trim().toUpperCase(),
          datesMode,
          season: datesMode === 'season' ? season : undefined,
          dateRange: datesMode === 'exact' && dateStart && dateEnd
            ? { start: dateStart, end: dateEnd }
            : undefined,
          lengthMode,
          lengthDays: lengthMode === 'hostFixed' ? lengthDays : undefined,
        },
      });

      if (apiError || !data) {
        setError(apiError || 'Failed to create room');
        return;
      }

      // Save client ID from response
      setClientId(data.clientId);

      // Update store
      setRoom(data.roomId, data.roomCode);
      setPlayer(data.playerId, '', true);

      // Navigate to host page
      router.push(`/host/${data.roomCode}`);
    } catch (err) {
      setError('Failed to create room');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code.length === 6) {
      router.push(`/join/${code}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="text-center mb-12">
        <h1 className="text-5xl font-bold text-gray-900 mb-4">TripSwipe</h1>
        <p className="text-xl text-gray-600">Plan your group trip with a swipe</p>
      </div>

      <div className="w-full max-w-lg space-y-8">
        {/* Join Room */}
        <div className="bg-white rounded-2xl p-6 shadow-lg">
          <h2 className="text-xl font-semibold mb-4">Join a Room</h2>
          <form onSubmit={handleJoinRoom} className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter room code"
              maxLength={6}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-center text-2xl tracking-wider uppercase"
            />
            <button
              type="submit"
              disabled={joinCode.length !== 6}
              className="px-6 py-3 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Join
            </button>
          </form>
        </div>

        <div className="text-center text-gray-400">or</div>

        {/* Create Room */}
        <div className="bg-white rounded-2xl p-6 shadow-lg">
          <h2 className="text-xl font-semibold mb-4">Create a Room</h2>

          {error && (
            <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleCreateRoom} className="space-y-4">
            {/* Departure Airport */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Departure Airport
              </label>
              <input
                type="text"
                value={departureAirport}
                onChange={(e) => setDepartureAirport(e.target.value)}
                placeholder="e.g., JFK, LAX, LHR"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Dates Mode */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                When to travel?
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDatesMode('season')}
                  className={`flex-1 py-2 px-4 rounded-lg border ${
                    datesMode === 'season'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Season
                </button>
                <button
                  type="button"
                  onClick={() => setDatesMode('exact')}
                  className={`flex-1 py-2 px-4 rounded-lg border ${
                    datesMode === 'exact'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Exact Dates
                </button>
              </div>
            </div>

            {datesMode === 'season' ? (
              <div className="grid grid-cols-4 gap-2">
                {(['spring', 'summer', 'autumn', 'winter'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeason(s)}
                    className={`py-2 px-2 rounded-lg border text-sm capitalize ${
                      season === s
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Start</label>
                  <input
                    type="date"
                    value={dateStart}
                    onChange={(e) => setDateStart(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">End</label>
                  <input
                    type="date"
                    value={dateEnd}
                    onChange={(e) => setDateEnd(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}

            {/* Trip Length */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Trip Length
              </label>
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setLengthMode('hostFixed')}
                  className={`flex-1 py-2 px-4 rounded-lg border ${
                    lengthMode === 'hostFixed'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Fixed
                </button>
                <button
                  type="button"
                  onClick={() => setLengthMode('playersDecide')}
                  className={`flex-1 py-2 px-4 rounded-lg border ${
                    lengthMode === 'playersDecide'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  Players Decide
                </button>
              </div>
              {lengthMode === 'hostFixed' && (
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="3"
                    max="21"
                    value={lengthDays}
                    onChange={(e) => setLengthDays(parseInt(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-lg font-medium w-16 text-center">
                    {lengthDays} days
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isCreating}
              className="w-full py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCreating ? 'Creating...' : 'Create Room'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
