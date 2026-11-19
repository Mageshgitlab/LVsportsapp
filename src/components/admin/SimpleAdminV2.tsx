import React, { useState } from 'react';
import { calculateLeaderboardWithAdjustments, useCarnivalStore } from '../../store/carnivalStore';

export const SimpleAdminV2: React.FC = () => {
  const { data, setAdminAuthenticated, setGameResults, updateGamePoints, updateTeamScoreAdjustment } = useCarnivalStore();
  const standings = calculateLeaderboardWithAdjustments(data);
  const [resultSaving, setResultSaving] = useState<string | null>(null);
  const [pointsSaving, setPointsSaving] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { winner: number; runner: number }>>({});

  const saveResult = async (gameId: string, winner: string, runner: string) => {
    setResultSaving(gameId);
    await setGameResults(gameId, winner || null, runner || null);
    setResultSaving(null);
  };
  const savePoints = async (gameId: string, game: (typeof data.games)[number]) => {
    const draft = drafts[gameId];
    setPointsSaving(gameId);
    await updateGamePoints(gameId, draft?.winner ?? game.winnerPoints ?? 10, draft?.runner ?? game.runnerUpPoints ?? 5);
    setDrafts((current) => { const next = { ...current }; delete next[gameId]; return next; });
    setPointsSaving(null);
  };
  const setDraft = (gameId: string, game: (typeof data.games)[number], key: 'winner' | 'runner', value: number) => {
    setDrafts((current) => ({ ...current, [gameId]: { winner: current[gameId]?.winner ?? game.winnerPoints ?? 10, runner: current[gameId]?.runner ?? game.runnerUpPoints ?? 5, [key]: value } }));
  };

  return <div className="min-h-screen bg-[#070A1E] text-slate-100 font-['Plus Jakarta Sans',sans-serif]">
    <header className="sticky top-0 z-10 flex justify-between border-b border-cyan-400/20 bg-[#0b1026]/95 px-5 py-4"><div><div className="font-black tracking-widest uppercase">{data.settings.eventTitle}</div><div className="text-xs text-cyan-300 font-bold tracking-[0.25em] uppercase">Admin panel</div></div><div className="flex gap-2"><a href="#/tv" className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-black text-slate-950 uppercase">Live TV</a><button onClick={() => setAdminAuthenticated(false)} className="rounded-lg border border-white/15 px-3">Lock</button></div></header>
    <main className="max-w-5xl mx-auto px-5 py-8 space-y-8"><div><h1 className="text-4xl font-black uppercase">Game results</h1><p className="text-slate-400 mt-2">Select or clear results, then explicitly save edited points.</p></div>
      {data.games.map((game) => { const draft = drafts[game.id]; return <section key={game.id} className="rounded-2xl border border-white/10 bg-[#0d1630] p-5 space-y-4"><div className="flex justify-between"><h2 className="text-2xl font-black uppercase">{game.name}</h2><span className="text-xs uppercase text-slate-400">{game.status}</span></div><div className="grid md:grid-cols-2 gap-4"><label className="text-sm font-bold text-amber-200 uppercase">Winner<select className="mt-2 w-full rounded-lg bg-[#070b19] border border-amber-400/30 p-3 text-white" value={game.firstPlaceTeamId || ''} onChange={(e) => saveResult(game.id, e.target.value, game.secondPlaceTeamId || '')}><option value="">Clear winner</option>{data.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label><label className="text-sm font-bold text-cyan-200 uppercase">Runner-up<select className="mt-2 w-full rounded-lg bg-[#070b19] border border-cyan-400/30 p-3 text-white" value={game.secondPlaceTeamId || ''} onChange={(e) => saveResult(game.id, game.firstPlaceTeamId || '', e.target.value)}><option value="">Clear runner-up</option>{data.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label></div><div className="grid md:grid-cols-2 gap-4 border-t border-white/10 pt-4"><label className="text-sm font-bold uppercase">Winner points<input className="mt-2 w-full rounded-lg bg-[#070b19] border border-white/15 p-3 text-white" type="number" min="0" value={draft?.winner ?? game.winnerPoints ?? 10} onChange={(e) => setDraft(game.id, game, 'winner', Number(e.target.value))}/></label><label className="text-sm font-bold uppercase">Runner-up points<input className="mt-2 w-full rounded-lg bg-[#070b19] border border-white/15 p-3 text-white" type="number" min="0" value={draft?.runner ?? game.runnerUpPoints ?? 5} onChange={(e) => setDraft(game.id, game, 'runner', Number(e.target.value))}/></label></div><button className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-black uppercase text-slate-950" onClick={() => savePoints(game.id, game)}>{pointsSaving === game.id ? 'Saving points...' : 'Save points'}</button>{resultSaving === game.id && <span className="ml-3 text-xs text-emerald-300">Result saved</span>}</section>; })}
      <section className="rounded-2xl border border-white/10 bg-[#0d1630] p-5"><h2 className="text-2xl font-black uppercase">Manual score adjustment</h2><p className="text-slate-400 text-sm mt-1 mb-4">This correction is added to the automatic result total.</p>{standings.map((stat) => <label key={stat.team.id} className="grid grid-cols-[1fr_10rem] items-center gap-4 mb-3 text-lg font-bold"><span>{stat.team.name}<small className="block text-xs font-normal text-slate-400">Current total: {stat.points}</small></span><input className="rounded-lg bg-[#070b19] border border-white/15 p-3 text-white" type="number" value={data.manualScoreAdjustments?.[stat.team.id] || 0} onChange={(e) => updateTeamScoreAdjustment(stat.team.id, Number(e.target.value))}/></label>)}</section>
    </main>
  </div>;
};
