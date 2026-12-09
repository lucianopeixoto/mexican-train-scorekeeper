import type { Dictionary } from "./locales";
import { roundDoubles, standings, type Match } from "./types";

type Translate = (
  key: keyof Dictionary,
  vars?: Record<string, string | number>,
) => string;

function csvCell(value: string | number): string {
  const text = String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function tileLabel(tiles: [number, number][]): string {
  return tiles.map(([a, b]) => `${a}-${b}`).join(", ");
}

/**
 * Builds the CSV text in the active UI language: one row per round per
 * player with a recorded score, then one totals row per player, then
 * the final standings. Semicolon separated, with a UTF-8 BOM so Excel
 * opens it correctly.
 */
export function buildCsv(match: Match, t: Translate): string {
  const lines: (string | number)[][] = [];
  lines.push([t("csvRound"), t("csvPlayer"), t("csvTiles"), t("csvPoints")]);
  for (const round of roundDoubles(match.setSize)) {
    for (const player of match.players) {
      const score = match.scores.find(
        (s) => s.playerId === player.id && s.roundDouble === round,
      );
      if (!score) {
        continue;
      }
      lines.push([
        round === 0
          ? t("csvRoundBlank")
          : t("csvRoundDouble", { n: round }),
        player.name,
        tileLabel(score.tiles),
        score.points,
      ]);
    }
  }
  lines.push([]);
  lines.push([t("csvTotal"), t("csvPlayer"), "", t("csvPoints")]);
  for (const { player, total } of standings(match)) {
    lines.push([t("csvTotal"), player.name, "", total]);
  }
  lines.push([]);
  lines.push([t("csvFinalStandings"), t("csvPlayer"), "", t("csvPoints")]);
  standings(match).forEach(({ player, total }, index) => {
    lines.push([t("csvPlace", { n: index + 1 }), player.name, "", total]);
  });
  return (
    "\uFEFF" +
    lines.map((row) => row.map(csvCell).join(";")).join("\r\n") +
    "\r\n"
  );
}

export function downloadCsv(match: Match, t: Translate): void {
  const date = new Date(match.createdAt).toISOString().slice(0, 10);
  const blob = new Blob([buildCsv(match, t)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mexican-train-${date}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
