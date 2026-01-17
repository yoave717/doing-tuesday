import { ObjectId } from 'mongodb';
import { config } from '../config.js';
import {
  getRoomsCollection,
  getPlayersCollection,
  getCardsCollection,
  CardDocument,
} from '../db/collections.js';

export interface ItineraryInput {
  destinationName: string;
  destinationCountry: string;
  lengthDays: number;
  season?: string;
  dateRange?: { start: string; end: string };
  departureAirport: string;
  budgetRange: { min: number; max: number; average: number };
  preferenceWeights: Record<string, number>;
}

export interface LLMProvider {
  generateItinerary(input: ItineraryInput): Promise<string>;
}

// OpenAI Provider
class OpenAIProvider implements LLMProvider {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateItinerary(input: ItineraryInput): Promise<string> {
    const prompt = buildPrompt(input);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are a travel expert creating detailed day-by-day itineraries. Output in Markdown format.',
          },
          { role: 'user', content: prompt },
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${error}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }
}

// Anthropic Provider
class AnthropicProvider implements LLMProvider {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateItinerary(input: ItineraryInput): Promise<string> {
    const prompt = buildPrompt(input);

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
        system:
          'You are a travel expert creating detailed day-by-day itineraries. Output in Markdown format.',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${error}`);
    }

    const data = await response.json();
    return data.content[0].text;
  }
}

// Mock Provider for development without API keys
class MockProvider implements LLMProvider {
  async generateItinerary(input: ItineraryInput): Promise<string> {
    const days = [];
    for (let i = 1; i <= input.lengthDays; i++) {
      days.push(`
## Day ${i}

### Morning
- Explore local area and have breakfast at a recommended café
- Visit a popular attraction based on your ${Object.keys(input.preferenceWeights).slice(0, 2).join(' and ')} preferences

### Afternoon
- Enjoy lunch at a local restaurant
- Continue sightseeing or participate in activities

### Evening
- Dinner at a recommended restaurant
- Optional: Evening entertainment or relaxation
`);
    }

    return `# ${input.lengthDays}-Day Itinerary for ${input.destinationName}, ${input.destinationCountry}

**Departure:** ${input.departureAirport}
**Season:** ${input.season || 'Year-round'}
**Budget Level:** ${input.budgetRange.average.toFixed(1)}/5

## Overview
This itinerary is tailored to your group's preferences, focusing on: ${Object.entries(input.preferenceWeights)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([k]) => k)
      .join(', ')}.

${days.join('\n')}

## Tips
- Book accommodations in advance
- Consider travel insurance
- Check visa requirements for your nationality
- Download offline maps for navigation

---
*Generated itinerary - always verify details before booking*
`;
  }
}

function buildPrompt(input: ItineraryInput): string {
  const topPreferences = Object.entries(input.preferenceWeights)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag, weight]) => `${tag} (weight: ${weight.toFixed(1)})`)
    .join(', ');

  const budgetLevel =
    input.budgetRange.average <= 2
      ? 'budget-friendly'
      : input.budgetRange.average <= 3
        ? 'moderate'
        : input.budgetRange.average <= 4
          ? 'comfortable'
          : 'luxury';

  return `Create a ${input.lengthDays}-day travel itinerary for ${input.destinationName}, ${input.destinationCountry}.

Trip Details:
- Departure Airport: ${input.departureAirport}
- Duration: ${input.lengthDays} days
- Travel Period: ${input.dateRange ? `${input.dateRange.start} to ${input.dateRange.end}` : input.season || 'Flexible'}
- Budget Level: ${budgetLevel} (${input.budgetRange.average.toFixed(1)}/5)

Group Preferences (ranked by importance):
${topPreferences || 'General sightseeing'}

Please create a detailed day-by-day itinerary in Markdown format with:
1. A brief overview at the top
2. Each day clearly labeled (Day 1, Day 2, etc.)
3. For each day, include:
   - Morning activities
   - Afternoon activities
   - Evening activities
4. Restaurant and accommodation suggestions matching the budget level
5. Practical tips for the destination

Balance the activities according to the group's preferences while ensuring variety.`;
}

function getProvider(): LLMProvider {
  if (config.llmProvider === 'anthropic' && config.anthropicApiKey) {
    return new AnthropicProvider(config.anthropicApiKey);
  }
  if (config.llmProvider === 'openai' && config.openaiApiKey) {
    return new OpenAIProvider(config.openaiApiKey);
  }
  // Fallback to mock provider
  console.log('No API key configured, using mock itinerary provider');
  return new MockProvider();
}

export async function generateItineraryForDestination(
  roomId: ObjectId,
  destinationId: string,
  tagWeights: Record<string, number>
): Promise<string> {
  const rooms = getRoomsCollection();
  const players = getPlayersCollection();
  const cards = getCardsCollection();

  const room = await rooms.findOne({ _id: roomId });
  if (!room) {
    throw new Error('Room not found');
  }

  const roomPlayers = await players.find({ roomId }).toArray();

  // Calculate average budget
  const budgetSum = roomPlayers.reduce((sum, p) => sum + p.budgetScale, 0);
  const avgBudget = budgetSum / roomPlayers.length;
  const minBudget = Math.min(...roomPlayers.map((p) => p.budgetScale));
  const maxBudget = Math.max(...roomPlayers.map((p) => p.budgetScale));

  // Get destination card
  const destCard = await cards.findOne({
    type: 'destination',
    destinationId,
  });

  if (!destCard) {
    throw new Error(`Destination ${destinationId} not found`);
  }

  // Parse destination name and country
  const [destName, destCountry] = destCard.title.split(', ');

  const lengthDays = room.constraints.lengthDays || 7;

  const input: ItineraryInput = {
    destinationName: destName || destCard.title,
    destinationCountry: destCountry || 'Unknown',
    lengthDays,
    season: room.constraints.season,
    dateRange: room.constraints.dateRange,
    departureAirport: room.constraints.departureAirport,
    budgetRange: { min: minBudget, max: maxBudget, average: avgBudget },
    preferenceWeights: tagWeights,
  };

  const provider = getProvider();
  return provider.generateItinerary(input);
}

export async function generateAllItineraries(
  roomId: ObjectId,
  top3: Array<{ destinationId: string; score: number }>,
  tagWeights: Record<string, Record<string, number>>
): Promise<Map<string, string>> {
  // Merge tag weights from all players
  const mergedWeights: Record<string, number> = {};
  for (const playerWeights of Object.values(tagWeights)) {
    for (const [tag, weight] of Object.entries(playerWeights)) {
      mergedWeights[tag] = (mergedWeights[tag] || 0) + weight;
    }
  }

  const itineraries = new Map<string, string>();

  // Generate itineraries sequentially to avoid rate limits
  for (const dest of top3) {
    try {
      const itinerary = await generateItineraryForDestination(
        roomId,
        dest.destinationId,
        mergedWeights
      );
      itineraries.set(dest.destinationId, itinerary);
    } catch (error) {
      console.error(`Failed to generate itinerary for ${dest.destinationId}:`, error);
      itineraries.set(
        dest.destinationId,
        `# Itinerary Generation Failed\n\nUnable to generate itinerary for this destination. Please try again later.`
      );
    }
  }

  return itineraries;
}
