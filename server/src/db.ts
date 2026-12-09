import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// Storage uses SQLite through Node's built-in node:sqlite module, so no
// native build step is needed. The database file lives in the server data
// directory (DATA_DIR or server/data), which is gitignored.

export interface MatchRow {
  id: number;
  set_size: number;
  status: "active" | "finished";
  created_at: string;
  finished_at: string | null;
}

export interface PlayerRow {
  id: number;
  match_id: number;
  name: string;
  seat_order: number;
}

export interface ScoreRow {
  id: number;
  match_id: number;
  player_id: number;
  round_double: number;
  points: number;
  tiles_json: string;
  photo_key: string | null;
  updated_at: string;
}

export const DATA_DIR =
  process.env.DATA_DIR ?? join(process.cwd(), "server", "data");

mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(join(DATA_DIR, "mexican-train.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    set_size INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    finished_at TEXT
  );
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    seat_order INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    round_double INTEGER NOT NULL,
    points INTEGER NOT NULL,
    tiles_json TEXT NOT NULL,
    photo_key TEXT,
    updated_at TEXT NOT NULL,
    UNIQUE (match_id, player_id, round_double)
  );
  CREATE INDEX IF NOT EXISTS idx_players_match ON players(match_id);
  CREATE INDEX IF NOT EXISTS idx_scores_match ON scores(match_id);
`);

export function createMatch(
  setSize: number,
  playerNames: string[],
): MatchRow {
  const now = new Date().toISOString();
  const result = db
    .prepare("INSERT INTO matches (set_size, status, created_at) VALUES (?, 'active', ?)")
    .run(setSize, now);
  const matchId = Number(result.lastInsertRowid);
  const insertPlayer = db.prepare(
    "INSERT INTO players (match_id, name, seat_order) VALUES (?, ?, ?)",
  );
  playerNames.forEach((name, index) => {
    insertPlayer.run(matchId, name, index);
  });
  return getMatchRow(matchId) as MatchRow;
}

export function getMatchRow(matchId: number): MatchRow | undefined {
  return db
    .prepare("SELECT * FROM matches WHERE id = ?")
    .get(matchId) as MatchRow | undefined;
}

export function listMatchRows(): MatchRow[] {
  return db
    .prepare("SELECT * FROM matches ORDER BY id DESC")
    .all() as unknown as MatchRow[];
}

export function listPlayers(matchId: number): PlayerRow[] {
  return db
    .prepare("SELECT * FROM players WHERE match_id = ? ORDER BY seat_order")
    .all(matchId) as unknown as PlayerRow[];
}

export function listScores(matchId: number): ScoreRow[] {
  return db
    .prepare("SELECT * FROM scores WHERE match_id = ? ORDER BY round_double DESC, player_id")
    .all(matchId) as unknown as ScoreRow[];
}

export function getPlayer(playerId: number): PlayerRow | undefined {
  return db
    .prepare("SELECT * FROM players WHERE id = ?")
    .get(playerId) as PlayerRow | undefined;
}

export function getScore(
  matchId: number,
  playerId: number,
  roundDouble: number,
): ScoreRow | undefined {
  return db
    .prepare(
      "SELECT * FROM scores WHERE match_id = ? AND player_id = ? AND round_double = ?",
    )
    .get(matchId, playerId, roundDouble) as ScoreRow | undefined;
}

/**
 * Insert or replace a score. Returns the previous photo key, if any, so
 * the caller can delete an orphaned photo file.
 */
export function upsertScore(input: {
  matchId: number;
  playerId: number;
  roundDouble: number;
  points: number;
  tilesJson: string;
  photoKey: string | null;
}): string | null {
  const previous = getScore(input.matchId, input.playerId, input.roundDouble);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO scores
       (match_id, player_id, round_double, points, tiles_json, photo_key, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (match_id, player_id, round_double) DO UPDATE SET
       points = excluded.points,
       tiles_json = excluded.tiles_json,
       photo_key = excluded.photo_key,
       updated_at = excluded.updated_at`,
  ).run(
    input.matchId,
    input.playerId,
    input.roundDouble,
    input.points,
    input.tilesJson,
    input.photoKey,
    now,
  );
  return previous?.photo_key ?? null;
}

/** Delete one score. Returns its photo key, if any. */
export function removeScore(
  matchId: number,
  playerId: number,
  roundDouble: number,
): string | null {
  const previous = getScore(matchId, playerId, roundDouble);
  db.prepare(
    "DELETE FROM scores WHERE match_id = ? AND player_id = ? AND round_double = ?",
  ).run(matchId, playerId, roundDouble);
  return previous?.photo_key ?? null;
}

export function setMatchStatus(
  matchId: number,
  status: "active" | "finished",
): void {
  const finishedAt = status === "finished" ? new Date().toISOString() : null;
  db.prepare("UPDATE matches SET status = ?, finished_at = ? WHERE id = ?").run(
    status,
    finishedAt,
    matchId,
  );
}

/** True when any saved score still references the photo key. */
export function isPhotoReferenced(photoKey: string): boolean {
  const row = db
    .prepare("SELECT 1 AS one FROM scores WHERE photo_key = ? LIMIT 1")
    .get(photoKey) as { one: number } | undefined;
  return row !== undefined;
}

/** Delete a match and everything under it. Returns all its photo keys. */
export function removeMatch(matchId: number): string[] {
  const keys = db
    .prepare("SELECT photo_key FROM scores WHERE match_id = ? AND photo_key IS NOT NULL")
    .all(matchId) as unknown as { photo_key: string }[];
  db.prepare("DELETE FROM scores WHERE match_id = ?").run(matchId);
  db.prepare("DELETE FROM players WHERE match_id = ?").run(matchId);
  db.prepare("DELETE FROM matches WHERE id = ?").run(matchId);
  return keys.map((row) => row.photo_key);
}
