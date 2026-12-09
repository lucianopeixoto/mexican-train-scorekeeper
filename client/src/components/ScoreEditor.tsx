import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Plus, ScanLine, Trash2, X } from "lucide-react";
import { deletePhoto, scanTiles, setScore, uploadPhoto } from "../api";
import { useLocale } from "../i18n";
import { preparePhotoForScan } from "../lib/photo";
import {
  tilePoints,
  type Match,
  type Player,
  type Score,
  type Tile,
} from "../types";
import CameraCapture from "./CameraCapture";

interface ScoreEditorProps {
  match: Match;
  player: Player;
  roundDouble: number;
  existing: Score | undefined;
  onClose: () => void;
  onSaved: (match: Match) => void;
}

export default function ScoreEditor({
  match,
  player,
  roundDouble,
  existing,
  onClose,
  onSaved,
}: ScoreEditorProps) {
  const { t, locale, formatNumber } = useLocale();
  const [tiles, setTiles] = useState<Tile[]>(existing?.tiles ?? []);
  const [uncertain, setUncertain] = useState<Set<number>>(new Set());
  const [photoKey, setPhotoKey] = useState<string | null>(
    existing?.photoKey ?? null,
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(
    existing?.photoUrl ?? null,
  );
  const [confidence, setConfidence] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newTile, setNewTile] = useState<Tile>([0, 0]);
  const fileRef = useRef<HTMLInputElement>(null);
  const originalRef = useRef<Blob | null>(null);

  const total = tilePoints(tiles);
  const roundLabel =
    roundDouble === 0
      ? t("editorRoundBlank")
      : t("editorRoundDouble", { n: roundDouble });

  function applyScanResult(result: {
    tiles: Tile[];
    confidence: string;
    uncertainTiles: number[];
    photoKey: string;
    photoUrl: string;
  }): void {
    setTiles(result.tiles);
    setUncertain(new Set(result.uncertainTiles));
    setConfidence(
      result.confidence === "high"
        ? t("confidenceHigh")
        : result.confidence === "medium"
          ? t("confidenceMedium")
          : t("confidenceLow"),
    );
    setPhotoKey(result.photoKey);
    setPhotoUrl(result.photoUrl);
    setNotice(t("reviewNotice"));
  }

  async function handlePhoto(source: Blob): Promise<void> {
    originalRef.current = source;
    setError(null);
    setNotice(null);
    setScanning(true);
    try {
      const prepared = await preparePhotoForScan(source);
      let result = await scanTiles(prepared.blob, locale);
      // Low confidence or a failed first attempt gets one retry with a
      // more aggressively enhanced photo before failing for real.
      if (result.confidence === "low") {
        setNotice(t("scanRetrying"));
        const stronger = await preparePhotoForScan(source, "strong");
        try {
          const retry = await scanTiles(stronger.blob, locale);
          const superseded = result.photoKey;
          result = retry;
          if (superseded !== retry.photoKey) {
            await deletePhoto(superseded).catch(() => undefined);
          }
        } catch {
          // Keep the first result: the user reviews it either way.
        }
      }
      applyScanResult(result);
    } catch (cause) {
      const err = cause as Error & { status?: number; code?: string };
      if (err.code === "vision_not_configured") {
        // Keep the photo attached and fall back to manual entry.
        const prepared = await preparePhotoForScan(source).catch(() => null);
        const uploaded = prepared
          ? await uploadPhoto(prepared.blob).catch(() => null)
          : null;
        if (uploaded) {
          setPhotoKey(uploaded.photoKey);
          setPhotoUrl(uploaded.photoUrl);
        }
        setNotice(t("manualFallbackNotice"));
      } else if (err.code === "vision_error" || err.status === 502) {
        // One retry with a strongly enhanced photo before giving up.
        setNotice(t("scanRetrying"));
        try {
          const stronger = await preparePhotoForScan(source, "strong");
          const retry = await scanTiles(stronger.blob, locale);
          applyScanResult(retry);
        } catch {
          setError(t("visionError"));
        }
      } else {
        setError(t("scanFailed"));
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleSave(points: number, tileList: Tile[], key: string | null): Promise<void> {
    setError(null);
    setSaving(true);
    try {
      const updated = await setScore(match.id, {
        playerId: player.id,
        roundDouble,
        points,
        tiles: tileList,
        photoKey: key,
      });
      onSaved(updated);
    } catch {
      setError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  function updateTile(index: number, half: 0 | 1, value: number): void {
    setTiles((current) =>
      current.map((tile, i) =>
        i === index ? (half === 0 ? [value, tile[1]] : [tile[0], value]) : tile,
      ),
    );
    // Editing a tile clears its "check me" flag: the user reviewed it.
    setUncertain((current) => {
      const next = new Set(current);
      next.delete(index);
      return next;
    });
  }

  const pipOptions = Array.from({ length: match.setSize + 1 }, (_, v) => v);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("editorTitle", { name: player.name, round: roundLabel })}
            </h2>
            <p className="text-sm text-slate-500">{t("editorSubtitle")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeDialog")}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCamera(true)}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <Camera size={16} />
            {t("takePhoto")}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            <ImagePlus size={16} />
            {t("choosePhoto")}
          </button>
          <button
            type="button"
            onClick={() => void handleSave(0, [], null)}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            {t("wentOut")}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              void handlePhoto(file);
            }
            event.target.value = "";
          }}
        />

        {scanning && (
          <p className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600">
            <Loader2 size={16} className="animate-spin" />
            {t("scanning")}
          </p>
        )}
        {notice && (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {notice}
          </p>
        )}
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {photoUrl && (
          <img
            src={photoUrl}
            alt={t("photoAlt")}
            className="mb-4 max-h-56 w-full rounded-lg bg-slate-100 object-contain"
          />
        )}
        {confidence && (
          <p className="mb-2 flex items-center gap-2 text-sm text-slate-600">
            <ScanLine size={16} />
            {t("autoCountWithConfidence", { confidence })}
          </p>
        )}

        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">{t("tilesRemaining")}</h3>
          <span className="text-sm text-slate-600">
            {t("totalPoints", { n: formatNumber(total) })}
          </span>
        </div>
        {tiles.length === 0 ? (
          <p className="mb-4 text-sm text-slate-500">{t("noTiles")}</p>
        ) : (
          <ul className="mb-4 space-y-2">
            {tiles.map((tile, index) => {
              const flagged = uncertain.has(index);
              return (
                <li
                  key={index}
                  className={
                    flagged
                      ? "flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-2 py-1.5"
                      : "flex flex-wrap items-center gap-2"
                  }
                >
                  <select
                    aria-label={t("tileFirstHalf", { n: index + 1 })}
                    value={tile[0]}
                    onChange={(event) =>
                      updateTile(index, 0, Number(event.target.value))
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    {pipOptions.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                  <span className="text-slate-400">|</span>
                  <select
                    aria-label={t("tileSecondHalf", { n: index + 1 })}
                    value={tile[1]}
                    onChange={(event) =>
                      updateTile(index, 1, Number(event.target.value))
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    {pipOptions.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                  <span className="text-sm text-slate-500">
                    = {formatNumber(tile[0] + tile[1])}
                  </span>
                  {flagged && (
                    <span className="text-sm font-medium text-amber-800">
                      {t("uncertainTile")}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={t("removeTile", { n: index + 1 })}
                    onClick={() => {
                      setTiles((current) =>
                        current.filter((_, i) => i !== index),
                      );
                      setUncertain((current) => {
                        const next = new Set<number>();
                        current.forEach((i) => {
                          if (i < index) {
                            next.add(i);
                          } else if (i > index) {
                            next.add(i - 1);
                          }
                        });
                        return next;
                      });
                    }}
                    className="ml-auto rounded-full p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mb-4 flex items-end gap-2">
          <label className="text-sm text-slate-600">
            {t("newTile")}
            <span className="mt-1 flex items-center gap-2">
              <select
                aria-label={t("tileFirstHalf", { n: tiles.length + 1 })}
                value={newTile[0]}
                onChange={(event) =>
                  setNewTile([Number(event.target.value), newTile[1]])
                }
                className="rounded-lg border border-slate-300 px-2 py-1.5"
              >
                {pipOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">|</span>
              <select
                aria-label={t("tileSecondHalf", { n: tiles.length + 1 })}
                value={newTile[1]}
                onChange={(event) =>
                  setNewTile([newTile[0], Number(event.target.value)])
                }
                className="rounded-lg border border-slate-300 px-2 py-1.5"
              >
                {pipOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <button
            type="button"
            onClick={() => setTiles((current) => [...current, newTile])}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
          >
            <Plus size={16} />
            {t("addTile")}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleSave(total, tiles, photoKey)}
          disabled={saving}
          className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {saving
            ? t("saving")
            : t("savePoints", { n: formatNumber(total) })}
        </button>
      </div>

      {showCamera && (
        <CameraCapture
          onCapture={(blob) => {
            setShowCamera(false);
            void handlePhoto(blob);
          }}
          onClose={() => setShowCamera(false)}
          onPickFile={() => {
            setShowCamera(false);
            fileRef.current?.click();
          }}
        />
      )}
    </div>
  );
}
