import { Pool } from "pg";
import dotenv from "dotenv";

dotenv.config();

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      tg_id BIGINT UNIQUE NOT NULL,
      username TEXT,
      total_score INT DEFAULT 0,
      soul_points INT DEFAULT 0,
      games_played INT DEFAULT 0,
      win_count INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS games (
      id SERIAL PRIMARY KEY,
      group_id BIGINT NOT NULL,
      status TEXT NOT NULL, -- 'collecting', 'playing', 'finished'
      current_round INT DEFAULT 1,
      winner_id INT REFERENCES users(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS participants (
      game_id INT REFERENCES games(id),
      user_id INT REFERENCES users(id),
      status TEXT DEFAULT 'alive', -- 'alive', 'dead'
      survivals_count INT DEFAULT 0,
      PRIMARY KEY (game_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS rounds (
      id SERIAL PRIMARY KEY,
      game_id INT REFERENCES games(id),
      round_number INT NOT NULL,
      user_id INT REFERENCES users(id),
      scenario TEXT,
      answer TEXT,
      verdict TEXT,
      survived BOOLEAN
    );

    CREATE TABLE IF NOT EXISTS bets (
      id SERIAL PRIMARY KEY,
      game_id INT REFERENCES games(id),
      round_number INT NOT NULL,
      ghost_id INT REFERENCES users(id),
      target_id INT REFERENCES users(id),
      success BOOLEAN DEFAULT FALSE
    );
  `);
}
