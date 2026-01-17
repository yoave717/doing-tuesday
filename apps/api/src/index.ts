import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { config } from './config.js';
import { connectToDatabase, closeDatabase } from './db/connection.js';
import { ensureIndexes } from './db/collections.js';
import { roomRoutes } from './routes/rooms.js';
import { setupSocketHandlers } from './socket/handler.js';
import { startContentRefreshJob, stopContentRefreshJob } from './services/contentRefresh.js';

async function main() {
  // Create Fastify instance
  const fastify = Fastify({
    logger: true,
  });

  // Register CORS
  await fastify.register(cors, {
    origin: config.corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  });

  // Health check endpoint
  fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  // Register routes
  await fastify.register(roomRoutes);

  // Connect to MongoDB
  await connectToDatabase();
  await ensureIndexes();

  // Create HTTP server for Socket.IO
  const httpServer = createServer(fastify.server);

  // Create Socket.IO server
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Setup socket handlers
  setupSocketHandlers(io);

  // Start content refresh job (every hour)
  startContentRefreshJob(60 * 60 * 1000);

  // Start server
  try {
    // Listen with Fastify first to set up routes
    await fastify.listen({ port: config.port, host: '0.0.0.0' });

    console.log(`
╔══════════════════════════════════════════════════════════╗
║                     TripSwipe API                         ║
║                                                           ║
║  Server running on http://0.0.0.0:${config.port.toString().padEnd(24)}║
║  Socket.IO ready                                          ║
║  MongoDB connected                                        ║
╚══════════════════════════════════════════════════════════╝
    `);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\nShutting down...');
    stopContentRefreshJob();
    await fastify.close();
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
