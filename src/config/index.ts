import dotenv from 'dotenv';

dotenv.config();

function getEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`Missing environment variable: ${name}`);
  return val;
}

export const config = {
  botToken: getEnv('BOT_TOKEN'),
  apiKeys: getEnv('API_KEYS').split(',').map(k => k.trim()),
  databaseUrl: getEnv('DATABASE_URL'),
  redisUrl: getEnv('REDIS_URL'),
};
