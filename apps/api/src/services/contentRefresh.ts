import { getCardsCollection, CardDocument } from '../db/collections.js';
import { seedCards, getSeedCardsWithIds } from '../db/seedCards.js';

const CONTENT_FRESH_DAYS = 3;

export interface SearchProvider {
  search(query: string): Promise<{ title: string; description: string; url?: string }[]>;
}

export interface LLMContentProvider {
  generateDestinations(count: number): Promise<Omit<CardDocument, '_id'>[]>;
  generateAttractions(
    destinationId: string,
    count: number
  ): Promise<Omit<CardDocument, '_id'>[]>;
  generateVibes(count: number): Promise<Omit<CardDocument, '_id'>[]>;
}

// Stub implementations for MVP
class StubSearchProvider implements SearchProvider {
  async search(_query: string): Promise<{ title: string; description: string }[]> {
    // In production, this would call Google Search API or similar
    return [];
  }
}

class StubLLMContentProvider implements LLMContentProvider {
  async generateDestinations(_count: number): Promise<Omit<CardDocument, '_id'>[]> {
    // In production, this would call OpenAI/Anthropic to generate destinations
    return [];
  }

  async generateAttractions(
    _destinationId: string,
    _count: number
  ): Promise<Omit<CardDocument, '_id'>[]> {
    return [];
  }

  async generateVibes(_count: number): Promise<Omit<CardDocument, '_id'>[]> {
    return [];
  }
}

export async function refreshContentCache(): Promise<{
  refreshed: boolean;
  newCount: number;
  expiredCount: number;
}> {
  const cards = getCardsCollection();
  const now = new Date();

  // Count expired cards
  const expiredCount = await cards.countDocuments({
    freshUntil: { $lt: now },
  });

  // Count fresh cards
  const freshCount = await cards.countDocuments({
    freshUntil: { $gte: now },
  });

  console.log(`Content cache status: ${freshCount} fresh, ${expiredCount} expired`);

  // If we have no fresh cards, seed the database
  if (freshCount === 0) {
    console.log('No fresh cards found, seeding database with initial content...');

    // Remove all expired cards
    await cards.deleteMany({ freshUntil: { $lt: now } });

    // Insert seed cards
    const seedCardsWithIds = getSeedCardsWithIds();
    await cards.insertMany(seedCardsWithIds);

    return {
      refreshed: true,
      newCount: seedCardsWithIds.length,
      expiredCount,
    };
  }

  // If more than 50% of cards are expired, regenerate
  const totalCount = freshCount + expiredCount;
  const expiredRatio = expiredCount / totalCount;

  if (expiredRatio > 0.5) {
    console.log(`${(expiredRatio * 100).toFixed(0)}% of cards expired, triggering refresh...`);

    // In MVP, we just refresh with seed data
    // In production, this would call LLMContentProvider to generate new content

    // Delete expired cards
    await cards.deleteMany({ freshUntil: { $lt: now } });

    // Refresh seed cards with new freshUntil dates
    const refreshedCards = seedCards.map((card) => ({
      ...card,
      generatedAt: now,
      freshUntil: new Date(now.getTime() + CONTENT_FRESH_DAYS * 24 * 60 * 60 * 1000),
    }));

    const seedCardsWithIds = getSeedCardsWithIds();
    const missingCards = seedCardsWithIds.filter((seedCard) =>
      !refreshedCards.some((rc) => rc.title === seedCard.title)
    );

    if (missingCards.length > 0) {
      await cards.insertMany(missingCards);
    }

    return {
      refreshed: true,
      newCount: missingCards.length,
      expiredCount,
    };
  }

  return {
    refreshed: false,
    newCount: 0,
    expiredCount,
  };
}

export async function ensureFreshContent(): Promise<boolean> {
  const cards = getCardsCollection();
  const now = new Date();

  const freshCount = await cards.countDocuments({
    freshUntil: { $gte: now },
  });

  if (freshCount === 0) {
    console.log('No fresh content available, seeding database...');
    const seedCardsWithIds = getSeedCardsWithIds();
    await cards.insertMany(seedCardsWithIds);
    return true;
  }

  return false;
}

// Content refresh job runner
let refreshInterval: NodeJS.Timeout | null = null;

export function startContentRefreshJob(intervalMs: number = 60 * 60 * 1000): void {
  // Run immediately on startup
  refreshContentCache().catch(console.error);

  // Then run periodically
  refreshInterval = setInterval(() => {
    refreshContentCache().catch(console.error);
  }, intervalMs);

  console.log(`Content refresh job started (interval: ${intervalMs}ms)`);
}

export function stopContentRefreshJob(): void {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
    console.log('Content refresh job stopped');
  }
}
