import { Bot } from 'grammy';
import { config } from './config/index.js';
import { initDb } from './db/schema.js';
import { initRedis } from './services/redis.js';
import { setupHandlers } from './bot/handlers.js';

async function bootstrap() {
  console.log('🚀 Starting DeathByAI Bot...');

  // 1. Init Infrastructure
  await initDb();
  await initRedis();
  console.log('✅ Infrastructure ready');

  // 2. Init Bot
  const bot = new Bot(config.botToken);
  
  await setupHandlers(bot);

  // 3. Start
  bot.start({
    onStart: (info) => console.log(`🤖 Bot @${info.username} is running!`)
  });
}

bootstrap().catch(err => {
  console.error('💥 Fatal error during bootstrap:', err);
  process.exit(1);
});
