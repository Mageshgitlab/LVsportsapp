import { create } from 'zustand';
import {
  CarnivalData,
  CarnivalSettings,
  Game,
  GameStatus,
  Member,
  Team,
  TeamId,
  TeamScoreStat,
  Announcement,
  SlideConfig,
  SlideId,
  Sponsor,
  PairMatch,
  FixtureTie,
  GameFixtures,
  PanelIntervals,
  FixtureMode,
  GroupFixtureFormat,
  GameWiseFixture,
  Registration,
  FixtureRecord,
} from '../types';
import { dataService } from '../services/dataService';
import { INITIAL_DATA } from '../data/seed';

const PAIR_GAME_NAMES = new Set(['carrom', 'foosball', 'badminton', 'snooker', 'chess']);

const inferFixtureMode = (gameName: string): FixtureMode => {
  const normalized = (gameName || '').trim().toLowerCase();
  if (normalized === 'football' || normalized === 'volleyball') return 'group';
  if (PAIR_GAME_NAMES.has(normalized)) return 'pair';
  return 'pair';
};
const isGroupGame = (game: Game) => game.type === 'group' || ['cricket', 'football', 'volleyball'].includes((game.name || '').trim().toLowerCase());

export function calculateLeaderboard(teams: Team[], games: Game[]): TeamScoreStat[] {
  const statsMap = new Map<string, { first: number; second: number; played: number; points: number }>();

  teams.forEach((t) => {
    statsMap.set(t.id, { first: 0, second: 0, played: 0, points: 0 });
  });

  games.forEach((game) => {
    const isGirlsEvent = (game.name || '').trim().toLowerCase().startsWith('girls');
    const winnerPoints = game.winnerPoints ?? (isGirlsEvent ? 20 : 10);
    const runnerUpPoints = game.runnerUpPoints ?? (isGirlsEvent ? 10 : 5);
    if (game.firstPlaceTeamId && statsMap.has(game.firstPlaceTeamId)) {
      const stat = statsMap.get(game.firstPlaceTeamId)!;
      stat.first += 1;
      stat.points += winnerPoints;
      stat.played += 1;
    }
    if (game.secondPlaceTeamId && statsMap.has(game.secondPlaceTeamId)) {
      const stat = statsMap.get(game.secondPlaceTeamId)!;
      stat.second += 1;
      stat.points += runnerUpPoints;
      stat.played += 1;
    }
  });

  const sortedStats: TeamScoreStat[] = teams.map((team) => {
    const s = statsMap.get(team.id) || { first: 0, second: 0, played: 0, points: 0 };
    return {
      team,
      points: s.points,
      firstPlaceCount: s.first,
      secondPlaceCount: s.second,
      gamesPlayed: s.played,
      rank: 1, // calculated next
    };
  });

  // Sort by points descending, then gold/first place count descending, then team name
  sortedStats.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.firstPlaceCount !== a.firstPlaceCount) return b.firstPlaceCount - a.firstPlaceCount;
    return a.team.name.localeCompare(b.team.name);
  });

  // Assign ranks
  let currentRank = 1;
  for (let i = 0; i < sortedStats.length; i++) {
    if (i > 0 && sortedStats[i].points < sortedStats[i - 1].points) {
      currentRank = i + 1;
    }
    sortedStats[i].rank = currentRank;
  }

  return sortedStats;
}

export function calculateLeaderboardWithAdjustments(data: CarnivalData): TeamScoreStat[] {
  const leaderboard = calculateLeaderboard(data.teams, data.games);
  return leaderboard
    .map((stat) => ({ ...stat, points: stat.points + (data.manualScoreAdjustments?.[stat.team.id] || 0) }))
    .sort((a, b) => b.points - a.points || b.firstPlaceCount - a.firstPlaceCount || a.team.name.localeCompare(b.team.name))
    .map((stat, index, all) => ({ ...stat, rank: index > 0 && stat.points === all[index - 1].points ? all[index - 1].rank : index + 1 }));
}

export function getEligibleSlides(data: CarnivalData): SlideConfig[] {
  const allSlides = [...data.settings.slides].sort((a, b) => a.order - b.order);

  return allSlides.filter((slide) => {
    if (!slide.enabled) return false;

    // Check data availability per slide type
    switch (slide.id) {
      case 'announcements':
        return data.announcements.some((a) => a.active);
      case 'results':
        // Show results if any game has finished or any results assigned, or show games with results
        return data.games.length > 0;
      case 'teams_overview':
        return false;
      case 'team_a':
        return false;
      case 'team_b':
        return false;
      case 'team_c':
        return false;
      case 'team_d':
        return false;
      case 'fixtures':
        return true;
      default:
        return true;
    }
  });
}

interface CarnivalStoreState {
  data: CarnivalData;
  isLoading: boolean;
  activeSlideIndex: number;
  isPaused: boolean;
  timeRemainingMs: number;
  adminAuthenticated: boolean;

  // Actions
  initialize: () => Promise<void>;
  setAdminAuthenticated: (auth: boolean) => void;
  updateSettings: (settings: Partial<CarnivalSettings>) => Promise<void>;
  updateTeam: (teamId: string, updates: Partial<Team>) => Promise<void>;
  
  // Member actions
  addMember: (member: Omit<Member, 'id'>) => Promise<void>;
  updateMember: (memberId: string, updates: Partial<Member>) => Promise<void>;
  deleteMember: (memberId: string) => Promise<void>;
  moveMember: (memberId: string, targetTeamId: TeamId) => Promise<void>;

  // Game actions
  addGame: (game: Omit<Game, 'id'>) => Promise<void>;
  updateGame: (gameId: string, updates: Partial<Game>) => Promise<void>;
  deleteGame: (gameId: string) => Promise<void>;
  setGameResults: (gameId: string, firstPlaceTeamId: TeamId | null, secondPlaceTeamId: TeamId | null) => Promise<void>;
  saveGameResultAndPoints: (
    gameId: string,
    payload: {
      firstPlaceTeamId: TeamId | null;
      secondPlaceTeamId: TeamId | null;
      winnerPoints: number;
      runnerUpPoints: number;
      status?: GameStatus;
    }
  ) => Promise<void>;
  resetGameResult: (gameId: string) => Promise<void>;
  resetAllGameResults: () => Promise<void>;
  updateTeamScoreAdjustment: (teamId: TeamId, points: number) => Promise<void>;
  updateGamePoints: (gameId: string, winnerPoints: number, runnerUpPoints: number) => Promise<void>;

  // New fixture workspace actions
  saveRegistration: (registration: Registration) => Promise<{ success: boolean; error?: string }>;
  setParticipatingTeams: (gameId: string, teamIds: TeamId[]) => Promise<void>;
  generateFixtures: (gameId: string) => Promise<void>;
  addFixtureRecord: (fixture: Omit<FixtureRecord, 'id'>) => Promise<void>;
  updateFixtureRecord: (id: string, patch: Partial<FixtureRecord>) => Promise<{ success: boolean; error?: string }>;
  deleteFixtureRecord: (id: string) => Promise<void>;
  setFixtureResult: (id: string, result: FixtureRecord['result']) => Promise<{ success: boolean; error?: string }>;
  resetFixturesForGame: (gameId: string) => Promise<void>;

  // Fixtures actions
  updatePairMatch: (roundNumber: number, tieId: string, matchId: string, patch: Partial<PairMatch>) => Promise<void>;
  addGroupMatchup: (roundNumber: number) => Promise<void>;
  addPairMatchup: (roundNumber: number) => Promise<void>;
  deleteFixtureTie: (roundNumber: number, tieId: string) => Promise<void>;
  updateFixtureTie: (roundNumber: number, tieId: string, patch: Partial<Pick<FixtureTie, 'teamAId' | 'teamBId'>>) => Promise<void>;
  assignPairPlayer: (teamId: TeamId, pairNumber: number, playerIndex: 0 | 1, memberId: string) => Promise<void>;
  updatePairName: (gameId: string, teamId: TeamId, pairNumber: number, name: string) => Promise<void>;
  shuffleFixtures: (tieId?: string) => Promise<void>;
  setFixturesGame: (gameId: string, gameName: string, title?: string) => Promise<void>;
  setFixturesMode: (mode: FixtureMode) => Promise<void>;
  setTeamPairCount: (teamId: TeamId, pairCount: number) => Promise<void>;
  updateRoundTitle: (roundNumber: number, title: string) => Promise<void>;
  addFixtureRound: () => Promise<void>;
  deleteFixtureRound: (roundNumber: number) => Promise<void>;
  setGroupFormat: (format: GroupFixtureFormat) => Promise<void>;
  addGameWiseFixture: (fixture: Omit<GameWiseFixture, 'id'>) => Promise<void>;
  updateGameWiseFixture: (fixtureId: string, patch: Partial<GameWiseFixture>) => Promise<void>;
  deleteGameWiseFixture: (fixtureId: string) => Promise<void>;

  // Announcements
  addAnnouncement: (announcement: Omit<Announcement, 'id'>) => Promise<void>;
  updateAnnouncement: (id: string, updates: Partial<Announcement>) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;

  // Sponsors
  addSponsor: (sponsor: Omit<Sponsor, 'id'>) => Promise<void>;
  updateSponsor: (id: string, updates: Partial<Sponsor>) => Promise<void>;
  deleteSponsor: (id: string) => Promise<void>;

  // Slide configuration
  setSlidesOrder: (slides: SlideConfig[]) => Promise<void>;
  toggleSlide: (slideId: SlideId, enabled: boolean) => Promise<void>;
  updateSlideDuration: (slideId: SlideId, durationSec: number) => Promise<void>;
  updatePanelIntervals: (intervals: Partial<PanelIntervals>) => Promise<void>;

  // Backup & reset
  resetToDefault: () => Promise<void>;
  exportData: () => string;
  importData: (json: string) => Promise<{ success: boolean; error?: string }>;

  // TV Slideshow controls
  nextSlide: () => void;
  prevSlide: () => void;
  goToSlide: (index: number) => void;
  togglePause: () => void;
  setPaused: (paused: boolean) => void;
  setTimeRemainingMs: (ms: number) => void;
}

export const useCarnivalStore = create<CarnivalStoreState>((set, get) => ({
  data: INITIAL_DATA,
  isLoading: true,
  activeSlideIndex: 0,
  isPaused: false,
  timeRemainingMs: 5000,
  adminAuthenticated: typeof window !== 'undefined' && localStorage.getItem('lv_sports_admin_authenticated') === 'true',

  initialize: async () => {
    try {
      const data = await dataService.getData();
      set({
        data,
        isLoading: false,
        timeRemainingMs: data.settings.slideDurationMs || 5000,
      });

      // Subscribe to live cloud changes (Supabase Realtime)
      if (dataService.subscribeToChanges) {
        dataService.subscribeToChanges((updatedData) => {
          set({ data: updatedData });
        });
      }
    } catch (e) {
      console.error('Failed to initialize carnival store:', e);
      set({ isLoading: false });
    }
  },

  setAdminAuthenticated: (auth: boolean) => {
    if (typeof window !== 'undefined') {
      if (auth) localStorage.setItem('lv_sports_admin_authenticated', 'true');
      else localStorage.removeItem('lv_sports_admin_authenticated');
    }
    set({ adminAuthenticated: auth });
  },

  updateSettings: async (settingsUpdate) => {
    const current = get().data;
    const updated: CarnivalData = {
      ...current,
      settings: { ...current.settings, ...settingsUpdate },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateTeam: async (teamId, updates) => {
    const current = get().data;
    const updatedTeams = current.teams.map((t) => (t.id === teamId ? { ...t, ...updates } : t));
    const updated: CarnivalData = { ...current, teams: updatedTeams };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addMember: async (memberData) => {
    const current = get().data;
    const newMember: Member = {
      ...memberData,
      id: `m-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    const updated: CarnivalData = {
      ...current,
      members: [...current.members, newMember],
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateMember: async (memberId, updates) => {
    const current = get().data;
    const updatedMembers = current.members.map((m) => (m.id === memberId ? { ...m, ...updates } : m));
    const updated: CarnivalData = { ...current, members: updatedMembers };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteMember: async (memberId) => {
    const current = get().data;
    const updatedMembers = current.members.filter((m) => m.id !== memberId);
    const updated: CarnivalData = { ...current, members: updatedMembers };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  moveMember: async (memberId, targetTeamId) => {
    const current = get().data;
    const updatedMembers = current.members.map((m) => (m.id === memberId ? { ...m, teamId: targetTeamId } : m));
    const updated: CarnivalData = { ...current, members: updatedMembers };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addGame: async (gameData) => {
    const current = get().data;
    const newGame: Game = {
      ...gameData,
      id: `game-${Date.now()}`,
    };
    const updated: CarnivalData = {
      ...current,
      games: [...current.games, newGame],
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateGame: async (gameId, updates) => {
    const current = get().data;
    const updatedGames = current.games.map((g) => (g.id === gameId ? { ...g, ...updates } : g));
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteGame: async (gameId) => {
    const current = get().data;
    const updatedGames = current.games.filter((g) => g.id !== gameId);
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  setGameResults: async (gameId, firstPlaceTeamId, secondPlaceTeamId) => {
    const current = get().data;
    const updatedGames = current.games.map((g) => {
      if (g.id === gameId) {
        let status: GameStatus = 'upcoming';
        if (firstPlaceTeamId && secondPlaceTeamId) {
          status = 'completed';
        } else if (firstPlaceTeamId || secondPlaceTeamId) {
          status = 'live';
        }
        return {
          ...g,
          firstPlaceTeamId,
          secondPlaceTeamId,
          status,
        };
      }
      return g;
    });
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  saveGameResultAndPoints: async (gameId, payload) => {
    const current = get().data;
    const derivedStatus: GameStatus =
      payload.status ||
      (payload.firstPlaceTeamId && payload.secondPlaceTeamId
        ? 'completed'
        : payload.firstPlaceTeamId || payload.secondPlaceTeamId
        ? 'live'
        : 'upcoming');

    const updatedGames = current.games.map((g) => {
      if (g.id !== gameId) return g;
      const isGirlsEvent = (g.name || '').trim().toLowerCase().startsWith('girls');
      return {
        ...g,
        firstPlaceTeamId: payload.firstPlaceTeamId,
        secondPlaceTeamId: payload.secondPlaceTeamId,
        winnerPoints: Number.isFinite(payload.winnerPoints) ? Math.max(0, payload.winnerPoints) : (isGirlsEvent ? 20 : 10),
        runnerUpPoints: Number.isFinite(payload.runnerUpPoints) ? Math.max(0, payload.runnerUpPoints) : (isGirlsEvent ? 10 : 5),
        status: derivedStatus,
      };
    });
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  resetGameResult: async (gameId) => {
    const current = get().data;
    const updatedGames = current.games.map((g) =>
      g.id === gameId
        ? {
            ...g,
            firstPlaceTeamId: null,
            secondPlaceTeamId: null,
            status: 'upcoming' as GameStatus,
          }
        : g
    );
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  resetAllGameResults: async () => {
    const current = get().data;
    const updatedGames = current.games.map((g) => ({
      ...g,
      firstPlaceTeamId: null,
      secondPlaceTeamId: null,
      status: 'upcoming' as GameStatus,
    }));
    const updated: CarnivalData = { ...current, games: updatedGames };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateTeamScoreAdjustment: async (teamId, points) => {
    const current = get().data;
    const updated = { ...current, manualScoreAdjustments: { ...(current.manualScoreAdjustments || {}), [teamId]: Number.isFinite(points) ? points : 0 } };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateGamePoints: async (gameId, winnerPoints, runnerUpPoints) => {
    const current = get().data;
    const updated = {
      ...current,
      games: current.games.map((game) => game.id === gameId ? { ...game, winnerPoints, runnerUpPoints } : game),
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  saveRegistration: async (registration) => {
    const current = get().data;
    const game = current.games.find((g) => g.id === registration.gameId);
    if (!game) return { success: false, error: 'Game not found.' };
    const memberIds = isGroupGame(game)
      ? [...(registration.playerIds || []), ...(registration.substituteIds || [])]
      : (registration.pairs || []).flatMap((p) => p.memberIds);
    if (memberIds.some((id) => !current.members.some((m) => m.id === id && m.teamId === registration.teamId))) {
      return { success: false, error: `${game.name} · ${registration.teamId}: every member must belong to this team.` };
    }
    if (isGroupGame(game)) {
      const players = registration.playerIds || [];
      const subs = registration.substituteIds || [];
      if (new Set([...players, ...subs]).size !== players.length + subs.length) return { success: false, error: 'A member cannot be both a player and a substitute.' };
      const playersCount = game.playersCount ?? game.squadSize;
      const subsCount = game.subsCount ?? game.maxSubs;
      if (playersCount !== undefined && players.length > playersCount) return { success: false, error: `${game.name} · ${registration.teamId}: playing members exceed the limit of ${playersCount}.` };
      if (subsCount !== undefined && subs.length > subsCount) return { success: false, error: `${game.name} · ${registration.teamId}: substitutes exceed the limit of ${subsCount}.` };
    } else {
      const pairs = registration.pairs || [];
      const ids = pairs.flatMap((p) => p.memberIds);
      if (new Set(ids).size !== ids.length) return { success: false, error: 'A member cannot be in two pairs of the same game.' };
      if (pairs.some((p) => p.memberIds.length !== (game.pairSize || game.playersPerSide || 2))) return { success: false, error: `Each pair needs ${game.pairSize || game.playersPerSide || 2} member(s).` };
    }
    const registrations = [...(current.registrations || []).filter((r) => !(r.gameId === registration.gameId && r.teamId === registration.teamId)), registration];
    const updated = { ...current, registrations };
    await dataService.saveData(updated); set({ data: updated }); return { success: true };
  },

  setParticipatingTeams: async (gameId, teamIds) => {
    const current = get().data;
    const updated = { ...current, participatingTeams: { ...(current.participatingTeams || {}), [gameId]: teamIds } };
    await dataService.saveData(updated); set({ data: updated });
  },

  generateFixtures: async (gameId) => {
    const current = get().data; const game = current.games.find((g) => g.id === gameId); if (!game) return;
    const regs = (current.registrations || []).filter((r) => r.gameId === gameId);
    const matches: FixtureRecord[] = [];
    for (let i = 0; i < regs.length; i++) for (let j = i + 1; j < regs.length; j++) {
      if (isGroupGame(game)) matches.push({ id: `fixture-${Date.now()}-${i}-${j}`, gameId, round: 'Round 1', sideA: { teamId: regs[i].teamId }, sideB: { teamId: regs[j].teamId }, date: '', time: '', venue: '', status: 'upcoming' });
      else {
        const a = regs[i].pairs || []; const b = regs[j].pairs || []; const count = Math.max(a.length, b.length);
        for (let k = 0; k < count; k++) if (a[k] && b[k]) matches.push({ id: `fixture-${Date.now()}-${i}-${j}-${k}`, gameId, round: 'Round 1', sideA: { teamId: regs[i].teamId, pairId: a[k].id }, sideB: { teamId: regs[j].teamId, pairId: b[k].id }, date: '', time: '', venue: '', status: 'upcoming' });
      }
    }
    const updated = { ...current, fixtureRecords: [...(current.fixtureRecords || []).filter((f) => f.gameId !== gameId), ...matches] };
    await dataService.saveData(updated); set({ data: updated });
  },

  addFixtureRecord: async (fixture) => { const updated = { ...get().data, fixtureRecords: [...(get().data.fixtureRecords || []), { ...fixture, id: `fixture-${Date.now()}` }] }; await dataService.saveData(updated); set({ data: updated }); },
  updateFixtureRecord: async (id, patch) => { const current = get().data; const next = (current.fixtureRecords || []).map((f) => f.id === id ? { ...f, ...patch } : f); const clash = next.find((f) => f.id === id && f.date && f.time && next.some((o) => o.id !== f.id && o.date === f.date && o.time === f.time && (o.venue === f.venue || o.sideA.teamId === f.sideA.teamId || o.sideA.teamId === f.sideB.teamId || o.sideB.teamId === f.sideA.teamId || o.sideB.teamId === f.sideB.teamId))); if (clash) return { success: false, error: 'Schedule clash: venue or team is already booked at this time.' }; const updated = { ...current, fixtureRecords: next }; await dataService.saveData(updated); set({ data: updated }); return { success: true }; },
  deleteFixtureRecord: async (id) => { const updated = { ...get().data, fixtureRecords: (get().data.fixtureRecords || []).filter((f) => f.id !== id) }; await dataService.saveData(updated); set({ data: updated }); },
  setFixtureResult: async (id, result) => { const current = get().data; const fixture = (current.fixtureRecords || []).find((f) => f.id === id); if (!fixture) return { success: false, error: 'Fixture not found.' }; const updatedRecords = current.fixtureRecords.map((f) => f.id === id ? { ...f, result, status: result?.winnerSide ? 'completed' as const : 'upcoming' as const } : f); const winners = updatedRecords.filter((f) => f.gameId === fixture.gameId && f.result?.winnerSide && f.result.winnerSide !== 'draw').map((f) => f.result!.winnerSide === 'A' ? f.sideA.teamId : f.sideB.teamId).filter((team, index, all) => all.indexOf(team) === index); const updatedGames = current.games.map((g) => g.id === fixture.gameId ? { ...g, firstPlaceTeamId: winners[0] || null, secondPlaceTeamId: winners[1] || null, status: winners.length > 1 ? 'completed' as GameStatus : winners.length ? 'live' as GameStatus : 'upcoming' as GameStatus } : g); const winner = result?.winnerSide === 'A' ? fixture.sideA.teamId : result?.winnerSide === 'B' ? fixture.sideB.teamId : null; const announcement = result?.winnerSide && winner ? { id: `ann-${Date.now()}`, title: 'Fixture result', message: `${current.teams.find((t) => t.id === winner)?.name || 'Team'} won ${current.games.find((g) => g.id === fixture.gameId)?.name || 'the match'}.`, category: 'celebration' as const, active: true, createdAt: new Date().toISOString() } : null; const updated = { ...current, fixtureRecords: updatedRecords, games: updatedGames, announcements: announcement ? [...current.announcements, announcement] : current.announcements }; await dataService.saveData(updated); set({ data: updated }); return { success: true }; },
  resetFixturesForGame: async (gameId) => { const current = get().data; const participatingTeams = { ...(current.participatingTeams || {}) }; delete participatingTeams[gameId]; const updated = { ...current, fixtureRecords: (current.fixtureRecords || []).filter((f) => f.gameId !== gameId), registrations: (current.registrations || []).filter((r) => r.gameId !== gameId), participatingTeams }; await dataService.saveData(updated); set({ data: updated }); },

  updatePairMatch: async (roundNumber, tieId, matchId, patch) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updatedRounds = current.fixtures.rounds.map((round) => {
      if (round.roundNumber !== roundNumber) return round;
      const updatedTies = round.ties.map((tie) => {
        if (tie.id !== tieId) return tie;
        const updatedMatches = tie.matches.map((m) => {
          if (m.id !== matchId) return m;
          return { ...m, ...patch };
        });
        return { ...tie, matches: updatedMatches };
      });
      return { ...round, ties: updatedTies };
    });

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        rounds: updatedRounds,
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addGroupMatchup: async (roundNumber) => {
    const current = get().data;
    const round = current.fixtures?.rounds.find((item) => item.roundNumber === roundNumber);
    if (!current.fixtures || !round || current.teams.length < 2) return;
    const firstTwo = current.teams.slice(0, 2);
    const tieId = `group-${roundNumber}-${Date.now()}`;
    const tie: FixtureTie = {
      id: tieId,
      tieNumber: round.ties.length + 1,
      roundNumber,
      teamAId: firstTwo[0].id,
      teamBId: firstTwo[1].id,
      matches: [{ id: `group-match-${Date.now()}`, pairANumber: 1, pairBNumber: 1, status: 'upcoming', winnerTeamId: null }],
    };
    const updated: CarnivalData = {
      ...current,
      fixtures: { ...current.fixtures, rounds: current.fixtures.rounds.map((item) => item.roundNumber === roundNumber ? { ...item, ties: [...item.ties, tie] } : item) },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addPairMatchup: async (roundNumber) => {
    const current = get().data;
    const round = current.fixtures?.rounds.find((item) => item.roundNumber === roundNumber);
    if (!current.fixtures || !round || current.teams.length < 2) return;
    const [teamA, teamB] = current.teams;
    const timestamp = Date.now();
    const tie: FixtureTie = {
      id: `pair-${roundNumber}-${timestamp}`,
      tieNumber: round.ties.length + 1,
      roundNumber,
      teamAId: teamA.id,
      teamBId: teamB.id,
      matches: Array.from({ length: 4 }, (_, index) => ({
        id: `pair-match-${roundNumber}-${timestamp}-${index + 1}`,
        pairANumber: index + 1,
        pairBNumber: index + 1,
        status: 'upcoming' as GameStatus,
        winnerTeamId: null,
      })),
    };
    const updated: CarnivalData = {
      ...current,
      fixtures: { ...current.fixtures, rounds: current.fixtures.rounds.map((item) => item.roundNumber === roundNumber ? { ...item, ties: [...item.ties, tie] } : item) },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteFixtureTie: async (roundNumber, tieId) => {
    const current = get().data;
    if (!current.fixtures) return;
    const updated: CarnivalData = {
      ...current,
      fixtures: { ...current.fixtures, rounds: current.fixtures.rounds.map((round) => round.roundNumber !== roundNumber ? round : { ...round, ties: round.ties.filter((tie) => tie.id !== tieId) }) },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateFixtureTie: async (roundNumber, tieId, patch) => {
    const current = get().data;
    if (!current.fixtures) return;
    const updated: CarnivalData = {
      ...current,
      fixtures: { ...current.fixtures, rounds: current.fixtures.rounds.map((round) => round.roundNumber !== roundNumber ? round : { ...round, ties: round.ties.map((tie) => tie.id === tieId ? { ...tie, ...patch } : tie) }) },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  assignPairPlayer: async (teamId, pairNumber, playerIndex, memberId) => {
    const current = get().data;
    if (!current.fixtures) return;

    const pairKey = `${teamId}_pair_${pairNumber}`;
    const currentPair = current.fixtures.pairPlayers?.[pairKey] || ['', ''];
    const newPair: [string, string] = [
      playerIndex === 0 ? memberId : currentPair[0],
      playerIndex === 1 ? memberId : currentPair[1],
    ];

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        pairPlayers: {
          ...(current.fixtures.pairPlayers || {}),
          [pairKey]: newPair,
        },
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updatePairName: async (gameId, teamId, pairNumber, name) => {
    const current = get().data;
    if (!current.fixtures) return;
    const pairNameKey = `${gameId}_${teamId}_pair_${pairNumber}`;
    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        pairNames: { ...(current.fixtures.pairNames || {}), [pairNameKey]: name },
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  shuffleFixtures: async (targetTieId?: string) => {
    const current = get().data;
    if (!current.fixtures) return;

    const shuffleArray = <T>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const updatedRounds = current.fixtures.rounds.map((round) => {
      const updatedTies = round.ties.map((tie) => {
        if (targetTieId && tie.id !== targetTieId) return tie;

        const teamPairCounts = current.fixtures.teamPairCounts || {};
        const aCount = Math.max(1, teamPairCounts[tie.teamAId] || 4);
        const bCount = Math.max(1, teamPairCounts[tie.teamBId] || 4);
        const aBase = Array.from({ length: aCount }, (_, idx) => idx + 1);
        const bBase = Array.from({ length: bCount }, (_, idx) => idx + 1);

        const shuffledA = shuffleArray(aBase);
        const shuffledB = shuffleArray(bBase);
        const aPairs = tie.matches.map((_, idx) => shuffledA[idx % shuffledA.length]);
        const bPairs = tie.matches.map((_, idx) => shuffledB[idx % shuffledB.length]);

        const updatedMatches = tie.matches.map((match, idx) => ({
          ...match,
          pairANumber: aPairs[idx],
          pairBNumber: bPairs[idx],
        }));

        return { ...tie, matches: updatedMatches };
      });
      return { ...round, ties: updatedTies };
    });

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        rounds: updatedRounds,
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  setFixturesGame: async (gameId, gameName, title) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        gameId,
        gameName,
        title: title || `${gameName.toUpperCase()} FIXTURES`,
        mode: inferFixtureMode(gameName),
        groupFormat: current.fixtures.groupFormat || 'round_robin',
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  setFixturesMode: async (mode) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        mode,
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  setTeamPairCount: async (teamId, pairCount) => {
    const current = get().data;
    if (!current.fixtures) return;

    const clampedCount = Math.max(1, Math.min(12, Math.floor(pairCount)));
    const updatedPairCounts = {
      ...(current.fixtures.teamPairCounts || {}),
      [teamId]: clampedCount,
    };

    const updatedPairPlayers = { ...(current.fixtures.pairPlayers || {}) };
    Object.keys(updatedPairPlayers).forEach((key) => {
      if (key.startsWith(`${teamId}_pair_`)) {
        const pairNum = Number(key.split('_').pop());
        if (Number.isFinite(pairNum) && pairNum > clampedCount) {
          delete updatedPairPlayers[key];
        }
      }
    });

    const updatedRounds = current.fixtures.rounds.map((round) => ({
      ...round,
      ties: round.ties.map((tie) => {
        if (tie.teamAId !== teamId && tie.teamBId !== teamId) return tie;
        return {
          ...tie,
          matches: tie.matches.map((match) => ({
            ...match,
            pairANumber:
              tie.teamAId === teamId ? Math.min(match.pairANumber, clampedCount) : match.pairANumber,
            pairBNumber:
              tie.teamBId === teamId ? Math.min(match.pairBNumber, clampedCount) : match.pairBNumber,
          })),
        };
      }),
    }));

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        teamPairCounts: updatedPairCounts,
        pairPlayers: updatedPairPlayers,
        rounds: updatedRounds,
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateRoundTitle: async (roundNumber, title) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        rounds: current.fixtures.rounds.map((round) =>
          round.roundNumber === roundNumber
            ? {
                ...round,
                title,
              }
            : round
        ),
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  addFixtureRound: async () => {
    const current = get().data;
    if (!current.fixtures) return;

    const sortedRounds = [...current.fixtures.rounds].sort((a, b) => a.roundNumber - b.roundNumber);
    const nextRoundNumber = sortedRounds.length > 0 ? sortedRounds[sortedRounds.length - 1].roundNumber + 1 : 1;

    const teamIds = current.teams.map((team) => team.id);
    const tiePairs: Array<[string, string]> = [];
    if (current.fixtures.mode !== 'group') {
      for (let idx = 0; idx + 1 < teamIds.length; idx += 2) tiePairs.push([teamIds[idx], teamIds[idx + 1]]);
    }

    const newRound = {
      roundNumber: nextRoundNumber,
      title: `Round ${nextRoundNumber}`,
      ties: tiePairs.map(([teamAId, teamBId], tieIdx) => ({
        id: `tie-r${nextRoundNumber}-${tieIdx + 1}-${Date.now()}`,
        tieNumber: (current.fixtures.rounds.flatMap((r) => r.ties).length || 0) + tieIdx + 1,
        roundNumber: nextRoundNumber,
        teamAId,
        teamBId,
        matches: Array.from({ length: 4 }, (_, matchIdx) => ({
          id: `m-r${nextRoundNumber}-${tieIdx + 1}-${matchIdx + 1}-${Date.now()}`,
          pairANumber: matchIdx + 1,
          pairBNumber: matchIdx + 1,
          status: 'upcoming' as GameStatus,
          winnerTeamId: null,
        })),
      })),
    };

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        rounds: [...current.fixtures.rounds, newRound],
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteFixtureRound: async (roundNumber) => {
    const current = get().data;
    if (!current.fixtures) return;
    if (current.fixtures.rounds.length <= 1) return;

    const filtered = current.fixtures.rounds
      .filter((round) => round.roundNumber !== roundNumber)
      .sort((a, b) => a.roundNumber - b.roundNumber)
      .map((round, idx) => ({
        ...round,
        roundNumber: idx + 1,
        title: round.title || `Round ${idx + 1}`,
        ties: round.ties.map((tie) => ({
          ...tie,
          roundNumber: idx + 1,
        })),
      }));

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        rounds: filtered,
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  setGroupFormat: async (format) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        groupFormat: format,
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addGameWiseFixture: async (fixtureData) => {
    const current = get().data;
    if (!current.fixtures) return;

    const newFixture: GameWiseFixture = {
      ...fixtureData,
      id: `gwf-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        gameWiseFixtures: [...(current.fixtures.gameWiseFixtures || []), newFixture],
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateGameWiseFixture: async (fixtureId, patch) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        gameWiseFixtures: (current.fixtures.gameWiseFixtures || []).map((fixture) =>
          fixture.id === fixtureId ? { ...fixture, ...patch } : fixture
        ),
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteGameWiseFixture: async (fixtureId) => {
    const current = get().data;
    if (!current.fixtures) return;

    const updated: CarnivalData = {
      ...current,
      fixtures: {
        ...current.fixtures,
        gameWiseFixtures: (current.fixtures.gameWiseFixtures || []).filter((fixture) => fixture.id !== fixtureId),
      },
    };

    await dataService.saveData(updated);
    set({ data: updated });
  },

  addAnnouncement: async (announcementData) => {
    const current = get().data;
    const newAnn: Announcement = {
      ...announcementData,
      id: `ann-${Date.now()}`,
    };
    const updated: CarnivalData = {
      ...current,
      announcements: [newAnn, ...current.announcements],
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateAnnouncement: async (id, updates) => {
    const current = get().data;
    const updated = {
      ...current,
      announcements: current.announcements.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteAnnouncement: async (id) => {
    const current = get().data;
    const updated = {
      ...current,
      announcements: current.announcements.filter((a) => a.id !== id),
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  addSponsor: async (sponsorData) => {
    const current = get().data;
    const newSp: Sponsor = {
      ...sponsorData,
      id: `sp-${Date.now()}`,
    };
    const updated: CarnivalData = {
      ...current,
      sponsors: [...(current.sponsors || []), newSp],
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateSponsor: async (id, updates) => {
    const current = get().data;
    const updated: CarnivalData = {
      ...current,
      sponsors: (current.sponsors || []).map((s) => (s.id === id ? { ...s, ...updates } : s)),
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  deleteSponsor: async (id) => {
    const current = get().data;
    const updated: CarnivalData = {
      ...current,
      sponsors: (current.sponsors || []).filter((s) => s.id !== id),
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  setSlidesOrder: async (slides) => {
    const current = get().data;
    const updated: CarnivalData = {
      ...current,
      settings: { ...current.settings, slides },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  toggleSlide: async (slideId, enabled) => {
    const current = get().data;
    const updatedSlides = current.settings.slides.map((s) => (s.id === slideId ? { ...s, enabled } : s));
    const updated: CarnivalData = {
      ...current,
      settings: { ...current.settings, slides: updatedSlides },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updateSlideDuration: async (slideId, durationSec) => {
    const current = get().data;
    const updatedSlides = current.settings.slides.map((s) =>
      s.id === slideId ? { ...s, durationSec: Math.max(2, durationSec) } : s
    );
    const updatedDurations = {
      ...(current.settings.slideDurations || {}),
      [slideId]: Math.max(2, durationSec),
    };
    const updated: CarnivalData = {
      ...current,
      settings: {
        ...current.settings,
        slides: updatedSlides,
        slideDurations: updatedDurations,
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  updatePanelIntervals: async (intervals) => {
    const current = get().data;
    const updated: CarnivalData = {
      ...current,
      settings: {
        ...current.settings,
        panelIntervals: {
          ...(current.settings.panelIntervals || {
            gamesScheduleSec: 8,
            fixturesSec: 10,
            announcementsSec: 8,
          }),
          ...intervals,
        },
      },
    };
    await dataService.saveData(updated);
    set({ data: updated });
  },

  resetToDefault: async () => {
    const reset = await dataService.resetToDefault();
    set({
      data: reset,
      activeSlideIndex: 0,
      timeRemainingMs: reset.settings.slideDurationMs || 5000,
    });
  },

  exportData: () => {
    return dataService.exportJson(get().data);
  },

  importData: async (jsonString: string) => {
    try {
      const imported = dataService.importJson(jsonString);
      set({
        data: imported,
        activeSlideIndex: 0,
        timeRemainingMs: imported.settings.slideDurationMs || 5000,
      });
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to import JSON data' };
    }
  },

  // Slideshow actions
  nextSlide: () => {
    const eligible = getEligibleSlides(get().data);
    if (eligible.length === 0) return;
    const nextIdx = (get().activeSlideIndex + 1) % eligible.length;
    set({
      activeSlideIndex: nextIdx,
      timeRemainingMs: get().data.settings.slideDurationMs || 5000,
    });
  },

  prevSlide: () => {
    const eligible = getEligibleSlides(get().data);
    if (eligible.length === 0) return;
    const prevIdx = (get().activeSlideIndex - 1 + eligible.length) % eligible.length;
    set({
      activeSlideIndex: prevIdx,
      timeRemainingMs: get().data.settings.slideDurationMs || 5000,
    });
  },

  goToSlide: (index: number) => {
    const eligible = getEligibleSlides(get().data);
    if (index >= 0 && index < eligible.length) {
      set({
        activeSlideIndex: index,
        timeRemainingMs: get().data.settings.slideDurationMs || 5000,
      });
    }
  },

  togglePause: () => {
    set((s) => ({ isPaused: !s.isPaused }));
  },

  setPaused: (paused: boolean) => {
    set({ isPaused: paused });
  },

  setTimeRemainingMs: (ms: number) => {
    set({ timeRemainingMs: ms });
  },
}));
