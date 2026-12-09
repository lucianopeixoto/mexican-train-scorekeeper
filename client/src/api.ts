import type { Match, ScanResult, Tile } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message =
      body !== null &&
      typeof body === "object" &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status: number; code?: string };
    err.status = res.status;
    if (
      body !== null &&
      typeof body === "object" &&
      "code" in body &&
      typeof (body as { code: unknown }).code === "string"
    ) {
      err.code = (body as { code: string }).code;
    }
    throw err;
  }
  return body as T;
}

export function fetchState(): Promise<{ matches: Match[] }> {
  return request("/api/state");
}

export function createMatch(
  setSize: number,
  playerNames: string[],
): Promise<Match> {
  return request("/api/matches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setSize, playerNames }),
  });
}

export function deleteMatch(matchId: number): Promise<void> {
  return request(`/api/matches/${matchId}`, { method: "DELETE" });
}

export function finishMatch(matchId: number): Promise<Match> {
  return request(`/api/matches/${matchId}/finish`, { method: "POST" });
}

export function reopenMatch(matchId: number): Promise<Match> {
  return request(`/api/matches/${matchId}/reopen`, { method: "POST" });
}

export function setScore(
  matchId: number,
  input: {
    playerId: number;
    roundDouble: number;
    points: number;
    tiles: Tile[];
    photoKey?: string | null;
  },
): Promise<Match> {
  return request(`/api/matches/${matchId}/scores`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteScore(
  matchId: number,
  roundDouble: number,
  playerId: number,
): Promise<Match> {
  return request(
    `/api/matches/${matchId}/scores/${roundDouble}/${playerId}`,
    { method: "DELETE" },
  );
}

/** Upload a photo and ask the vision service to count the tiles. */
export async function scanTiles(
  file: File | Blob,
  locale: string,
): Promise<ScanResult> {
  const form = new FormData();
  form.append("photo", file);
  form.append("locale", locale);
  return request<ScanResult>("/api/scan", { method: "POST", body: form });
}

/** Delete an uploaded photo that no saved score references. */
export async function deletePhoto(photoKey: string): Promise<void> {
  await request(`/api/photos/${encodeURIComponent(photoKey)}`, {
    method: "DELETE",
  });
}

/** Upload a photo without scanning, for manual entry. Returns its key. */
export async function uploadPhoto(
  file: File | Blob,
): Promise<{ photoKey: string; photoUrl: string }> {
  const form = new FormData();
  form.append("photo", file);
  return request("/api/photos", { method: "POST", body: form });
}
