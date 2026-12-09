import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Download,
  Languages,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  createMatch,
  deleteMatch,
  deleteScore,
  fetchState,
  finishMatch,
  reopenMatch,
} from "./api";
import { downloadCsv } from "./csv";
import ScoreEditor from "./components/ScoreEditor";
import { useLocale } from "./i18n";
import { LOCALES } from "./locales";
import {
  roundDoubles,
  standings,
  type Match,
  type Player,
} from "./types";

const SET_SIZES = [9, 12, 15, 18];

interface EditorTarget {
  player: Player;
  roundDouble: number;
}

export default function App() {
  const { t, locale, setLocale, formatDate, formatNumber } = useLocale();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [setSize, setSetSize] = useState(12);
  const [names, setNames] = useState<string[]>(["", ""]);
  const [creating, setCreating] = useState(false);
  const [editor, setEditor] = useState<EditorTarget | null>(null);

  async function load(): Promise<void> {
    try {
      const state = await fetchState();
      setMatches(state.matches);
      setError(null);
    } catch {
      setError(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // The load message uses the locale active at mount; switching the
    // language afterwards re-renders all visible strings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = matches.find((m) => m.id === selectedId) ?? null;

  async function handleCreate(): Promise<void> {
    const playerNames = names.map((n) => n.trim()).filter(Boolean);
    if (playerNames.length < 2) {
      setError(t("minPlayersError"));
      return;
    }
    if (new Set(playerNames).size !== playerNames.length) {
      setError(t("duplicateNamesError"));
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const match = await createMatch(setSize, playerNames);
      setMatches((current) => [match, ...current]);
      setSelectedId(match.id);
      setShowCreate(false);
      setNames(["", ""]);
    } catch {
      setError(t("createFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function refresh(match: Match): Promise<void> {
    setMatches((current) =>
      current.map((m) => (m.id === match.id ? match : m)),
    );
    setEditor(null);
  }

  async function handleDeleteMatch(match: Match): Promise<void> {
    if (
      !window.confirm(
        t("deleteMatchConfirm", { date: formatDate(match.createdAt) }),
      )
    ) {
      return;
    }
    await deleteMatch(match.id);
    setMatches((current) => current.filter((m) => m.id !== match.id));
    if (selectedId === match.id) {
      setSelectedId(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="text-slate-600">{t("loading")}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <header className="mb-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Trophy className="text-amber-500" />
            {t("appTitle")}
          </h1>
          <label className="flex shrink-0 items-center gap-1.5 text-sm text-slate-600">
            <Languages size={16} aria-hidden />
            <span className="sr-only">{t("languageLabel")}</span>
            <select
              aria-label={t("languageLabel")}
              value={locale}
              onChange={(event) => setLocale(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
            >
              {LOCALES.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm text-slate-500">{t("appSubtitle")}</p>
      </header>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {selected ? (
        <MatchDetail
          match={selected}
          onBack={() => setSelectedId(null)}
          onEdit={(player, roundDouble) => setEditor({ player, roundDouble })}
          onDeleteScore={async (roundDouble, playerId) => {
            const updated = await deleteScore(selected.id, roundDouble, playerId);
            await refresh(updated);
          }}
          onFinish={async () => refresh(await finishMatch(selected.id))}
          onReopen={async () => refresh(await reopenMatch(selected.id))}
          onDelete={() => void handleDeleteMatch(selected)}
        />
      ) : (
        <>
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setShowCreate((value) => !value)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 font-medium text-white"
            >
              <Plus size={18} />
              {t("newMatch")}
            </button>
          </div>

          {showCreate && (
            <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold text-slate-900">
                {t("setSizeLabel")}
              </h2>
              <div className="mb-4 flex gap-2">
                {SET_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSetSize(size)}
                    className={
                      setSize === size
                        ? "rounded-lg bg-slate-900 px-4 py-2 font-medium text-white"
                        : "rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700"
                    }
                  >
                    {t("csvRoundDouble", { n: size })}
                  </button>
                ))}
              </div>
              <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
                <Users size={16} />
                {t("playersLabel")}
              </h2>
              <div className="space-y-2">
                {names.map((name, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      value={name}
                      onChange={(event) =>
                        setNames((current) =>
                          current.map((n, i) =>
                            i === index ? event.target.value : n,
                          ),
                        )
                      }
                      placeholder={t("playerNamePlaceholder", { n: index + 1 })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                    {names.length > 2 && (
                      <button
                        type="button"
                        aria-label={t("removePlayer", { n: index + 1 })}
                        onClick={() =>
                          setNames((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                        className="rounded-full p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {names.length < 8 && (
                <button
                  type="button"
                  onClick={() => setNames((current) => [...current, ""])}
                  className="mt-3 text-sm font-medium text-slate-700 underline"
                >
                  {t("addPlayer")}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={creating}
                className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50"
              >
                {creating ? t("creating") : t("startMatch")}
              </button>
            </section>
          )}

          {matches.length === 0 ? (
            <p className="text-slate-600">{t("noMatches")}</p>
          ) : (
            <ul className="space-y-3">
              {matches.map((match) => (
                <li
                  key={match.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {t("matchCardTitle", { date: formatDate(match.createdAt) })}
                    </p>
                    <p className="text-sm text-slate-500">
                      {t("matchCardMeta", {
                        size: match.setSize,
                        count: formatNumber(match.players.length),
                        status:
                          match.status === "finished"
                            ? t("statusFinished")
                            : t("statusActive"),
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(match.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white"
                  >
                    <Play size={14} />
                    {t("openMatch")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editor && selected && (
        <ScoreEditor
          match={selected}
          player={editor.player}
          roundDouble={editor.roundDouble}
          existing={selected.scores.find(
            (s) =>
              s.playerId === editor.player.id &&
              s.roundDouble === editor.roundDouble,
          )}
          onClose={() => setEditor(null)}
          onSaved={(match) => void refresh(match)}
        />
      )}
    </main>
  );
}

function MatchDetail({
  match,
  onBack,
  onEdit,
  onDeleteScore,
  onFinish,
  onReopen,
  onDelete,
}: {
  match: Match;
  onBack: () => void;
  onEdit: (player: Player, roundDouble: number) => void;
  onDeleteScore: (roundDouble: number, playerId: number) => Promise<void>;
  onFinish: () => Promise<void>;
  onReopen: () => Promise<void>;
  onDelete: () => void;
}) {
  const { t, formatNumber } = useLocale();
  const table = standings(match);
  const finished = match.status === "finished";

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-700"
      >
        <ArrowLeft size={16} />
        {t("backToMatches")}
      </button>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-bold text-slate-900">
          {t("matchHeading", { size: match.setSize })}
        </h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
          {finished ? t("statusFinished") : t("statusActive")}
        </span>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => downloadCsv(match, t)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white"
        >
          <Download size={16} />
          {t("exportCsv")}
        </button>
        {finished ? (
          <button
            type="button"
            onClick={() => void onReopen()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
          >
            <RotateCcw size={16} />
            {t("reopenMatch")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onFinish()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
          >
            <Trophy size={16} />
            {t("finishMatch")}
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600"
        >
          <Trash2 size={16} />
          {t("deleteMatch")}
        </button>
      </div>

      <section className="mb-6">
        <h3 className="mb-2 font-semibold text-slate-900">{t("standings")}</h3>
        <ol className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {table.map(({ player, total }, index) => (
            <li
              key={player.id}
              className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-b-0"
            >
              <span className="font-medium text-slate-900">
                {formatNumber(index + 1)}. {player.name}
              </span>
              <span className="text-sm text-slate-600">
                {t("pointsValue", { n: formatNumber(total) })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h3 className="mb-2 font-semibold text-slate-900">{t("rounds")}</h3>
        <div className="space-y-4">
          {roundDoubles(match.setSize).map((round) => (
            <div
              key={round}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h4 className="mb-3 font-semibold text-slate-900">
                {round === 0
                  ? t("roundBlank")
                  : t("roundDouble", { n: round })}
              </h4>
              <ul className="space-y-2">
                {match.players.map((player) => {
                  const score = match.scores.find(
                    (s) => s.playerId === player.id && s.roundDouble === round,
                  );
                  return (
                    <li
                      key={player.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-sm text-slate-700">
                        {player.name}
                      </span>
                      {score ? (
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {t("pointsValue", { n: formatNumber(score.points) })}
                          </span>
                          {!finished && (
                            <>
                              <button
                                type="button"
                                aria-label={t("editScore", { name: player.name })}
                                onClick={() => onEdit(player, round)}
                                className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                aria-label={t("deleteScore", { name: player.name })}
                                onClick={() =>
                                  void onDeleteScore(round, player.id)
                                }
                                className="rounded-full p-1 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={finished}
                          onClick={() => onEdit(player, round)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                        >
                          {t("register")}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
