# TripSwipe

A LAN-hosted web app for group trip decision-making using Tinder-like swiping. Plan your group trips by swiping through destinations, vibes, and attractions - then get AI-generated itineraries for your top picks.

## Features

- **Room-based Sessions**: Create rooms with unique codes for your group
- **No Login Required**: Join with just a nickname and budget preference
- **Parallel Swiping**: Everyone swipes at the same time on a randomized card deck
- **Voting Options**: Left (No), Right (Yes), Super Like, or Veto
- **Real-time Progress**: Host sees live updates as players finish
- **AI Itineraries**: Get personalized day-by-day travel plans for top 3 destinations
- **Reconnect Support**: Card order is deterministic - reconnecting resumes where you left off

## Tech Stack

- **Frontend**: Next.js 14, React, TypeScript, Tailwind CSS
- **Backend**: Fastify, Socket.IO, TypeScript
- **Database**: MongoDB
- **AI**: OpenAI GPT-4o-mini or Anthropic Claude (configurable)

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm 8+
- MongoDB (local or cloud)

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd tripswipe

# Install dependencies
pnpm install

# Build shared package
pnpm --filter @tripswipe/shared build
```

### Configuration

Copy the example environment files:

```bash
# API configuration
cp apps/api/.env.example apps/api/.env

# Web configuration
cp apps/web/.env.example apps/web/.env
```

Edit the `.env` files with your settings:

**apps/api/.env**
```env
MONGO_URL=mongodb://localhost:27017/tripswipe
PORT=4000
CORS_ORIGIN=http://localhost:3000
LLM_PROVIDER=openai  # or 'anthropic'
OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...
```

**apps/web/.env**
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_WS_URL=http://localhost:4000
```

### Running the App

```bash
# Start both API and web in development mode
pnpm dev

# Or start individually
pnpm dev:api   # API on port 4000
pnpm dev:web   # Web on port 3000
```

### Running Tests

```bash
# Run all tests
pnpm test

# Run tests for specific package
pnpm --filter @tripswipe/shared test
pnpm --filter @tripswipe/api test
```

## LAN Hosting

To host on your local network:

1. Find your LAN IP (e.g., `192.168.1.100`)
2. Update environment variables:
   ```env
   # apps/api/.env
   CORS_ORIGIN=http://192.168.1.100:3000

   # apps/web/.env
   NEXT_PUBLIC_API_URL=http://192.168.1.100:4000
   NEXT_PUBLIC_WS_URL=http://192.168.1.100:4000
   ```
3. Start the servers - they bind to `0.0.0.0` by default
4. Share the join link with players on the same network

## Project Structure

```
tripswipe/
├── apps/
│   ├── api/          # Fastify backend
│   │   ├── src/
│   │   │   ├── db/           # Database connection & collections
│   │   │   ├── routes/       # REST API endpoints
│   │   │   ├── services/     # Business logic
│   │   │   ├── socket/       # Socket.IO handlers
│   │   │   └── utils/        # Utilities
│   │   └── ...
│   └── web/          # Next.js frontend
│       ├── src/
│       │   ├── app/          # Next.js App Router pages
│       │   ├── components/   # React components
│       │   ├── hooks/        # Custom hooks
│       │   └── lib/          # Utilities, API client, store
│       └── ...
└── packages/
    └── shared/       # Shared types, schemas, utilities
        └── src/
            ├── types.ts      # Zod schemas & TypeScript types
            └── shuffle.ts    # Deterministic shuffle algorithm
```

## API Endpoints

### Rooms
- `POST /rooms` - Create a new room
- `GET /rooms/:roomCode` - Get room details
- `POST /rooms/:roomCode/join` - Join a room
- `POST /rooms/:roomId/start` - Start swiping phase
- `GET /rooms/:roomId/cards` - Get cards for room
- `POST /rooms/:roomId/vote` - Submit a vote
- `POST /rooms/:roomId/generate-results` - Generate AI itineraries
- `GET /rooms/:roomId/results` - Get results

### Health
- `GET /health` - API health check

## Socket Events

### Client to Server
- `room:join` - Join a room
- `swipe:vote` - Submit a vote
- `swipe:finish` - Mark player as finished
- `host:start` - Start swiping (host only)
- `host:generateResults` - Generate results (host only)

### Server to Client
- `room:state` - Room state update
- `progress:update` - Swiping progress update
- `results:ready` - Results are ready
- `player:joined` - New player joined
- `error` - Error message

## Vote Values

| Action | Value | Description |
|--------|-------|-------------|
| Left | -1 | No |
| Right | +1 | Yes |
| Super Like | +3 | Strong Yes |
| Veto | -999 | Hard No (excludes destination) |

## Scoring Algorithm

1. **Vibe Weights**: Positive votes on vibe cards increase tag weights
2. **Direct Scores**: Destination/attraction votes add to destination scores
3. **Tag Matching**: Tag weights from vibes boost matching destinations (50% weight)
4. **Veto Exclusion**: Any vetoed destination/attraction is excluded
5. **Total Happiness**: Sum scores across all players, pick top 3

## License

MIT
