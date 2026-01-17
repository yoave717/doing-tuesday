export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  mongoUrl: process.env.MONGO_URL || 'mongodb://localhost:27017/tripswipe',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  llmProvider: (process.env.LLM_PROVIDER || 'openai') as 'openai' | 'anthropic',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  contentRefreshCron: process.env.CONTENT_REFRESH_CRON || '0 * * * *',
};
