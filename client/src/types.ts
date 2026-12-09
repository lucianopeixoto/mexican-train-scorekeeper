// Shared shapes returned by the REST API. The server is the source of
// truth; these types mirror the JSON payloads it sends.

export type Tile = [number, number];

export type Confidence = "high" | "medium" | "low";

export interface Player {
  id: number;
  matchId: number;
  name: string;
  seatOrder: number;
}

export interface Score {
  id: number;
  matchId: number;
  playerId: number;
  roundDouble: number;
  points: number;
  tiles: Tile[];
  photoKey: string | null;
  photoUrl: string | null;
  updatedAt: string;
}

export interface Match {
  id: number;
  setSize: number;
  status: "active" | "finished";
  createdAt: string;
  finishedAt: string | null;
  players: Player[];
  scores: Score[];
}

export interface ScanResult {
  tiles: Tile[];
  total: number;
  confidence: Confidence;
  /** 0-based indices of tiles the vision service is unsure about. */
  uncertainTiles: number[];
  photoKey: string;
  photoUrl: string;
}

export function tilePoints(tiles: Tile[]): number {
  return tiles.reduce((sum, [a, b]) => sum + a + b, 0);
}

/** Rounds for a set, from the highest double down to double-blank. */
export function roundDoubles(setSize: number): number[] {
  const rounds: number[] = [];
  for (let d = setSize; d >= 0; d -= 1) {
    rounds.push(d);
  }
  return rounds;
}

export function playerTotal(match: Match, playerId: number): number {
  return match.scores
    .filter((s) => s.playerId === playerId)
    .reduce((sum, s) => sum + s.points, 0);
}

/** Standings sorted by fewest total points first. */
export function standings(match: Match): { player: Player; total: number }[] {
  return [...match.players]
    .sort((a, b) => a.seatOrder - b.seatOrder)
    .map((player) => ({ player, total: playerTotal(match, player.id) }))
    .sort((a, b) => a.total - b.total);
}
