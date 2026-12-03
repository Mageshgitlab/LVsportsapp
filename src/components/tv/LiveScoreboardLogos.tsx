import React from 'react';
import { calculateLeaderboardWithAdjustments, useCarnivalStore } from '../../store/carnivalStore';
import { ASSETS } from '../../config/assets';
import { TEAM_STYLES } from '../../theme/theme';
import { CarnivalEmblem } from '../common/CarnivalEmblem';
import { GameIcon } from '../common/GameIcon';
import { TeamCrest } from '../common/TeamCrest';

export const LiveScoreboardLogos: React.FC = () => {
  const { data } = useCarnivalStore();
  const standings = calculateLeaderboardWithAdjustments(data);
  const games = data.games;

  const getTeam = (id?: string | null) => data.teams.find((team) => team.id === id);

  const completedGamesCount = games.filter(
    (g) => g.status === 'completed' || Boolean(g.firstPlaceTeamId || g.secondPlaceTeamId)
  ).length;

  const maxPoints = Math.max(0, ...standings.map((s) => s.points));
  const showLegendCard = games.length % 2 === 1;
  const totalGridCells = games.length + (showLegendCard ? 1 : 0);
  const gridRowCount = Math.max(1, Math.ceil(totalGridCells / 2));

  const openEventsCount = games.filter(
    (g) => !(g.name || '').trim().toLowerCase().startsWith('girls')
  ).length;
  const girlsEventsCount = games.length - openEventsCount;

  return (
    <main
      className="relative w-[1920px] h-[1080px] overflow-hidden bg-[#07101c] text-white flex flex-col px-[44px] py-[28px] select-none"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Stadium Background & Dark Arena Overlay */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <img
          src={ASSETS.heroStadium}
          alt=""
          className="w-full h-full object-cover object-center opacity-20"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(6,12,24,0.92) 0%, rgba(10,20,40,0.88) 50%, rgba(6,11,22,0.95) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at top left, rgba(245,158,11,0.12), transparent 55%), radial-gradient(ellipse at bottom right, rgba(0,240,255,0.10), transparent 55%)',
          }}
        />
      </div>

      {/* Poster Content Container */}
      <div className="relative z-10 flex flex-col w-full h-full min-h-0">
        {/* Top Poster Header */}
        <header className="h-[90px] mb-[18px] pb-[14px] border-b border-white/15 flex items-center justify-between gap-[24px] shrink-0">
          <div className="flex items-center gap-[18px] min-w-0">
            <CarnivalEmblem size="lg" glow={false} className="!w-[72px] !h-[72px]" />
            <div className="min-w-0">
              <h1
                className="text-[46px] leading-none font-black uppercase tracking-tight text-white truncate"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                {data.settings.eventTitle}
              </h1>
              <p className="text-[18px] leading-none font-bold uppercase tracking-[0.16em] text-cyan-300 mt-[8px] truncate">
                {data.settings.eventSubtitle} · {data.settings.eventDate} · {data.settings.venueName}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div
              className="text-[30px] leading-none font-black uppercase tracking-[0.08em] text-amber-300"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              OFFICIAL SCOREBOARD
            </div>
            <div className="text-[18px] leading-none font-bold uppercase tracking-[0.12em] text-slate-300 mt-[9px] tabular-nums">
              {completedGamesCount} OF {games.length} EVENTS RECORDED · {data.teams.length} TEAMS
            </div>
          </div>
        </header>

        {/* Main 2-Column 16:9 Poster Body */}
        <div className="flex-1 min-h-0 grid grid-cols-[640px_1fr] gap-[32px]">
          {/* Left Column: Standings */}
          <section className="flex flex-col min-h-0">
            <div className="h-[40px] mb-[12px] flex items-baseline justify-between shrink-0">
              <h2
                className="text-[32px] leading-none font-black uppercase tracking-[0.06em] text-amber-300"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Team Standings
              </h2>
              <span className="text-[16px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Total Points
              </span>
            </div>

            <div
              className="flex-1 min-h-0 grid gap-[14px]"
              style={{ gridTemplateRows: `repeat(${Math.max(1, standings.length)}, minmax(0, 1fr))` }}
            >
              {standings.map((stat) => {
                const style = TEAM_STYLES[stat.team.id] || {
                  primaryColor: stat.team.color || '#F59E0B',
                  secondaryColor: stat.team.secondaryColor || '#EA580C',
                };
                const manualAdj = data.manualScoreAdjustments?.[stat.team.id] || 0;
                const progressPct =
                  maxPoints > 0 ? Math.max(4, Math.round((stat.points / maxPoints) * 100)) : 0;
                const isFirst = stat.rank === 1;

                return (
                  <div
                    key={stat.team.id}
                    className={`rounded-2xl border px-[22px] py-[16px] flex flex-col justify-between min-h-0 overflow-hidden ${
                      isFirst
                        ? 'border-amber-400/75 bg-[#151c2f]/95'
                        : 'border-white/15 bg-[#0c1528]/92'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-[16px] min-w-0">
                      <div className="flex items-center gap-[16px] min-w-0 flex-1">
                        <span
                          className={`text-[46px] leading-none font-black tabular-nums w-[66px] shrink-0 ${
                            isFirst
                              ? 'text-amber-300'
                              : stat.rank === 2
                              ? 'text-slate-200'
                              : 'text-slate-400'
                          }`}
                          style={{ fontFamily: "'Outfit', sans-serif" }}
                        >
                          #{stat.rank}
                        </span>

                        <TeamCrest
                          team={stat.team}
                          size="md"
                          glow={false}
                          className="!w-[72px] !h-[72px]"
                        />

                        <div className="min-w-0 flex-1">
                          <div
                            className="text-[34px] leading-[1.08] font-black uppercase text-white truncate"
                            style={{ fontFamily: "'Outfit', sans-serif" }}
                          >
                            {stat.team.name}
                          </div>
                          <div className="text-[18px] leading-none font-bold text-slate-300 mt-[8px] tabular-nums whitespace-nowrap">
                            1st: {stat.firstPlaceCount} · 2nd: {stat.secondPlaceCount}
                            {manualAdj !== 0 && (
                              <span className="text-cyan-300 ml-[8px]">
                                · Adj: {manualAdj > 0 ? `+${manualAdj}` : manualAdj}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-[8px]">
                        <div
                          className={`text-[64px] leading-none font-black tabular-nums ${
                            isFirst ? 'text-amber-300' : 'text-white'
                          }`}
                          style={{ fontFamily: "'Outfit', sans-serif" }}
                        >
                          {stat.points}
                        </div>
                        <div className="text-[14px] leading-none font-extrabold uppercase tracking-[0.18em] text-slate-400 mt-[4px]">
                          PTS
                        </div>
                      </div>
                    </div>

                    {/* Proportional Score Bar */}
                    <div className="w-full h-[10px] rounded-full bg-white/10 overflow-hidden mt-[10px] shrink-0">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progressPct}%`,
                          background: `linear-gradient(90deg, ${style.primaryColor}, ${style.secondaryColor})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Game Results */}
          <section className="flex flex-col min-h-0">
            <div className="h-[40px] mb-[12px] flex items-baseline justify-between gap-[16px] shrink-0">
              <h2
                className="text-[32px] leading-none font-black uppercase tracking-[0.06em] text-cyan-300"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Game Results
              </h2>
              <span className="text-[16px] font-bold uppercase tracking-[0.1em] text-slate-300 tabular-nums whitespace-nowrap">
                Open: +10 / +5 PTS · Girls Events: +20 / +10 PTS
              </span>
            </div>

            <div
              className="flex-1 min-h-0 grid grid-cols-2 gap-[12px]"
              style={{ gridTemplateRows: `repeat(${gridRowCount}, minmax(0, 1fr))` }}
            >
              {games.map((game) => {
                const winner = getTeam(game.firstPlaceTeamId);
                const runner = getTeam(game.secondPlaceTeamId);
                const isGirlsEvent = (game.name || '').trim().toLowerCase().startsWith('girls');
                const winPts = game.winnerPoints ?? (isGirlsEvent ? 20 : 10);
                const runPts = game.runnerUpPoints ?? (isGirlsEvent ? 10 : 5);
                const hasResult = Boolean(winner || runner);
                const isCompleted = game.status === 'completed' && hasResult;
                const isLive = game.status === 'live';

                const statusLabel = isCompleted ? 'Completed' : isLive ? 'Live' : 'Upcoming';
                const statusColorClass = isCompleted
                  ? 'text-emerald-300'
                  : isLive
                  ? 'text-amber-300'
                  : 'text-slate-400';

                return (
                  <div
                    key={game.id}
                    className={`rounded-xl border px-[18px] py-[10px] flex flex-col justify-between min-w-0 min-h-0 overflow-hidden ${
                      isCompleted
                        ? 'border-cyan-400/35 bg-[#0e1a30]/95'
                        : isLive
                        ? 'border-amber-400/55 bg-[#1b1a2a]/95'
                        : 'border-white/12 bg-[#0b1324]/90'
                    }`}
                  >
                    {/* Game Title Row */}
                    <div className="flex items-center justify-between gap-[10px] pb-[6px] border-b border-white/10 shrink-0">
                      <div className="flex items-center gap-[10px] min-w-0">
                        <GameIcon
                          icon={game.icon}
                          size={24}
                          className="w-[24px] h-[24px] shrink-0 text-amber-300"
                        />
                        <h3
                          className="text-[23px] leading-none font-black uppercase text-white truncate"
                          style={{ fontFamily: "'Outfit', sans-serif" }}
                        >
                          {game.name}
                        </h3>
                      </div>

                      <span
                        className={`text-[14px] leading-none font-extrabold uppercase tracking-[0.12em] shrink-0 whitespace-nowrap ${statusColorClass}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* Winner / Runner-up or Upcoming Info */}
                    {hasResult ? (
                      <div className="flex-1 flex flex-col justify-center gap-[5px] pt-[4px] min-h-0">
                        <div className="flex items-center justify-between gap-[10px] min-w-0">
                          <div className="flex items-center gap-[8px] min-w-0">
                            <span className="text-[15px] leading-none font-black uppercase tracking-wider text-amber-300 w-[34px] shrink-0">
                              1st
                            </span>
                            {winner ? (
                              <TeamCrest
                                team={winner}
                                size="sm"
                                glow={false}
                                className="!w-[28px] !h-[28px]"
                              />
                            ) : null}
                            <span className="text-[21px] leading-tight font-extrabold text-white truncate">
                              {winner ? winner.name : 'Pending'}
                            </span>
                          </div>
                          <span className="text-[18px] leading-none font-black text-amber-300 tabular-nums shrink-0 whitespace-nowrap">
                            {winner ? `+${winPts} PTS` : '—'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-[10px] min-w-0">
                          <div className="flex items-center gap-[8px] min-w-0">
                            <span className="text-[15px] leading-none font-black uppercase tracking-wider text-cyan-300 w-[34px] shrink-0">
                              2nd
                            </span>
                            {runner ? (
                              <TeamCrest
                                team={runner}
                                size="sm"
                                glow={false}
                                className="!w-[28px] !h-[28px]"
                              />
                            ) : null}
                            <span className="text-[21px] leading-tight font-bold text-slate-200 truncate">
                              {runner ? runner.name : 'Pending'}
                            </span>
                          </div>
                          <span className="text-[18px] leading-none font-black text-cyan-300 tabular-nums shrink-0 whitespace-nowrap">
                            {runner ? `+${runPts} PTS` : '—'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col justify-center gap-[6px] pt-[4px] min-h-0">
                        <div className="flex items-center justify-between gap-[10px] min-w-0">
                          <span className="text-[19px] leading-tight font-bold text-slate-400 truncate">
                            {isLive ? 'Match in Progress' : 'Awaiting Result'}
                          </span>
                          {game.scheduledTime && (
                            <span className="text-[15px] leading-none font-bold text-slate-400 tabular-nums shrink-0 whitespace-nowrap">
                              {game.scheduledTime}
                            </span>
                          )}
                        </div>
                        <div className="text-[17px] leading-none font-bold text-slate-300 tabular-nums">
                          1st: +{winPts} PTS · 2nd: +{runPts} PTS
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {showLegendCard && (
                <div className="rounded-xl border border-amber-400/30 bg-[#10182b]/95 px-[18px] py-[10px] flex flex-col justify-between min-w-0 min-h-0 overflow-hidden">
                  <div className="flex items-center justify-between gap-[10px] pb-[6px] border-b border-white/10 shrink-0">
                    <h3
                      className="text-[22px] leading-none font-black uppercase text-amber-300 truncate"
                      style={{ fontFamily: "'Outfit', sans-serif" }}
                    >
                      Scoring Guide
                    </h3>
                    <span className="text-[14px] leading-none font-extrabold uppercase tracking-[0.12em] text-slate-400 tabular-nums shrink-0">
                      {games.length} Events
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-[6px] pt-[4px]">
                    <div className="flex items-center justify-between gap-[10px]">
                      <span className="text-[19px] leading-tight font-bold text-white">
                        Open Events ({openEventsCount})
                      </span>
                      <span className="text-[18px] leading-none font-black text-amber-300 tabular-nums whitespace-nowrap">
                        1st +10 · 2nd +5 PTS
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-[10px]">
                      <span className="text-[19px] leading-tight font-bold text-cyan-200">
                        Girls Events ({girlsEventsCount})
                      </span>
                      <span className="text-[18px] leading-none font-black text-cyan-300 tabular-nums whitespace-nowrap">
                        1st +20 · 2nd +10 PTS
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
