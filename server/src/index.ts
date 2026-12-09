import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import { z } from "zod";
import {
  DATA_DIR,
  createMatch,
  getMatchRow,
  getPlayer,
  getScore,
  isPhotoReferenced,
  listMatchRows,
  listPlayers,
  listScores,
  removeMatch,
  removeScore,
  setMatchStatus,
  upsertScore,
  type MatchRow,
  type PlayerRow,
  type ScoreRow,
} from "./db.js";
import {
  countTilesFromPhoto,
  VisionNotConfiguredError,
  VisionServiceError,
} from "./scan.js";
import { createMatchSchema, setScoreSchema } from "./validation.js";

const PHOTOS_DIR = join(DATA_DIR, "photos");
mkdirSync(PHOTOS_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: "1mb" }));

// ---------- photos on disk, referenced by key from the database ----------

const PHOTO_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function savePhoto(buffer: Buffer, mimeType: string): string {
  const extension = PHOTO_MIME_TYPES[mimeType] ?? ".jpg";
  const key = `${Date.now()}-${randomBytes(8).toString("hex")}${extension}`;
  writeFileSync(join(PHOTOS_DIR, key), buffer);
  return key;
}

function deletePhotoFile(photoKey: string | null | undefined): void {
  if (!photoKey) {
    return;
  }
  const file = join(PHOTOS_DIR, photoKey);
  if (existsSync(file)) {
    unlinkSync(file);
  }
}

function photoUrl(photoKey: string | null): string | null {
  return photoKey ? `/api/photos/${photoKey}` : null;
}

// ---------- serialization ----------

interface MatchView {
  id: number;
  setSize: number;
  status: "active" | "finished";
  createdAt: string;
  finishedAt: string | null;
  players: { id: number; matchId: number; name: string; seatOrder: number }[];
  scores: {
    id: number;
    matchId: number;
    playerId: number;
    roundDouble: number;
    points: number;
    tiles: [number, number][];
    photoKey: string | null;
    photoUrl: string | null;
    updatedAt: string;
  }[];
}

function matchView(row: MatchRow): MatchView {
  const players: PlayerRow[] = listPlayers(row.id);
  const scores: ScoreRow[] = listScores(row.id);
  return {
    id: row.id,
    setSize: row.set_size,
    status: row.status,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
    players: players.map((p) => ({
      id: p.id,
      matchId: p.match_id,
      name: p.name,
      seatOrder: p.seat_order,
    })),
    scores: scores.map((s) => ({
      id: s.id,
      matchId: s.match_id,
      playerId: s.player_id,
      roundDouble: s.round_double,
      points: s.points,
      tiles: JSON.parse(s.tiles_json) as [number, number][],
      photoKey: s.photo_key,
      photoUrl: photoUrl(s.photo_key),
      updatedAt: s.updated_at,
    })),
  };
}

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function requireMatch(req: Request, res: Response): MatchRow | null {
  const id = parseId(req.params.id as string);
  if (id === null) {
    res.status(400).json({ error: "Invalid match id" });
    return null;
  }
  const match = getMatchRow(id);
  if (!match) {
    res.status(404).json({ error: "Match not found" });
    return null;
  }
  return match;
}

// ---------- matches ----------

app.get("/api/state", (_req, res) => {
  res.json({ matches: listMatchRows().map(matchView) });
});

app.post("/api/matches", (req, res) => {
  const parsed = createMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const match = createMatch(parsed.data.setSize, parsed.data.playerNames);
  res.status(201).json(matchView(match));
});

app.delete("/api/matches/:id", (req, res) => {
  const match = requireMatch(req, res);
  if (!match) {
    return;
  }
  const photoKeys = removeMatch(match.id);
  for (const key of photoKeys) {
    deletePhotoFile(key);
  }
  res.status(204).end();
});

app.post("/api/matches/:id/finish", (req, res) => {
  const match = requireMatch(req, res);
  if (!match) {
    return;
  }
  setMatchStatus(match.id, "finished");
  res.json(matchView(getMatchRow(match.id) as MatchRow));
});

app.post("/api/matches/:id/reopen", (req, res) => {
  const match = requireMatch(req, res);
  if (!match) {
    return;
  }
  setMatchStatus(match.id, "active");
  res.json(matchView(getMatchRow(match.id) as MatchRow));
});

// ---------- scores ----------

app.post("/api/matches/:id/scores", (req, res) => {
  const match = requireMatch(req, res);
  if (!match) {
    return;
  }
  if (match.status === "finished") {
    res.status(409).json({ error: "Match is finished. Reopen it to edit scores." });
    return;
  }
  const parsed = setScoreSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const { playerId, roundDouble, points, tiles, photoKey } = parsed.data;
  const player = getPlayer(playerId);
  if (!player || player.match_id !== match.id) {
    res.status(400).json({ error: "Player does not belong to this match" });
    return;
  }
  if (roundDouble > match.set_size) {
    res.status(400).json({ error: "Round double is larger than the domino set" });
    return;
  }
  if (photoKey) {
    const file = join(PHOTOS_DIR, photoKey);
    if (!existsSync(file)) {
      res.status(400).json({ error: "Photo not found" });
      return;
    }
  }
  const previousPhotoKey = upsertScore({
    matchId: match.id,
    playerId,
    roundDouble,
    points,
    tilesJson: JSON.stringify(tiles),
    photoKey: photoKey ?? null,
  });
  if (previousPhotoKey && previousPhotoKey !== photoKey) {
    deletePhotoFile(previousPhotoKey);
  }
  res.json(matchView(getMatchRow(match.id) as MatchRow));
});

app.delete("/api/matches/:id/scores/:round/:player", (req, res) => {
  const match = requireMatch(req, res);
  if (!match) {
    return;
  }
  if (match.status === "finished") {
    res.status(409).json({ error: "Match is finished. Reopen it to edit scores." });
    return;
  }
  const roundDouble = parseId(req.params.round as string);
  // Round 0 (double-blank) is valid; parseId rejects 0, so handle it here.
  const round = req.params.round === "0" ? 0 : roundDouble;
  const playerId = parseId(req.params.player as string);
  if (round === null || playerId === null) {
    res.status(400).json({ error: "Invalid round or player id" });
    return;
  }
  if (!getScore(match.id, playerId, round)) {
    res.status(404).json({ error: "Score not found" });
    return;
  }
  const photoKey = removeScore(match.id, playerId, round);
  deletePhotoFile(photoKey);
  res.json(matchView(getMatchRow(match.id) as MatchRow));
});

// ---------- photo upload and vision scan ----------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, done) => {
    if (Object.keys(PHOTO_MIME_TYPES).includes(file.mimetype)) {
      done(null, true);
    } else {
      done(new Error("Only JPEG, PNG, and WebP photos are accepted"));
    }
  },
});

app.post("/api/photos", upload.single("photo"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No photo uploaded" });
    return;
  }
  const photoKey = savePhoto(req.file.buffer, req.file.mimetype);
  res.status(201).json({ photoKey, photoUrl: photoUrl(photoKey) });
});

app.post("/api/scan", upload.single("photo"), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No photo uploaded" });
      return;
    }
    const locale =
      typeof req.body?.locale === "string" ? req.body.locale : undefined;
    const scanned = await countTilesFromPhoto(
      req.file.buffer,
      req.file.mimetype,
      locale,
    );
    // The photo is stored only after a successful scan, so the review
    // screen can show it next to the counted tiles.
    const photoKey = savePhoto(req.file.buffer, req.file.mimetype);
    res.json({
      tiles: scanned.tiles,
      total: scanned.total,
      confidence: scanned.confidence,
      uncertainTiles: scanned.uncertain,
      photoKey,
      photoUrl: photoUrl(photoKey),
    });
  } catch (cause) {
    next(cause);
  }
});

app.get("/api/photos/:key", (req, res) => {
  const key = req.params.key as string;
  if (!/^[\w.-]+$/.test(key)) {
    res.status(400).json({ error: "Invalid photo key" });
    return;
  }
  const file = join(PHOTOS_DIR, key);
  if (!existsSync(file)) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }
  const extension = extname(key).toLowerCase();
  const mimeType =
    extension === ".png"
      ? "image/png"
      : extension === ".webp"
        ? "image/webp"
        : "image/jpeg";
  res.type(mimeType).sendFile(file);
});

// Delete an uploaded photo that no saved score references (used to clean
// up a superseded scan attempt). Referenced photos are refused so a
// saved score never loses its picture.
app.delete("/api/photos/:key", (req, res) => {
  const key = req.params.key as string;
  if (!/^[\w.-]+$/.test(key)) {
    res.status(400).json({ error: "Invalid photo key" });
    return;
  }
  if (isPhotoReferenced(key)) {
    res.status(409).json({ error: "Photo is still referenced by a score" });
    return;
  }
  deletePhotoFile(key);
  res.status(204).end();
});

// ---------- client ----------

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, "..", "..", "client", "dist");
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (_req, res) => {
    res.sendFile(join(clientDist, "index.html"));
  });
}

// ---------- errors ----------

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof VisionNotConfiguredError) {
    res.status(503).json({
      code: "vision_not_configured",
      error:
        "Photo counting is not configured on this server. Add an OpenAI-compatible API key (OPENAI_API_KEY) and use manual entry instead.",
    });
    return;
  }
  if (err instanceof VisionServiceError) {
    res.status(err.status).json({ code: "vision_error", error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  if (err instanceof Error) {
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: "Unexpected server error" });
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`Mexican Train scorekeeper listening on port ${port}`);
});
