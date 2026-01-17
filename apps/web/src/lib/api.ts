const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return { error: data.error || 'Request failed' };
    }

    return { data };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Network error' };
  }
}

export interface CreateRoomParams {
  constraints: {
    departureAirport: string;
    datesMode: 'exact' | 'season';
    dateRange?: { start: string; end: string };
    season?: 'spring' | 'summer' | 'autumn' | 'winter';
    lengthMode: 'hostFixed' | 'playersDecide';
    lengthDays?: number;
  };
}

export interface CreateRoomResponse {
  roomId: string;
  roomCode: string;
  link: string;
  playerId: string;
  clientId: string;
}

export async function createRoom(
  params: CreateRoomParams
): Promise<ApiResponse<CreateRoomResponse>> {
  return fetchApi<CreateRoomResponse>('/rooms', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export interface JoinRoomParams {
  nickname: string;
  budgetScale: number;
  clientId: string;
}

export interface JoinRoomResponse {
  roomId: string;
  playerId: string;
  seed: string;
  isHost: boolean;
  isReconnect: boolean;
}

export async function joinRoom(
  roomCode: string,
  params: JoinRoomParams
): Promise<ApiResponse<JoinRoomResponse>> {
  return fetchApi<JoinRoomResponse>(`/rooms/${roomCode}/join`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export interface RoomData {
  room: {
    _id: string;
    roomCode: string;
    status: 'lobby' | 'swiping' | 'generating' | 'done';
    constraints: CreateRoomParams['constraints'];
    progress: {
      totalPlayers: number;
      finishedPlayersCount: number;
    };
    contentStaleWarning?: boolean;
  };
  players: Array<{
    _id: string;
    nickname: string;
    isHost: boolean;
    finished: boolean;
  }>;
}

export async function getRoom(roomCode: string): Promise<ApiResponse<RoomData>> {
  return fetchApi<RoomData>(`/rooms/${roomCode}`);
}

export interface CardData {
  _id: string;
  type: 'vibe' | 'destination' | 'attraction' | 'constraint';
  destinationId?: string;
  title: string;
  description: string;
  tags: string[];
  imageUrl?: string;
}

export async function getCards(
  roomId: string
): Promise<ApiResponse<{ cards: CardData[] }>> {
  return fetchApi<{ cards: CardData[] }>(`/rooms/${roomId}/cards`);
}

export async function startSwiping(
  roomId: string
): Promise<ApiResponse<{ room: RoomData['room'] }>> {
  return fetchApi<{ room: RoomData['room'] }>(`/rooms/${roomId}/start`, {
    method: 'POST',
  });
}

export async function submitVote(
  roomId: string,
  playerId: string,
  cardId: string,
  vote: -1 | 1 | 3 | -999
): Promise<ApiResponse<{ vote: object }>> {
  return fetchApi<{ vote: object }>(`/rooms/${roomId}/vote`, {
    method: 'POST',
    body: JSON.stringify({ playerId, cardId, vote }),
  });
}

export async function markPlayerFinished(
  roomId: string,
  playerId: string
): Promise<ApiResponse<{ success: boolean }>> {
  return fetchApi<{ success: boolean }>(
    `/rooms/${roomId}/players/${playerId}/finish`,
    { method: 'POST' }
  );
}

export async function getPlayerVotes(
  roomId: string,
  playerId: string
): Promise<ApiResponse<{ votes: Array<{ cardId: string; vote: number }> }>> {
  return fetchApi<{ votes: Array<{ cardId: string; vote: number }> }>(
    `/rooms/${roomId}/players/${playerId}/votes`
  );
}

export interface ResultsData {
  results: {
    _id: string;
    roomId: string;
    createdAt: string;
    topDestinations: Array<{
      destinationId: string;
      score: number;
      vetoedBy: string[];
      itineraryMarkdown: string;
      perPlayerScores: Array<{ playerId: string; score: number }>;
    }>;
  };
}

export async function generateResults(
  roomId: string
): Promise<ApiResponse<ResultsData>> {
  return fetchApi<ResultsData>(`/rooms/${roomId}/generate-results`, {
    method: 'POST',
  });
}

export async function getResults(
  roomId: string
): Promise<ApiResponse<ResultsData>> {
  return fetchApi<ResultsData>(`/rooms/${roomId}/results`);
}
