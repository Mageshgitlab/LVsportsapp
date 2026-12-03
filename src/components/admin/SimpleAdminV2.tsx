import React, { useState } from 'react';
import { calculateLeaderboardWithAdjustments, useCarnivalStore } from '../../store/carnivalStore';
import { GameStatus } from '../../types';
import {
  cleanSupabaseUrl,
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  isSecretServiceRoleKey,
  isSupabaseConfigured,
  setSupabaseConfig,
} from '../../lib/supabase';
import { dataService } from '../../services/dataService';
import { Check, Database, RotateCcw, Save, AlertTriangle } from 'lucide-react';
import { DownloadScoreboardButton } from '../common/DownloadScoreboardButton';

interface GameDraft {
  winner: string;
  runner: string;
  status: GameStatus;
  winnerPoints: number;
  runnerPoints: number;
}

export const SimpleAdminV2: React.FC = () => {
  const {
    data,
    setAdminAuthenticated,
    saveGameResultAndPoints,
    resetGameResult,
    resetAllGameResults,
    updateTeamScoreAdjustment,
  } = useCarnivalStore();

  const standings = calculateLeaderboardWithAdjustments(data);
  const [savingGameId, setSavingGameId] = useState<string | null>(null);
  const [resettingGameId, setResettingGameId] = useState<string | null>(null);
  const [resettingAll, setResettingAll] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [gameFeedback, setGameFeedback] = useState<Record<string, { type: 'success' | 'error'; text: string }>>({});
  const [drafts, setDrafts] = useState<Record<string, GameDraft>>({});
  const [adjustmentFeedback, setAdjustmentFeedback] = useState<string | null>(null);

  // Quick Database Config Drawer
  const [showDbConfig, setShowDbConfig] = useState(false);
  const [sbUrl, setSbUrl] = useState(getSupabaseUrl());
  const [sbKey, setSbKey] = useState(getSupabaseAnonKey());
  const [dbTesting, setDbTesting] = useState(false);
  const [dbMessage, setDbMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const cloudConnected = isSupabaseConfigured();

  const isGirlsGame = (game: (typeof data.games)[number]) =>
    (game.name || '').trim().toLowerCase().startsWith('girls');

  const getDraft = (game: (typeof data.games)[number]): GameDraft => {
    const existing = drafts[game.id];
    if (existing) return existing;
    const isGirls = isGirlsGame(game);
    return {
      winner: game.firstPlaceTeamId || '',
      runner: game.secondPlaceTeamId || '',
      status: game.status || 'upcoming',
      winnerPoints: game.winnerPoints ?? (isGirls ? 20 : 10),
      runnerPoints: game.runnerUpPoints ?? (isGirls ? 10 : 5),
    };
  };

  const updateDraft = (
    game: (typeof data.games)[number],
    patch: Partial<GameDraft>,
    autoDeriveStatus = false
  ) => {
    const current = getDraft(game);
    const next: GameDraft = { ...current, ...patch };
    if (autoDeriveStatus) {
      if (next.winner && next.runner) {
        next.status = 'completed';
      } else if (next.winner || next.runner) {
        next.status = 'live';
      } else {
        next.status = 'upcoming';
      }
    }
    setDrafts((prev) => ({ ...prev, [game.id]: next }));
  };

  const clearDraft = (gameId: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[gameId];
      return next;
    });
  };

  const showFeedback = (gameId: string, type: 'success' | 'error', text: string) => {
    setGameFeedback((prev) => ({ ...prev, [gameId]: { type, text } }));
    window.setTimeout(() => {
      setGameFeedback((prev) => {
        const next = { ...prev };
        delete next[gameId];
        return next;
      });
    }, 3500);
  };

  const handleSaveGame = async (game: (typeof data.games)[number]) => {
    const draft = getDraft(game);
    const isGirls = isGirlsGame(game);
    setSavingGameId(game.id);
    try {
      await saveGameResultAndPoints(game.id, {
        firstPlaceTeamId: draft.winner || null,
        secondPlaceTeamId: draft.runner || null,
        winnerPoints: Number.isFinite(draft.winnerPoints) ? Math.max(0, draft.winnerPoints) : (isGirls ? 20 : 10),
        runnerUpPoints: Number.isFinite(draft.runnerPoints) ? Math.max(0, draft.runnerPoints) : (isGirls ? 10 : 5),
        status: draft.status,
      });
      clearDraft(game.id);
      showFeedback(
        game.id,
        'success',
        isSupabaseConfigured() ? 'Saved to database' : 'Saved locally (Supabase key not configured)'
      );
    } catch (err: any) {
      showFeedback(game.id, 'error', err?.message || 'Failed to save to database');
    } finally {
      setSavingGameId(null);
    }
  };

  const handleResetGame = async (gameId: string) => {
    setResettingGameId(gameId);
    try {
      await resetGameResult(gameId);
      clearDraft(gameId);
      showFeedback(
        gameId,
        'success',
        isSupabaseConfigured() ? 'Game result reset & saved to database' : 'Game result reset & saved locally'
      );
    } catch (err: any) {
      showFeedback(gameId, 'error', err?.message || 'Failed to reset game result');
    } finally {
      setResettingGameId(null);
    }
  };

  const handleResetAllGames = async () => {
    setResettingAll(true);
    try {
      await resetAllGameResults();
      setDrafts({});
      setConfirmResetAll(false);
    } catch (err: any) {
      setDbMessage({ type: 'error', text: err?.message || 'Failed to reset all game results' });
    } finally {
      setResettingAll(false);
    }
  };

  const handleAdjustmentChange = async (teamId: string, value: number) => {
    try {
      await updateTeamScoreAdjustment(teamId, value);
      setAdjustmentFeedback(isSupabaseConfigured() ? 'Saved to database' : 'Saved locally');
      window.setTimeout(() => setAdjustmentFeedback(null), 2500);
    } catch (err: any) {
      setAdjustmentFeedback(err?.message || 'Failed to save adjustment');
    }
  };

  const handleConnectDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setDbMessage(null);
    const cleanedUrl = cleanSupabaseUrl(sbUrl);
    setSbUrl(cleanedUrl);

    if (isSecretServiceRoleKey(sbKey)) {
      setDbMessage({
        type: 'error',
        text: 'You entered the service_role key. Please use the public anon key from Supabase Settings -> API.',
      });
      return;
    }

    setDbTesting(true);
    try {
      setSupabaseConfig(cleanedUrl, sbKey);
      const client = getSupabaseClient();
      if (!client) {
        setDbMessage({ type: 'error', text: 'Enter a valid Supabase anon public key.' });
        return;
      }
      const { error } = await client.from('carnival_state').select('id').limit(1);
      if (error) {
        setDbMessage({ type: 'error', text: `Database connection error: ${error.message}` });
        return;
      }
      await dataService.saveData(data);
      setDbMessage({ type: 'success', text: 'Connected to Supabase database and synced current results.' });
    } catch (err: any) {
      setDbMessage({ type: 'error', text: err?.message || 'Failed to connect to Supabase database.' });
    } finally {
      setDbTesting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070A1E] text-slate-100 font-['Plus Jakarta Sans',sans-serif]">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/20 bg-[#0b1026]/95 px-5 py-4 backdrop-blur">
        <div>
          <div className="font-black tracking-widest uppercase">{data.settings.eventTitle}</div>
          <div className="text-xs text-cyan-300 font-bold tracking-[0.25em] uppercase">Admin panel</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDbConfig((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold uppercase cursor-pointer ${
              cloudConnected
                ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{cloudConnected ? 'DB Connected' : 'Local Mode · Setup DB'}</span>
          </button>

          <DownloadScoreboardButton />

          <a
            href="#/tv"
            className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-black text-slate-950 uppercase whitespace-nowrap shrink-0"
          >
            Live TV
          </a>
          <button
            onClick={() => setAdminAuthenticated(false)}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm font-bold cursor-pointer hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            Lock
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-8 space-y-8">
        {showDbConfig && (
          <form
            onSubmit={handleConnectDatabase}
            className="rounded-2xl border border-cyan-400/30 bg-[#0d1630] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black uppercase text-cyan-300">Supabase Database Sync</h2>
              <button
                type="button"
                onClick={() => setShowDbConfig(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <label className="text-xs font-bold uppercase text-slate-300">
                Supabase Project URL
                <input
                  type="text"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://your-project.supabase.co"
                  className="mt-1.5 w-full rounded-lg bg-[#070b19] border border-white/15 p-2.5 text-sm font-mono text-white"
                />
              </label>
              <label className="text-xs font-bold uppercase text-slate-300">
                Supabase Anon Public Key
                <input
                  type="password"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="mt-1.5 w-full rounded-lg bg-[#070b19] border border-white/15 p-2.5 text-sm font-mono text-white"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={dbTesting}
                className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-black uppercase text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {dbTesting ? 'Connecting...' : 'Connect & Sync to Database'}
              </button>
              {dbMessage && (
                <span
                  className={`text-xs font-bold ${
                    dbMessage.type === 'success' ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {dbMessage.text}
                </span>
              )}
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-black uppercase">Game results</h1>
            <p className="text-slate-400 mt-2">
              Manually set or clear winners, status, and points for each game, or reset results and save directly to the database.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!confirmResetAll ? (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-2 text-xs font-black uppercase text-red-200 hover:bg-red-500/20 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Game Results</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-950/50 px-3 py-1.5">
                <AlertTriangle className="w-4 h-4 text-red-300" />
                <span className="text-xs font-bold text-red-200">Clear all game results?</span>
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={handleResetAllGames}
                  className="rounded bg-red-500 px-2.5 py-1 text-xs font-black uppercase text-white cursor-pointer disabled:opacity-50"
                >
                  {resettingAll ? 'Resetting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {data.games.map((game) => {
          const draft = getDraft(game);
          const isDirty = Boolean(drafts[game.id]);
          const hasResult = Boolean(
            game.firstPlaceTeamId || game.secondPlaceTeamId || game.status !== 'upcoming'
          );
          const feedback = gameFeedback[game.id];

          return (
            <section
              key={game.id}
              className="rounded-2xl border border-white/10 bg-[#0d1630] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black uppercase">{game.name}</h2>
                  <p className="text-xs text-slate-400">
                    {game.scheduledTime} {game.venue ? `· ${game.venue}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isDirty && (
                    <span className="rounded-full bg-amber-400/15 border border-amber-400/35 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-200">
                      Unsaved edits
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      draft.status === 'completed'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : draft.status === 'live'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                        : 'bg-white/10 text-slate-300 border border-white/10'
                    }`}
                  >
                    {draft.status}
                  </span>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <label className="text-sm font-bold text-amber-200 uppercase">
                  Winner
                  <select
                    className="mt-2 w-full rounded-lg bg-[#070b19] border border-amber-400/30 p-3 text-white"
                    value={draft.winner}
                    onChange={(e) => updateDraft(game, { winner: e.target.value }, true)}
                  >
                    <option value="">-- No winner --</option>
                    {data.teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-bold text-cyan-200 uppercase">
                  Runner-up
                  <select
                    className="mt-2 w-full rounded-lg bg-[#070b19] border border-cyan-400/30 p-3 text-white"
                    value={draft.runner}
                    onChange={(e) => updateDraft(game, { runner: e.target.value }, true)}
                  >
                    <option value="">-- No runner-up --</option>
                    {data.teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-bold text-slate-200 uppercase">
                  Match status
                  <select
                    className="mt-2 w-full rounded-lg bg-[#070b19] border border-white/15 p-3 text-white"
                    value={draft.status}
                    onChange={(e) => updateDraft(game, { status: e.target.value as GameStatus })}
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="live">Live</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>
              </div>

              <div className="grid md:grid-cols-2 gap-4 border-t border-white/10 pt-4">
                <label className="text-sm font-bold uppercase">
                  Winner points
                  <input
                    className="mt-2 w-full rounded-lg bg-[#070b19] border border-white/15 p-3 text-white"
                    type="number"
                    min="0"
                    value={draft.winnerPoints}
                    onChange={(e) =>
                      updateDraft(game, { winnerPoints: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </label>
                <label className="text-sm font-bold uppercase">
                  Runner-up points
                  <input
                    className="mt-2 w-full rounded-lg bg-[#070b19] border border-white/15 p-3 text-white"
                    type="number"
                    min="0"
                    value={draft.runnerPoints}
                    onChange={(e) =>
                      updateDraft(game, { runnerPoints: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={savingGameId === game.id}
                    onClick={() => handleSaveGame(game)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 text-sm font-black uppercase text-slate-950 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingGameId === game.id ? 'Saving...' : 'Save Result to Database'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={resettingGameId === game.id || (!hasResult && !isDirty)}
                    onClick={() => handleResetGame(game.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/10 hover:bg-red-500/20 px-4 py-2 text-sm font-black uppercase text-red-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{resettingGameId === game.id ? 'Resetting...' : 'Reset Result'}</span>
                  </button>
                </div>

                {feedback && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      feedback.type === 'success' ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {feedback.type === 'success' && <Check className="w-4 h-4" />}
                    <span>{feedback.text}</span>
                  </span>
                )}
              </div>
            </section>
          );
        })}

        <section className="rounded-2xl border border-white/10 bg-[#0d1630] p-5">
          <div className="flex items-center justify-between gap-3 mb-1">
            <h2 className="text-2xl font-black uppercase">Manual score adjustment</h2>
            {adjustmentFeedback && (
              <span className="text-xs font-bold text-emerald-300">{adjustmentFeedback}</span>
            )}
          </div>
          <p className="text-slate-400 text-sm mb-4">
            This correction is added to the automatic result total.
          </p>
          {standings.map((stat) => (
            <label
              key={stat.team.id}
              className="grid grid-cols-[1fr_10rem] items-center gap-4 mb-3 text-lg font-bold"
            >
              <span>
                {stat.team.name}
                <small className="block text-xs font-normal text-slate-400">
                  Current total: {stat.points}
                </small>
              </span>
              <input
                className="rounded-lg bg-[#070b19] border border-white/15 p-3 text-white"
                type="number"
                value={data.manualScoreAdjustments?.[stat.team.id] || 0}
                onChange={(e) => handleAdjustmentChange(stat.team.id, Number(e.target.value))}
              />
            </label>
          ))}
        </section>
      </main>
    </div>
  );
};
