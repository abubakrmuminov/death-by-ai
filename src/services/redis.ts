import { createClient } from 'redis';
import { config } from '../config/index.js';

export const redis = createClient({ url: config.redisUrl });

redis.on('error', (err) => console.error('Redis Client Error', err));

export async function initRedis() {
  await redis.connect();
}

export const sessionManager = {
  async setGameData(gameId: number, data: any) {
    await redis.set(`game:${gameId}:state`, JSON.stringify(data));
  },

  async getGameData(gameId: number) {
    const data = await redis.get(`game:${gameId}:state`);
    return data ? JSON.parse(data) : null;
  },

  async setUserActiveGame(userId: number, gameId: number) {
    await redis.set(`user:${userId}:active_game`, gameId.toString());
  },

  async getUserActiveGame(userId: number) {
    return await redis.get(`user:${userId}:active_game`);
  },

  async saveResponse(gameId: number, userId: number, response: string) {
    await redis.hSet(`game:${gameId}:responses`, userId.toString(), response);
  },

  async getResponses(gameId: number) {
    return await redis.hGetAll(`game:${gameId}:responses`);
  },

  async placeBet(gameId: number, round: number, ghostId: number, targetId: number) {
    await redis.hSet(`game:${gameId}:bets:${round}`, ghostId.toString(), targetId.toString());
    await redis.expire(`game:${gameId}:bets:${round}`, 3600);
  },

  async getBets(gameId: number, round: number) {
    return await redis.hGetAll(`game:${gameId}:bets:${round}`);
  },

  async clearGame(gameId: number) {
    await redis.del(`game:${gameId}:state`);
    await redis.del(`game:${gameId}:responses`);
  }
};
