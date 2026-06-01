import { pool } from '../db/schema.js';
import { aiService } from './ai.js';
import { sessionManager } from './redis.js';

export class GameService {
  async createGame(groupId: number) {
    const res = await pool.query(
      'INSERT INTO games (group_id, status) VALUES ($1, $2) RETURNING id',
      [groupId, 'collecting']
    );
    const gameId = res.rows[0].id;
    await sessionManager.setGameData(gameId, { players: [], round: 1, mode: 'judgement', regMsgId: null });
    return gameId;
  }

  async getCollectingGameId(groupId: number) {
    const res = await pool.query(
      "SELECT id FROM games WHERE group_id = $1 AND status = 'collecting' ORDER BY id DESC LIMIT 1",
      [groupId]
    );
    return res.rows[0]?.id;
  }

  async setMode(gameId: number, mode: 'judgement' | 'lone') {
    const state = await sessionManager.getGameData(gameId);
    if (!state) return;
    state.mode = mode;
    await sessionManager.setGameData(gameId, state);
  }

  async addParticipant(gameId: number, tgId: number, username: string) {
    // 1. Ensure user exists
    let userRes = await pool.query('SELECT id FROM users WHERE tg_id = $1', [tgId]);
    let userId;
    if (userRes.rows.length === 0) {
      const newUser = await pool.query(
        'INSERT INTO users (tg_id, username) VALUES ($1, $2) RETURNING id',
        [tgId, username]
      );
      userId = newUser.rows[0].id;
    } else {
      userId = userRes.rows[0].id;
    }

    // 2. Add to participants
    await pool.query(
      'INSERT INTO participants (game_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [gameId, userId]
    );

    // 3. Update Redis cache
    const state = await sessionManager.getGameData(gameId);
    if (!state) return { count: 0, regMsgId: null };
    if (!state.players.find((p: any) => p.userId === userId)) {
      state.players.push({ userId, tgId, username, status: 'alive' });
      await sessionManager.setGameData(gameId, state);
    }
    return { count: state.players.length, regMsgId: state.regMsgId };
  }

  async prepareRound(gameId: number, onRetry?: (err: any) => void) {
    const state = await sessionManager.getGameData(gameId);
    if (!state) return [];
    const scenarios = [];
    for (const player of state.players) {
      if (player.status !== 'alive') continue;
      const scenario = await aiService.generateScenario(onRetry);
      scenarios.push({ userId: player.userId, tgId: player.tgId, username: player.username, scenario });
    }
    state.currentScenarios = scenarios;
    await sessionManager.setGameData(gameId, state);
    return scenarios;
  }

  async finalizeRound(gameId: number, onRetry?: (err: any) => void) {
    const state = await sessionManager.getGameData(gameId);
    if (!state) return [];
    const responses = await sessionManager.getResponses(gameId);
    
    const batch = state.currentScenarios.map((s: any) => ({
      id: s.userId,
      scenario: s.scenario,
      answer: responses[s.tgId] || ""
    }));

    const resultsArr = await aiService.analyzeAnswers(batch, state.mode, onRetry);
    
    // Merge with usernames for UI
    const results = resultsArr.map((r: any) => {
      const scenario = state.currentScenarios.find((s: any) => s.userId === r.id);
      return {
        ...r,
        username: scenario?.username || `Игрок ${r.id}`,
        answer: responses[scenario?.tgId] || "Ничего не предпринял"
      };
    });
    
    // Bonus multiplier
    let multiplier = 1;
    if (state.round === 3) multiplier = 2;
    if (state.round === 5) multiplier = 3;

    // Update DB & state
    for (const res of results) {
      const playerIdx = state.players.findIndex((p: any) => p.userId === res.id);
      if (playerIdx !== -1) {
        state.players[playerIdx].status = res.survived ? 'alive' : 'dead';
      }

      await pool.query(
        'INSERT INTO rounds (game_id, round_number, user_id, scenario, answer, verdict, survived) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [gameId, state.round, res.id, "...", responses[res.id] || "NONE", res.reason, res.survived]
      );
      if (res.survived) {
        await pool.query(
          'UPDATE participants SET survivals_count = survivals_count + $1 WHERE game_id = $2 AND user_id = $3',
          [multiplier, gameId, res.id]
        );
      }
    }

    state.round++;
    await sessionManager.setGameData(gameId, state);
    await sessionManager.clearGame(gameId); // clear responses for next round

    // PROCESS BETS
    const roundBets = await sessionManager.getBets(gameId, state.round - 1);
    for (const [ghostIdStr, targetIdStr] of Object.entries(roundBets)) {
      const ghostId = parseInt(ghostIdStr);
      const targetId = parseInt(targetIdStr);
      const targetSurvived = results.find(r => r.id === targetId)?.survived;
      
      if (targetSurvived) {
        await pool.query('UPDATE users SET soul_points = soul_points + 10 WHERE id = $1', [ghostId]);
      }
      
      await pool.query(
        'INSERT INTO bets (game_id, round_number, ghost_id, target_id, success) VALUES ($1, $2, $3, $4, $5)',
        [gameId, state.round - 1, ghostId, targetId, !!targetSurvived]
      );
    }

    return results;
  }

  async getWinners(gameId: number) {
     const res = await pool.query(
       `SELECT u.username, p.survivals_count, u.tg_id 
        FROM participants p 
        JOIN users u ON p.user_id = u.id 
        WHERE p.game_id = $1 
        ORDER BY p.survivals_count DESC`,
       [gameId]
     );
     return res.rows;
  }

  async getGlobalTop() {
    const res = await pool.query(
      "SELECT username, win_count, soul_points, tg_id FROM users ORDER BY win_count DESC, soul_points DESC LIMIT 10"
    );
    return res.rows;
  }

  async recordWin(tgId: number) {
    await pool.query('UPDATE users SET win_count = win_count + 1 WHERE tg_id = $1', [tgId]);
  }
}

export const gameService = new GameService();
