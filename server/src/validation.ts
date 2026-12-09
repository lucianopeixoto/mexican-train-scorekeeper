import { z } from "zod";

// Validation for the API boundary. Tile values are pip counts on one half
// of a domino; they cannot exceed the largest set (double-18).

export const SET_SIZES = [9, 12, 15, 18] as const;

export const createMatchSchema = z.object({
  setSize: z.union([
    z.literal(9),
    z.literal(12),
    z.literal(15),
    z.literal(18),
  ]),
  playerNames: z
    .array(z.string().trim().min(1).max(40))
    .min(2)
    .max(8)
    .refine((names) => new Set(names).size === names.length, {
      message: "Player names must be unique",
    }),
});

export const tileSchema = z.tuple([
  z.number().int().min(0).max(18),
  z.number().int().min(0).max(18),
]);

export const setScoreSchema = z
  .object({
    playerId: z.number().int().positive(),
    roundDouble: z.number().int().min(0).max(18),
    points: z.number().int().min(0),
    tiles: z.array(tileSchema).max(40),
    photoKey: z.string().min(1).max(200).nullable().optional(),
  })
  .refine(
    (input) =>
      input.points ===
      input.tiles.reduce((sum, [a, b]) => sum + a + b, 0),
    { message: "Points must equal the sum of the tile pips" },
  );

// Shape of the vision service response, validated before anything is
// returned to the client. `uncertain` holds the 0-based indices of tiles
// whose pip count the model doubts, so the review screen can flag them.
export const scanResultSchema = z
  .object({
    tiles: z.array(tileSchema).max(40),
    total: z.number().int().min(0),
    confidence: z.enum(["high", "medium", "low"]),
    uncertain: z.array(z.number().int().min(0)).max(40).default([]),
  })
  .refine((result) => result.uncertain.every((i) => i < result.tiles.length), {
    message: "Uncertain tile indices must refer to returned tiles",
  });

export type ScanResult = z.infer<typeof scanResultSchema>;
