"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Trophy, ChevronDown, CheckCircle2, X, ZoomIn, ZoomOut, RotateCcw, Info, Sparkles, Flame, Award,
  Activity, Clock, Shield, ChevronRight
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getTeamBannerUrls } from '../standings/page';
import RetroBoxscore, { type RetroStatRow } from '@/components/RetroBoxscore';
import SeasonEndCountdown from '@/components/SeasonEndCountdown';
import { W_LEAGUE_GOALIES, W_LEAGUE_SKATERS, O_LEAGUE_GOALIES, O_LEAGUE_SKATERS } from '@/lib/seasons';

function formatDayFractionOrTime(val: any): string {
  if (val === null || val === undefined || val === '') return '0:00';
  const str = String(val).trim();
  if (str.includes(':')) {
    const parts = str.split(':');
    if (parts.length === 3) {
      const m = parseInt(parts[1], 10) + parseInt(parts[0], 10) * 60;
      return `${m}:${parts[2]}`;
    }
    return str;
  }
  const num = parseFloat(str);
  if (isNaN(num)) return '0:00';
  if (num === 0) return '0:00';
  if (num > 100) {
    return formatSecondsToMMSS(num);
  }
  const totalMinutes = num * 24 * 60;
  const mins = Math.floor(totalMinutes);
  const secs = Math.round((totalMinutes - mins) * 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function formatSecondsToMMSS(seconds: number | string): string {
  const s = typeof seconds === 'string' ? parseInt(seconds, 10) : seconds;
  if (isNaN(s) || s <= 0) return '0:00';
  const m = Math.floor(s / 60);
  const remS = s % 60;
  return `${m}:${remS < 10 ? '0' : ''}${remS}`;
}

// ==========================================
// 1. TYPES & DATA HELPERS
// ==========================================

export interface SeriesGameResult {
  game_number: number;
  home_score: number;
  away_score: number;
  home_team_id: number;
  away_team_id: number;
  game_id?: number | string;
  home_stats?: any;
  away_stats?: any;
  game_results?: string;
  game_meta?: any;
}

export type CardDisplayMode = 'banner-coach' | 'banner-only';

export interface PlayoffTeam {
  team_id: number;
  team_name: string;
  abbreviation: string;
  coach_name?: string | null;
  banner_filename?: string;
  banner_url?: string | null;
  fallback_urls?: string[];
}

export interface PlayoffMatch {
  id?: number | string;
  playoff_id?: number | string;
  league_id?: number | string;
  season_id?: number | string;
  round_name?: string;
  match_label: string;
  home_team_id?: number;
  away_team_id?: number;
  next_match_id?: number | string | null;
  winner_id?: number | null;
  home_team_seed?: number | string;
  away_team_seed?: number | string;
  series_length?: number;
  home_team?: PlayoffTeam | null;
  away_team?: PlayoffTeam | null;
  results?: SeriesGameResult[];
  homeSeriesProb?: number;
  awaySeriesProb?: number;
}

const calcSeriesWinProb = (pGame: number, homeWins: number, awayWins: number, winsNeeded = 4): number => {
  const p = Math.max(0.05, Math.min(0.95, pGame));
  const memo = new Map<string, number>();
  const dp = (hw: number, aw: number): number => {
    if (hw >= winsNeeded) return 1;
    if (aw >= winsNeeded) return 0;
    const k = `${hw}:${aw}`;
    if (memo.has(k)) return memo.get(k)!;
    const val = p * dp(hw + 1, aw) + (1 - p) * dp(hw, aw + 1);
    memo.set(k, val);
    return val;
  };
  return Math.round(dp(homeWins, awayWins) * 100);
};

export const getSeriesDetails = (match: PlayoffMatch | null | undefined) => {
  if (!match) {
    return {
      homeWins: 0,
      awayWins: 0,
      winsNeeded: 3,
      isComplete: false,
      winner: null as 'home' | 'away' | null,
      leader: null as 'home' | 'away' | 'tied' | null,
      statusPill: 'BO5',
      seriesLength: 5,
      games: [] as SeriesGameResult[]
    };
  }

  const parentHomeId = match.home_team_id || (match.results && match.results.length > 0 ? match.results[0].home_team_id : null);
  const parentAwayId = match.away_team_id || (match.results && match.results.length > 0 ? match.results[0].away_team_id : null);
  const seriesLength = match.series_length || 5;
  const winsNeeded = Math.ceil(seriesLength / 2);
  const games = match.results || [];

  let homeWins = 0;
  let awayWins = 0;

  games.forEach((game) => {
    const topTeamScore = game.home_team_id === parentHomeId ? game.home_score : game.away_score;
    const bottomTeamScore = game.away_team_id === parentAwayId ? game.away_score : game.home_score;

    if (topTeamScore !== undefined && topTeamScore !== null && bottomTeamScore !== undefined && bottomTeamScore !== null) {
      if (topTeamScore > bottomTeamScore) homeWins++;
      else if (bottomTeamScore > topTeamScore) awayWins++;
    }
  });

  const isComplete = homeWins >= winsNeeded || awayWins >= winsNeeded;
  const winner: 'home' | 'away' | null = homeWins >= winsNeeded ? 'home' : (awayWins >= winsNeeded ? 'away' : null);
  
  let leader: 'home' | 'away' | 'tied' | null = null;
  if (homeWins > awayWins) leader = 'home';
  else if (awayWins > homeWins) leader = 'away';
  else if (homeWins === awayWins && homeWins > 0) leader = 'tied';

  let statusPill = `BO${seriesLength}`;

  if (isComplete) {
    const winnerName = winner === 'home' 
      ? (match.home_team?.abbreviation || 'HOM') 
      : (match.away_team?.abbreviation || 'AWY');
    const winningScore = Math.max(homeWins, awayWins);
    const losingScore = Math.min(homeWins, awayWins);
    statusPill = `${winnerName} ${winningScore}-${losingScore}`;
  } else if (homeWins > 0 || awayWins > 0) {
    if (homeWins === awayWins) {
      statusPill = `TIED ${homeWins}-${awayWins}`;
    } else {
      const leaderName = leader === 'home' 
        ? (match.home_team?.abbreviation || 'HOM') 
        : (match.away_team?.abbreviation || 'AWY');
      const leaderScore = Math.max(homeWins, awayWins);
      const trailerScore = Math.min(homeWins, awayWins);
      statusPill = `${leaderName} ${leaderScore}-${trailerScore}`;
    }
  }

  return {
    homeWins,
    awayWins,
    winsNeeded,
    isComplete,
    winner,
    leader,
    statusPill,
    seriesLength,
    games
  };
};

const getGameOTStatus = (game?: SeriesGameResult): { isOT: boolean; label: string } => {
  if (!game) return { isOT: false, label: '' };
  let isOT = false;
  let label = 'OT';

  if (game.game_meta) {
    try {
      const meta = typeof game.game_meta === 'string' ? JSON.parse(game.game_meta) : game.game_meta;
      if (meta?.is_ot) {
        isOT = true;
        label = meta?.ot_period > 1 ? `${meta.ot_period}OT` : 'OT';
      }
    } catch (e) {
      // ignore
    }
  }

  if (!isOT && game.game_results && typeof game.game_results === 'string') {
    const upper = game.game_results.toUpperCase();
    if (upper.includes('2OT')) {
      isOT = true;
      label = '2OT';
    } else if (upper.includes('3OT')) {
      isOT = true;
      label = '3OT';
    } else if (upper.includes('OT')) {
      isOT = true;
      label = 'OT';
    }
  }

  return { isOT, label };
};

// ==========================================
// 2. MODERN WIKIPEDIA / NHL MATCHUP CARD
// ==========================================

interface ModernMatchupCardProps {
  match?: PlayoffMatch;
  label: string;
  conference?: 'east' | 'west' | 'finals';
  onSelect?: (match: PlayoffMatch, label: string) => void;
  isChampionship?: boolean;
  displayMode?: CardDisplayMode;
}

const ModernMatchupCard = ({
  match = {} as PlayoffMatch,
  label,
  conference = 'east',
  onSelect,
  isChampionship = false,
  displayMode = 'banner-coach'
}: ModernMatchupCardProps) => {
  const series = getSeriesDetails(match);
  const parentHomeId = match?.home_team_id;
  const parentAwayId = match?.away_team_id;

  const homeName = match?.home_team?.team_name || "TBD";
  const awayName = match?.away_team?.team_name || "TBD";

  const homeCoach = match?.home_team?.coach_name || "";
  const awayCoach = match?.away_team?.coach_name || "";

  const homeBanner = match?.home_team?.banner_url;
  const awayBanner = match?.away_team?.banner_url;
  const homeFallbacks = match?.home_team?.fallback_urls || [];
  const awayFallbacks = match?.away_team?.fallback_urls || [];

  const homeSeed = match?.home_team_seed !== null && match?.home_team_seed !== undefined ? match.home_team_seed : "";
  const awaySeed = match?.away_team_seed !== null && match?.away_team_seed !== undefined ? match.away_team_seed : "";

  const games = match?.results || [];
  const maxDisplayGames = Math.max(series.seriesLength || 5, 5);

  const [homeFallbackIdx, setHomeFallbackIdx] = useState<number>(-1);
  const [awayFallbackIdx, setAwayFallbackIdx] = useState<number>(-1);
  const [homeImgFailed, setHomeImgFailed] = useState(false);
  const [awayImgFailed, setAwayImgFailed] = useState(false);

  useEffect(() => {
    setHomeFallbackIdx(-1);
    setHomeImgFailed(false);
  }, [homeBanner]);

  useEffect(() => {
    setAwayFallbackIdx(-1);
    setAwayImgFailed(false);
  }, [awayBanner]);

  const activeHomeBanner = homeFallbackIdx === -1 ? homeBanner : homeFallbacks[homeFallbackIdx];
  const activeAwayBanner = awayFallbackIdx === -1 ? awayBanner : awayFallbacks[awayFallbackIdx];

  const handleHomeImgError = () => {
    if (homeFallbackIdx + 1 < homeFallbacks.length) {
      setHomeFallbackIdx(prev => prev + 1);
    } else {
      setHomeImgFailed(true);
    }
  };

  const handleAwayImgError = () => {
    if (awayFallbackIdx + 1 < awayFallbacks.length) {
      setAwayFallbackIdx(prev => prev + 1);
    } else {
      setAwayImgFailed(true);
    }
  };

  const isHomeSeriesWinner = series.isComplete && series.winner === 'home';
  const isAwaySeriesWinner = series.isComplete && series.winner === 'away';

  const seedBgColor = conference === 'west' 
    ? 'bg-[#1e3a8a] text-white' 
    : conference === 'east' 
      ? 'bg-[#831843] text-white'
      : 'bg-neutral-900 text-amber-300';

  const homeRowBg = isHomeSeriesWinner
    ? (conference === 'west' ? 'bg-blue-50' : conference === 'east' ? 'bg-rose-50' : 'bg-amber-50')
    : 'bg-white';

  const awayRowBg = isAwaySeriesWinner
    ? (conference === 'west' ? 'bg-blue-50' : conference === 'east' ? 'bg-rose-50' : 'bg-amber-50')
    : 'bg-white';

  const showCoach = displayMode === 'banner-coach';
  const cardWidth = showCoach ? 290 : 230;
  const seedColW = 24;
  const gameColW = 16;
  const winColW = 22;
  const teamColWidth = cardWidth - (seedColW + maxDisplayGames * gameColW + winColW);

  return (
    <div 
      onClick={() => onSelect && onSelect(match, label)}
      style={{ width: cardWidth, minWidth: cardWidth, maxWidth: cardWidth, height: 66 }}
      className={`group select-none shrink-0 rounded-md overflow-hidden border transition-all cursor-pointer shadow-xs hover:shadow-md ${
        isChampionship
          ? 'border-amber-400 bg-amber-50/30 ring-1 ring-amber-400/40'
          : 'border-slate-300 bg-white hover:border-slate-500'
      }`}
    >
      <table 
        style={{ width: cardWidth, minWidth: cardWidth, tableLayout: 'fixed' }}
        className="w-full h-full text-left border-collapse table-fixed"
      >
        <thead>
          <tr className="h-[16px] bg-slate-50 border-b border-slate-200 text-[9px] font-sans font-semibold text-slate-400">
            <th style={{ width: seedColW }} className="p-0 text-center font-mono">#</th>
            <th style={{ width: teamColWidth }} className="p-0 px-1 truncate">
              {showCoach ? (
                <div className="flex items-center justify-between">
                  <span>Team</span>
                  <span className="text-[8px] font-mono uppercase tracking-tight text-slate-400">Coach</span>
                </div>
              ) : (
                <span>Team</span>
              )}
            </th>
            {Array.from({ length: maxDisplayGames }).map((_, i) => (
              <th key={`hdr-g-${i}`} style={{ width: gameColW }} className="p-0 text-center border-l border-slate-200 font-mono">
                {i + 1}
              </th>
            ))}
            <th style={{ width: winColW }} className="p-0 text-center border-l border-slate-300 font-mono font-bold text-slate-700">
              W
            </th>
          </tr>
        </thead>
        <tbody>
          {/* Top / Home Team */}
          <tr className={`h-[25px] border-b border-slate-200 ${homeRowBg} transition-colors`}>
            <td className={`p-0 text-center font-mono font-bold text-[10px] ${seedBgColor}`}>
              {homeSeed || '—'}
            </td>

            <td className="p-0 px-1 min-w-0">
              <div className="flex items-center justify-between gap-1 overflow-hidden h-[24px]">
                {activeHomeBanner && !homeImgFailed ? (
                  <>
                    <img
                      src={activeHomeBanner}
                      alt={homeName}
                      title={homeCoach ? `${homeName} (${homeCoach})` : homeName}
                      className={
                        showCoach && homeCoach
                          ? "h-[19px] max-w-[66px] w-auto object-contain shrink-0"
                          : "h-[19px] max-w-[64px] w-auto object-contain shrink-0"
                      }
                      onError={handleHomeImgError}
                    />
                    {showCoach && homeCoach ? (
                      <span
                        title={homeCoach}
                        className={`text-[10px] truncate font-mono leading-none text-right ${
                          isHomeSeriesWinner ? 'font-black text-neutral-950' : 'font-bold text-neutral-700'
                        }`}
                      >
                        {homeCoach}
                      </span>
                    ) : (!series.isComplete && match.homeSeriesProb !== undefined && match.home_team && match.away_team && (
                      <span className="text-[9px] font-mono font-bold text-sky-700 bg-sky-50 px-1 rounded shrink-0">
                        {match.homeSeriesProb}%
                      </span>
                    ))}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-1 w-full overflow-hidden">
                    <span className={`text-[11px] truncate font-sans leading-none ${isHomeSeriesWinner ? 'font-bold text-neutral-950' : 'font-medium text-neutral-800'}`}>
                      {homeName}
                    </span>
                    {showCoach && homeCoach ? (
                      <span className="text-[9px] font-mono font-semibold text-neutral-500 truncate shrink-0 max-w-[54px]">
                        {homeCoach}
                      </span>
                    ) : (!series.isComplete && match.homeSeriesProb !== undefined && match.home_team && match.away_team && (
                      <span className="text-[9px] font-mono font-bold text-sky-700 bg-sky-50 px-1 rounded shrink-0">
                        {match.homeSeriesProb}%
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </td>

            {Array.from({ length: maxDisplayGames }).map((_, idx) => {
              const gameResult = games.find(g => g.game_number === idx + 1);
              if (!gameResult) {
                return (
                  <td key={`h-cell-${idx}`} className="p-0 text-center border-l border-slate-200 font-mono text-[10px] text-neutral-400">
                    &nbsp;
                  </td>
                );
              }

              const topScore = gameResult.home_team_id === parentHomeId ? gameResult.home_score : gameResult.away_score;
              const botScore = gameResult.away_team_id === parentAwayId ? gameResult.away_score : gameResult.home_score;
              const hasScore = topScore !== undefined && topScore !== null;
              const wonGame = hasScore && topScore > (botScore ?? -1);
              const ot = getGameOTStatus(gameResult);

              return (
                <td key={`h-cell-${idx}`} className="p-0 text-center border-l border-slate-200 font-mono text-[11px] leading-tight">
                  <span className={wonGame ? 'font-black text-black' : 'font-normal text-neutral-600'}>
                    {hasScore ? topScore : ''}
                  </span>
                  {ot.isOT && (
                    <div className="text-[6px] font-bold text-red-600 leading-none">
                      {ot.label}
                    </div>
                  )}
                </td>
              );
            })}

            <td className={`p-0 text-center border-l border-slate-300 font-mono font-black text-xs ${
              isHomeSeriesWinner ? 'bg-neutral-950 text-white' : 'text-neutral-900'
            }`}>
              {series.homeWins}
            </td>
          </tr>

          {/* Bottom / Away Team */}
          <tr className={`h-[25px] ${awayRowBg} transition-colors`}>
            <td className={`p-0 text-center font-mono font-bold text-[10px] ${seedBgColor}`}>
              {awaySeed || '—'}
            </td>

            <td className="p-0 px-1 min-w-0">
              <div className="flex items-center justify-between gap-1 overflow-hidden h-[24px]">
                {activeAwayBanner && !awayImgFailed ? (
                  <>
                    <img
                      src={activeAwayBanner}
                      alt={awayName}
                      title={awayCoach ? `${awayName} (${awayCoach})` : awayName}
                      className={
                        showCoach && awayCoach
                          ? "h-[19px] max-w-[66px] w-auto object-contain shrink-0"
                          : "h-[19px] max-w-[64px] w-auto object-contain shrink-0"
                      }
                      onError={handleAwayImgError}
                    />
                    {showCoach && awayCoach && (
                      <span
                        title={awayCoach}
                        className={`text-[10px] truncate font-mono leading-none text-right ${
                          isAwaySeriesWinner ? 'font-black text-neutral-950' : 'font-bold text-neutral-700'
                        }`}
                      >
                        {awayCoach}
                      </span>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-1 w-full overflow-hidden">
                    <span className={`text-[11px] truncate font-sans leading-none ${isAwaySeriesWinner ? 'font-bold text-neutral-950' : 'font-medium text-neutral-800'}`}>
                      {awayName}
                    </span>
                    {showCoach && awayCoach && (
                      <span className="text-[9px] font-mono font-semibold text-neutral-500 truncate shrink-0 max-w-[54px]">
                        {awayCoach}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </td>

            {Array.from({ length: maxDisplayGames }).map((_, idx) => {
              const gameResult = games.find(g => g.game_number === idx + 1);
              if (!gameResult) {
                return (
                  <td key={`a-cell-${idx}`} className="p-0 text-center border-l border-slate-200 font-mono text-[10px] text-neutral-400">
                    &nbsp;
                  </td>
                );
              }

              const topScore = gameResult.home_team_id === parentHomeId ? gameResult.home_score : gameResult.away_score;
              const botScore = gameResult.away_team_id === parentAwayId ? gameResult.away_score : gameResult.home_score;
              const hasScore = botScore !== undefined && botScore !== null;
              const wonGame = hasScore && botScore > (topScore ?? -1);
              const ot = getGameOTStatus(gameResult);

              return (
                <td key={`a-cell-${idx}`} className="p-0 text-center border-l border-slate-200 font-mono text-[11px] leading-tight">
                  <span className={wonGame ? 'font-black text-black' : 'font-normal text-neutral-600'}>
                    {hasScore ? botScore : ''}
                  </span>
                  {ot.isOT && (
                    <div className="text-[6px] font-bold text-red-600 leading-none">
                      {ot.label}
                    </div>
                  )}
                </td>
              );
            })}

            <td className={`p-0 text-center border-l border-slate-300 font-mono font-black text-xs ${
              isAwaySeriesWinner ? 'bg-neutral-950 text-white' : 'text-neutral-900'
            }`}>
              {series.awayWins}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

// ==========================================
// 3. DETAILED BOXSCORE MODAL
// ==========================================

const SeriesModal = ({
  match,
  label,
  regGames = [],
  onClose
}: {
  match: PlayoffMatch | null;
  label: string;
  regGames?: any[];
  onClose: () => void;
}) => {
  if (!match) return null;

  const series = getSeriesDetails(match);
  const home = match.home_team;
  const away = match.away_team;
  const games = match.results || [];

  const homeWonSeries = series.isComplete && series.winner === 'home';
  const awayWonSeries = series.isComplete && series.winner === 'away';

  const [activeView, setActiveView] = useState<number | 'overview'>(() => {
    return games.length > 0 ? games[0].game_number : 'overview';
  });

  const [activeTab, setActiveTab] = useState<'summary' | 'team_stats' | 'skaters' | 'goalies' | 'scoring' | 'penalties'>('summary');
  const [seriesLeaders, setSeriesLeaders] = useState<Array<{ name: string; teamAbbr: string; g: number; a: number; pts: number }>>([]);

  useEffect(() => {
    const gIds = games.map(g => Number(g.game_id)).filter(id => !isNaN(id) && id > 0);
    if (gIds.length === 0) {
      setSeriesLeaders([]);
      return;
    }
    let mounted = true;
    (async () => {
      const { data: rows } = await supabase
        .from('league_playoff_player_stats_master')
        .select('player_id, team_id, pos_played, goals, assists')
        .in('game_id', gIds);
      if (!mounted || !rows || rows.length === 0) return;
      const pIds = Array.from(new Set(rows.map((r: any) => Number(r.player_id)).filter(id => id > 1)));
      const { data: dbp } = pIds.length > 0
        ? await supabase.from('league_player_database').select('player_id, player_name').in('player_id', pIds)
        : { data: [] as any[] };
      const nMap = new Map<number, string>();
      (dbp || []).forEach((p: any) => nMap.set(Number(p.player_id), String(p.player_name || '').trim()));
      const agg = new Map<string, { name: string; teamAbbr: string; g: number; a: number; pts: number }>();
      rows.forEach((r: any) => {
        if (String(r.pos_played || '').toUpperCase() === 'G') return;
        const pid = Number(r.player_id);
        const tid = Number(r.team_id);
        if (!pid || pid <= 1) return;
        const abbr = tid === Number(match.home_team_id) ? (home?.abbreviation || 'HOM') : (away?.abbreviation || 'AWY');
        const key = `${pid}_${tid}`;
        const cur = agg.get(key) || { name: nMap.get(pid) || `Player #${pid}`, teamAbbr: abbr, g: 0, a: 0, pts: 0 };
        const gl = Number(r.goals || 0);
        const as = Number(r.assists || 0);
        cur.g += gl;
        cur.a += as;
        cur.pts += gl + as;
        agg.set(key, cur);
      });
      const top = Array.from(agg.values()).sort((a, b) => b.pts - a.pts || b.g - a.g).slice(0, 4);
      if (mounted) setSeriesLeaders(top);
    })();
    return () => { mounted = false; };
  }, [match.playoff_id, games.length]);

  const [gameBoxscore, setGameBoxscore] = useState<{
    skaters: any[];
    goalies: any[];
    scoring: any[];
    penalties: any[];
    seasonRosters?: any[];
    loading: boolean;
  }>({
    skaters: [],
    goalies: [],
    scoring: [],
    penalties: [],
    seasonRosters: [],
    loading: false
  });

  const selectedGame = useMemo(() => {
    if (activeView === 'overview') return null;
    return games.find(g => g.game_number === activeView) || null;
  }, [activeView, games]);

  useEffect(() => {
    if (!selectedGame || !selectedGame.game_id) {
      setGameBoxscore({ skaters: [], goalies: [], scoring: [], penalties: [], loading: false });
      return;
    }

    let isMounted = true;
    async function loadBoxscore() {
      setGameBoxscore(prev => ({ ...prev, loading: true }));

      try {
        const gId = selectedGame!.game_id;
        const hId = Number(selectedGame!.home_team_id);
        const aId = Number(selectedGame!.away_team_id);

        const [pStatsPlayoff, scoringPlayoff, penaltiesPlayoff, teamRostersRes] = await Promise.all([
          supabase.from('league_playoff_player_stats_master').select('*').eq('game_id', gId),
          supabase.from('league_playoff_scoring').select('*').eq('game_id', gId).order('period', { ascending: true }),
          supabase.from('league_playoff_penalties').select('*').eq('game_id', gId).order('period', { ascending: true }),
          supabase.from('league_rosters').select('player_id, player_name, team_id, pos').in('team_id', [hId, aId])
        ]);

        let rawPlayers = pStatsPlayoff.data || [];
        let scoringData = scoringPlayoff.data || [];
        let penaltyData = penaltiesPlayoff.data || [];

        if (rawPlayers.length === 0) {
          const [pStatsReg, scoringReg, penReg] = await Promise.all([
            supabase.from('league_player_stats_master').select('*').eq('game_id', gId),
            supabase.from('league_scoring').select('*').eq('game_id', gId).order('period', { ascending: true }),
            supabase.from('league_penalties').select('*').eq('game_id', gId).order('period', { ascending: true })
          ]);
          rawPlayers = pStatsReg.data || [];
          scoringData = scoringReg.data || [];
          penaltyData = penReg.data || [];
        }

        const playerIds = Array.from(new Set(
          rawPlayers.map((p: any) => Number(p.player_id)).filter((id: number) => !isNaN(id) && id > 0)
        ));

        let playerDbRows: any[] = [];
        if (playerIds.length > 0) {
          const { data: dbData } = await supabase
            .from('league_player_database')
            .select('player_id, player_name, pos')
            .in('player_id', playerIds);
          playerDbRows = dbData || [];
        }

        const nameMap = new Map<number, string>();
        playerDbRows.forEach((p: any) => {
          if (p.player_id && p.player_name) {
            nameMap.set(Number(p.player_id), String(p.player_name).trim());
          }
        });

        scoringData.forEach((g: any) => {
          if (g.scorer_id && g.scorer && !String(g.scorer).startsWith('Player #')) {
            nameMap.set(Number(g.scorer_id), String(g.scorer).trim());
          }
          if (g.assist1_id && g.assist1 && g.assist1 !== '--' && !String(g.assist1).startsWith('Player #')) {
            nameMap.set(Number(g.assist1_id), String(g.assist1).trim());
          }
          if (g.assist2_id && g.assist2 && g.assist2 !== '--' && !String(g.assist2).startsWith('Player #')) {
            nameMap.set(Number(g.assist2_id), String(g.assist2).trim());
          }
        });

        penaltyData.forEach((p: any) => {
          if (p.player_id && p.player && !String(p.player).startsWith('Player #')) {
            nameMap.set(Number(p.player_id), String(p.player).trim());
          }
        });

        const skatersList: any[] = [];
        const goaliesList: any[] = [];

        rawPlayers.forEach((p: any) => {
          const pId = Number(p.player_id);
          const isGoalie = p.pos_played === 'G';
          let resolvedName = nameMap.get(pId) || p.player_name || `Player #${pId || (isGoalie ? 'G' : 'F')}`;

          if (isGoalie) {
            const shots = Number(p.shots_against || 0);
            const ga = Number(p.goals_against || 0);
            const saves = Number(p.saves || 0);
            const savePct = shots > 0 ? (saves / shots) : 0;
            const isWin = p.is_win === true || p.is_win === 1;
            const isLoss = p.is_loss === true || p.is_loss === 1;
            const isTie = p.is_tie === true || p.is_tie === 1;
            const isOtl = p.is_otl === true || p.is_otl === 1;

            goaliesList.push({
              ...p,
              name: resolvedName,
              ga,
              saves,
              shots,
              savePct,
              so: ga === 0 && saves > 0 ? 1 : 0,
              decision: isWin ? 'W' : isLoss ? 'L' : isOtl ? 'OTL' : isTie ? 'T' : '-',
              toi: formatSecondsToMMSS(p.toi)
            });
          } else {
            const g = Number(p.goals || 0);
            const a = Number(p.assists || 0);
            skatersList.push({
              ...p,
              name: resolvedName,
              pos: p.pos_played || 'F',
              goals: g,
              assists: a,
              points: g + a,
              sog: Number(p.shots || 0),
              checks: Number(p.checks || 0),
              pim: Number(p.pim || 0),
              ppp: Number(p.pp_points || 0),
              shp: Number(p.sh_points || 0),
              toi: formatSecondsToMMSS(p.toi)
            });
          }
        });

        const scoringList = scoringData.map((goal: any, idx: number) => {
          const scorerId = Number(goal.scorer_id);
          const a1Id = goal.assist1_id ? Number(goal.assist1_id) : null;
          const a2Id = goal.assist2_id ? Number(goal.assist2_id) : null;

          return {
            goalNum: idx + 1,
            period: goal.period,
            time: goal.time,
            team: goal.team || (Number(goal.team_id) === hId ? (home?.abbreviation || 'HOM') : (away?.abbreviation || 'AWY')),
            side: Number(goal.team_id) === hId ? 'Home' : 'Away',
            scorer: nameMap.get(scorerId) || goal.scorer || `Player #${scorerId}`,
            assist1: a1Id ? (nameMap.get(a1Id) || goal.assist1 || `Player #${a1Id}`) : (goal.assist1 || '--'),
            assist2: a2Id ? (nameMap.get(a2Id) || goal.assist2 || `Player #${a2Id}`) : (goal.assist2 || '--'),
            type: goal.way || 'EV'
          };
        });

        const penaltiesList = penaltyData.map((pen: any, idx: number) => {
          const pId = Number(pen.player_id);
          return {
            penNum: idx + 1,
            period: pen.period,
            time: pen.time,
            team: pen.team || (Number(pen.team_id) === hId ? (home?.abbreviation || 'HOM') : (away?.abbreviation || 'AWY')),
            side: Number(pen.team_id) === hId ? 'Home' : 'Away',
            player: nameMap.get(pId) || pen.player || `Player #${pId}`,
            type: pen.penalty_type || 'Penalty'
          };
        });

        if (isMounted) {
          setGameBoxscore({
            skaters: skatersList,
            goalies: goaliesList,
            scoring: scoringList,
            penalties: penaltiesList,
            seasonRosters: teamRostersRes.data || [],
            loading: false
          });
        }
      } catch (err) {
        console.error("Failed fetching playoff boxscore:", err);
        if (isMounted) {
          setGameBoxscore({ skaters: [], goalies: [], scoring: [], penalties: [], loading: false });
        }
      }
    }

    loadBoxscore();
    return () => { isMounted = false; };
  }, [selectedGame]);

  const homeStatsObj = useMemo(() => {
    if (!selectedGame?.home_stats) return {};
    const raw = selectedGame.home_stats;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, [selectedGame]);

  const awayStatsObj = useMemo(() => {
    if (!selectedGame?.away_stats) return {};
    const raw = selectedGame.away_stats;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, [selectedGame]);

  const metaObj = useMemo(() => {
    if (!selectedGame?.game_meta) return {};
    const raw = selectedGame.game_meta;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, [selectedGame]);

  const isOT = Boolean(metaObj?.is_ot);

  const periodSummary = useMemo(() => {
    if (!selectedGame) return null;
    const h = homeStatsObj;
    const a = awayStatsObj;

    const awayG1 = Number(a.away_1st_goals || 0);
    const awayG2 = Number(a.away_2nd_goals || 0);
    const awayG3 = Number(a.away_3rd_goals || 0);
    const awayGOT = Number(a.away_ot_goals || 0);
    const awayTotalG = selectedGame.away_score ?? Number(a.away_goals || 0);

    const homeG1 = Number(h.home_1st_goals || 0);
    const homeG2 = Number(h.home_2nd_goals || 0);
    const homeG3 = Number(h.home_3rd_goals || 0);
    const homeGOT = Number(h.home_ot_goals || 0);
    const homeTotalG = selectedGame.home_score ?? Number(h.home_goals || 0);

    const awayS1 = Number(a.away_1st_shots || 0);
    const awayS2 = Number(a.away_2nd_shots || 0);
    const awayS3 = Number(a.away_3rd_shots || 0);
    const awaySOT = Number(a.away_ot_shots || 0);
    const awayTotalShots = Number(a.away_shots || (awayS1 + awayS2 + awayS3 + awaySOT));

    const homeS1 = Number(h.home_1st_shots || 0);
    const homeS2 = Number(h.home_2nd_shots || 0);
    const homeS3 = Number(h.home_3rd_shots || 0);
    const homeSOT = Number(h.home_ot_shots || 0);
    const homeTotalShots = Number(h.home_shots || (homeS1 + homeS2 + homeS3 + homeSOT));

    return {
      away: { g1: awayG1, g2: awayG2, g3: awayG3, got: awayGOT, totalG: awayTotalG, s1: awayS1, s2: awayS2, s3: awayS3, sot: awaySOT, totalS: awayTotalShots },
      home: { g1: homeG1, g2: homeG2, g3: homeG3, got: homeGOT, totalG: homeTotalG, s1: homeS1, s2: homeS2, s3: homeS3, sot: homeSOT, totalS: homeTotalShots }
    };
  }, [selectedGame, homeStatsObj, awayStatsObj]);

  const retroBoxscoreProps = useMemo(() => {
    if (!selectedGame || !periodSummary) return null;
    const a = awayStatsObj as any;
    const h = homeStatsObj as any;
    const gameAwayId = Number(selectedGame.away_team_id);
    const gameHomeId = Number(selectedGame.home_team_id);
    const gameAwayTeam = gameAwayId === Number(match.home_team_id) ? home : away;
    const gameHomeTeam = gameHomeId === Number(match.away_team_id) ? away : home;
    const awayCode = (gameAwayTeam?.abbreviation || 'AWY').toUpperCase();
    const homeCode = (gameHomeTeam?.abbreviation || 'HOM').toUpperCase();

    const awayWon = Number(a.away_faceoff_won || 0);
    const homeWon = Number(h.home_faceoff_won || 0);
    const totalFaceoffs = Number((selectedGame as any).total_faceoffs) || (awayWon + homeWon);
    const awayShots = periodSummary.away.totalS;
    const homeShots = periodSummary.home.totalS;
    const pct = (goals: any, shots: number) => `${Math.round(((Number(goals) || 0) / Math.max(1, shots)) * 100)}%`;

    const statRows: RetroStatRow[] = [
      { label: 'Shots', away: awayShots, home: homeShots },
      { label: '1rst Period', away: periodSummary.away.s1, home: periodSummary.home.s1 },
      { label: '2nd Period', away: periodSummary.away.s2, home: periodSummary.home.s2 },
      { label: '3rd Period', away: periodSummary.away.s3, home: periodSummary.home.s3 },
      { label: 'Overtime', away: periodSummary.away.sot, home: periodSummary.home.sot },
      { label: 'Shooting %', away: pct(selectedGame.away_score, awayShots), home: pct(selectedGame.home_score, homeShots) },
      { label: 'PowerPlay', away: `${a.away_pp_goals || 0}/${a.away_pp_opps || 0}`, home: `${h.home_pp_goals || 0}/${h.home_pp_opps || 0}` },
      { label: 'PowerPlay Shots', away: a.away_pp_shots || 0, home: h.home_pp_shots || 0 },
      { label: 'Shorthanded G', away: a.away_sh_goals || 0, home: h.home_sh_goals || 0 },
      { label: 'Breakaways', away: `${a.away_breakaway_goals || 0}/${a.away_breakaways || 0}`, home: `${h.home_breakaway_goals || 0}/${h.home_breakaways || 0}` },
      { label: 'One-Timers', away: `${a.away_onetimer_goals || 0}/${a.away_onetimers || 0}`, home: `${h.home_onetimer_goals || 0}/${h.home_onetimers || 0}` },
      { label: 'Penalty Shots', away: `${a.away_penalty_shot_goals || 0}/${a.away_penalty_shots || 0}`, home: `${h.home_penalty_shot_goals || 0}/${h.home_penalty_shots || 0}` },
      { label: 'Faceoffs', away: `${awayWon}/${totalFaceoffs}`, home: `${homeWon}/${totalFaceoffs}` },
      { label: 'Body Checks', away: a.away_bodychecks || 0, home: h.home_bodychecks || 0 },
      { label: 'Penalties', away: a.away_pen || 0, home: h.home_pen || 0 },
      { label: 'Attack Zone', away: formatDayFractionOrTime(a.away_atk), home: formatDayFractionOrTime(h.home_atk) },
    ];

    const parseToiNum = (toiStr: string) => {
      if (!toiStr || !toiStr.includes(':')) return 0;
      const [m, s] = toiStr.split(':').map(Number);
      return (m || 0) * 60 + (s || 0);
    };

    const teamRoster = (teamId: number, tCode: string) => {
      const dbGoalies = gameBoxscore.goalies.filter((g: any) => Number(g.team_id) === teamId);
      const dbSkaters = gameBoxscore.skaters.filter((s: any) => Number(s.team_id) === teamId);
      const activeRoster = (gameBoxscore.seasonRosters || []).filter(
        (r: any) => Number(r.team_id) === teamId && r.player_name && r.player_name !== '--'
      );
      const hasActiveRoster = activeRoster.length > 0;
      const isLegacySeason = Number((selectedGame as any)?.league_id ?? match?.league_id ?? 0) <= 40;
      const expectedGoalies = hasActiveRoster
        ? activeRoster.filter((r: any) => String(r.pos || '').toUpperCase() === 'G').map((r: any) => String(r.player_name))
        : isLegacySeason
          ? (W_LEAGUE_GOALIES[tCode] || O_LEAGUE_GOALIES[tCode] || []).filter(n => n && n !== '--')
          : [];
      const expectedSkaters = hasActiveRoster
        ? activeRoster.filter((r: any) => String(r.pos || '').toUpperCase() !== 'G').map((r: any) => String(r.player_name))
        : isLegacySeason
          ? (W_LEAGUE_SKATERS[tCode] || O_LEAGUE_SKATERS[tCode] || []).filter(n => n && n !== '--')
          : [];

      const mergedGoalies = [...dbGoalies];
      expectedGoalies.forEach((gName) => {
        if (!mergedGoalies.some(g => (g.name || '').trim().toLowerCase() === gName.trim().toLowerCase())) {
          mergedGoalies.push({ name: gName, goals: 0, assists: 0, so: 0, ga: 0, saves: 0, shots: 0, savePct: 0, toi: '0:00' });
        }
      });

      const mergedSkaters = [...dbSkaters];
      expectedSkaters.forEach((sName) => {
        if (!mergedSkaters.some(s => (s.name || '').trim().toLowerCase() === sName.trim().toLowerCase())) {
          mergedSkaters.push({ name: sName, goals: 0, assists: 0, points: 0, sog: 0, checks: 0, pim: 0, ppp: 0, shp: 0, toi: '0:00' });
        }
      });

      mergedGoalies.sort((x, y) => parseToiNum(y.toi) - parseToiNum(x.toi));
      mergedSkaters.sort((x, y) => {
        if ((y.points || 0) !== (x.points || 0)) return (y.points || 0) - (x.points || 0);
        if ((y.goals || 0) !== (x.goals || 0)) return (y.goals || 0) - (x.goals || 0);
        if ((y.sog || 0) !== (x.sog || 0)) return (y.sog || 0) - (x.sog || 0);
        if ((y.checks || 0) !== (x.checks || 0)) return (y.checks || 0) - (x.checks || 0);
        if ((y.pim || 0) !== (x.pim || 0)) return (y.pim || 0) - (x.pim || 0);
        return parseToiNum(y.toi) - parseToiNum(x.toi);
      });

      return { goalies: mergedGoalies, skaters: mergedSkaters };
    };

    return {
      away: {
        code: awayCode,
        name: gameAwayTeam?.team_name || awayCode,
        logoUrl: (gameAwayTeam as any)?.logo_url,
        score: selectedGame.away_score ?? periodSummary.away.totalG,
        ...teamRoster(gameAwayId, awayCode),
      },
      home: {
        code: homeCode,
        name: gameHomeTeam?.team_name || homeCode,
        logoUrl: (gameHomeTeam as any)?.logo_url,
        score: selectedGame.home_score ?? periodSummary.home.totalG,
        ...teamRoster(gameHomeId, homeCode),
      },
      periods: {
        away: { p1: periodSummary.away.g1, p2: periodSummary.away.g2, p3: periodSummary.away.g3, ot: periodSummary.away.got, total: periodSummary.away.totalG },
        home: { p1: periodSummary.home.g1, p2: periodSummary.home.g2, p3: periodSummary.home.g3, ot: periodSummary.home.got, total: periodSummary.home.totalG },
      },
      statRows,
      goals: gameBoxscore.scoring,
      penalties: gameBoxscore.penalties,
      isOT: Boolean(isOT),
    };
  }, [selectedGame, periodSummary, homeStatsObj, awayStatsObj, gameBoxscore, match, home, away, isOT]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-[1220px] max-h-[94vh] flex flex-col bg-white border border-neutral-300 rounded-lg shadow-2xl overflow-hidden font-sans">
        
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wider text-white">
                Series Boxscore & Statistics
              </h3>
              <p className="text-xs text-slate-300 font-mono">
                {label} • Best of {series.seriesLength}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className={`flex items-center gap-3 p-2 rounded-md border flex-1 ${
              homeWonSeries ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200'
            }`}>
              {home?.banner_url ? (
                <img src={home.banner_url} alt={home.team_name} className="h-6 w-auto max-w-[80px] object-contain shrink-0" />
              ) : null}
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-900 block truncate">{home?.team_name || 'Home'}</span>
                <span className="text-[10px] text-slate-500 font-mono">Seed #{match.home_team_seed || '—'}</span>
              </div>
              <div className={`text-xl font-black font-mono px-2.5 py-0.5 rounded ${
                homeWonSeries ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-900'
              }`}>
                {series.homeWins}
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0">
              <span className="px-2.5 py-1 rounded bg-slate-900 text-amber-300 font-mono text-xs font-bold">
                {series.statusPill}
              </span>
              <span className="text-[10px] text-slate-500 mt-1 font-mono">
                {series.isComplete ? 'Series Complete' : `${games.length} Played`}
              </span>
            </div>

            <div className={`flex items-center gap-3 p-2 rounded-md border flex-1 justify-end ${
              awayWonSeries ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200'
            }`}>
              <div className={`text-xl font-black font-mono px-2.5 py-0.5 rounded ${
                awayWonSeries ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-900'
              }`}>
                {series.awayWins}
              </div>
              <div className="min-w-0 flex-1 text-right">
                <span className="text-xs font-bold text-slate-900 block truncate">{away?.team_name || 'Away'}</span>
                <span className="text-[10px] text-slate-500 font-mono">Seed #{match.away_team_seed || '—'}</span>
              </div>
              {away?.banner_url ? (
                <img src={away.banner_url} alt={away.team_name} className="h-6 w-auto max-w-[80px] object-contain shrink-0" />
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 p-2 bg-slate-100 border-b border-slate-200 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveView('overview')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition cursor-pointer shrink-0 ${
              activeView === 'overview'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
            }`}
          >
            Series Overview
          </button>

          {games.map((g) => {
            const isSelected = activeView === g.game_number;
            const parentHomeId = match.home_team_id;
            const parentAwayId = match.away_team_id;
            const hScore = g.home_team_id === parentHomeId ? g.home_score : g.away_score;
            const aScore = g.away_team_id === parentAwayId ? g.away_score : g.home_score;

            return (
              <button
                key={`tab-g-${g.game_number}`}
                onClick={() => setActiveView(g.game_number)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isSelected
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                <span>Game {g.game_number}:</span>
                <span className="font-mono font-bold">
                  {home?.abbreviation || 'HOM'} {hScore} - {aScore} {away?.abbreviation || 'AWY'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-white">
          {activeView === 'overview' && (
            <div className="space-y-4">
              {/* Series Momentum & Tale of the Tape */}
              {(() => {
                const hId = Number(match.home_team_id || 0);
                const aId = Number(match.away_team_id || 0);
                let hRegW = 0, aRegW = 0, regT = 0;
                (regGames || []).forEach((rg: any) => {
                  const rh = Number(rg.home_team_id);
                  const ra = Number(rg.away_team_id);
                  if (!((rh === hId && ra === aId) || (rh === aId && ra === hId))) return;
                  const hs = Number(rg.home_score ?? 0);
                  const as = Number(rg.away_score ?? 0);
                  if (hs === as) regT++;
                  else if ((rh === hId && hs > as) || (ra === hId && as > hs)) hRegW++;
                  else aRegW++;
                });

                let hGoals = 0, aGoals = 0, hShots = 0, aShots = 0, hPPg = 0, hPPa = 0, aPPg = 0, aPPa = 0;
                games.forEach((g: any) => {
                  const hsObj = typeof g.home_stats === 'string' ? JSON.parse(g.home_stats || '{}') : (g.home_stats || {});
                  const asObj = typeof g.away_stats === 'string' ? JSON.parse(g.away_stats || '{}') : (g.away_stats || {});
                  const homeIsParentHome = Number(g.home_team_id) === hId;
                  const hg = Number(g.home_score ?? 0);
                  const ag = Number(g.away_score ?? 0);
                  const hs = Number(hsObj.home_shots || 0);
                  const as = Number(asObj.away_shots || 0);
                  const hppg = Number(hsObj.home_pp_goals || 0);
                  const hppa = Number(hsObj.home_pp_opps || 0);
                  const appg = Number(asObj.away_pp_goals || 0);
                  const appa = Number(asObj.away_pp_opps || 0);
                  if (homeIsParentHome) {
                    hGoals += hg; aGoals += ag; hShots += hs; aShots += as;
                    hPPg += hppg; hPPa += hppa; aPPg += appg; aPPa += appa;
                  } else {
                    hGoals += ag; aGoals += hg; hShots += as; aShots += hs;
                    hPPg += appg; hPPa += appa; aPPg += hppg; aPPa += hppa;
                  }
                });

                const hPP = hPPa > 0 ? `${((hPPg / hPPa) * 100).toFixed(0)}%` : '0%';
                const aPP = aPPa > 0 ? `${((aPPg / aPPa) * 100).toFixed(0)}%` : '0%';
                const hPK = aPPa > 0 ? `${(((aPPa - aPPg) / aPPa) * 100).toFixed(0)}%` : '100%';
                const aPK = hPPa > 0 ? `${(((hPPa - hPPg) / hPPa) * 100).toFixed(0)}%` : '100%';

                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center justify-between">
                      <span>Series Tale of the Tape</span>
                      {!series.isComplete && match.homeSeriesProb !== undefined && (
                        <span className="text-sky-700 font-mono">
                          Series Odds: {home?.abbreviation || 'HOM'} {match.homeSeriesProb}% • {away?.abbreviation || 'AWY'} {match.awaySeriesProb ?? (100 - match.homeSeriesProb)}%
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-mono">
                      <div className="bg-white border border-slate-200 rounded p-2">
                        <div className="text-[10px] text-slate-400 uppercase">Reg. Season H2H</div>
                        <div className="font-black text-slate-800 mt-0.5">{hRegW}-{aRegW}-{regT}</div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded p-2">
                        <div className="text-[10px] text-slate-400 uppercase">Series Goals</div>
                        <div className="font-black text-slate-800 mt-0.5">{hGoals} - {aGoals}</div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded p-2">
                        <div className="text-[10px] text-slate-400 uppercase">Series Shots</div>
                        <div className="font-black text-slate-800 mt-0.5">{hShots} - {aShots}</div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded p-2">
                        <div className="text-[10px] text-slate-400 uppercase">PP% / PK%</div>
                        <div className="font-black text-slate-800 mt-0.5 text-[11px]">
                          {home?.abbreviation || 'H'}: {hPP}/{hPK} • {away?.abbreviation || 'A'}: {aPP}/{aPK}
                        </div>
                      </div>
                    </div>
                    {seriesLeaders.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="text-[10px] font-black uppercase text-slate-500">Series Leaders:</span>
                        {seriesLeaders.map((sl, i) => (
                          <span key={`sl-${i}`} className="bg-white border border-slate-200 rounded px-2 py-0.5 font-semibold text-slate-800">
                            {sl.name} <span className="text-slate-400">({sl.teamAbbr})</span>{' '}
                            <span className="font-black text-emerald-700">{sl.pts}P</span>{' '}
                            <span className="text-[10px] text-slate-500">({sl.g}G-{sl.a}A)</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between border-b pb-2">
                <h4 className="text-sm font-bold text-slate-800">
                  Game-by-Game Series Matrix
                </h4>
                <span className="text-xs text-slate-500">
                  Click any game to open detailed stats
                </span>
              </div>

              {games.length === 0 ? (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded text-slate-400 text-sm italic">
                  No games have been recorded for this series yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {games.map((g) => {
                    const parentHomeId = match.home_team_id;
                    const parentAwayId = match.away_team_id;
                    const homeScore = g.home_team_id === parentHomeId ? g.home_score : g.away_score;
                    const awayScore = g.away_team_id === parentAwayId ? g.away_score : g.home_score;
                    const homeWon = homeScore > awayScore;

                    return (
                      <div
                        key={`overview-g-${g.game_number}`}
                        onClick={() => setActiveView(g.game_number)}
                        className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:border-blue-500 hover:bg-blue-50/50 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center font-bold text-xs font-mono">
                            G{g.game_number}
                          </span>
                          <span className="font-semibold text-slate-900 text-sm">Game {g.game_number}</span>
                          {getGameOTStatus(g).isOT && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-mono font-black text-[10px]">
                              {getGameOTStatus(g).label}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${
                              homeWon ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                            }`}>
                              {home?.abbreviation || 'HOM'} {homeScore}
                            </span>
                            <span className="text-slate-400">-</span>
                            <span className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${
                              !homeWon ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                            }`}>
                              {awayScore} {away?.abbreviation || 'AWY'}
                            </span>
                          </div>

                          <span className="text-xs font-bold text-blue-600 flex items-center gap-1">
                            Boxscore <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeView !== 'overview' && selectedGame && (
            <div className="space-y-4">
              {retroBoxscoreProps && !gameBoxscore.loading && (
                <RetroBoxscore {...retroBoxscoreProps} />
              )}
              <div className="bg-slate-900 text-white p-4 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <div className="text-[10px] uppercase font-mono text-slate-400">AWAY</div>
                      <div className="text-lg font-bold">{away?.team_name || 'Away'}</div>
                      <div className="text-xs text-amber-300 font-mono">{periodSummary?.away.totalS || 0} SOG</div>
                    </div>
                    <div className="text-3xl font-black font-mono ml-3 text-amber-400">
                      {selectedGame.away_team_id === match.away_team_id ? selectedGame.away_score : selectedGame.home_score}
                    </div>
                  </div>

                  <div className="text-center px-4">
                    <div className="text-xs uppercase font-mono font-bold text-amber-400">
                      Game {selectedGame.game_number} Final {isOT ? '(OT)' : ''}
                    </div>
                    <div className="text-xs text-slate-400 font-mono mt-1">
                      FO: {homeStatsObj.total_faceoffs || awayStatsObj.total_faceoffs || 0} • 15:00
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-3xl font-black font-mono mr-3 text-amber-400">
                      {selectedGame.home_team_id === match.home_team_id ? selectedGame.home_score : selectedGame.away_score}
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-mono text-slate-400">HOME</div>
                      <div className="text-lg font-bold">{home?.team_name || 'Home'}</div>
                      <div className="text-xs text-amber-300 font-mono">{periodSummary?.home.totalS || 0} SOG</div>
                    </div>
                  </div>
                </div>
              </div>

              {periodSummary && (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 overflow-x-auto">
                  <table className="w-full text-xs font-mono text-center">
                    <thead>
                      <tr className="border-b text-slate-500 uppercase font-sans">
                        <th className="text-left py-1">Team</th>
                        <th>1st</th>
                        <th>2nd</th>
                        <th>3rd</th>
                        {isOT && <th>OT</th>}
                        <th className="font-bold">Total</th>
                        <th className="font-bold">Shots</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="text-left font-bold font-sans py-1">{away?.team_name}</td>
                        <td>{periodSummary.away.g1}</td>
                        <td>{periodSummary.away.g2}</td>
                        <td>{periodSummary.away.g3}</td>
                        {isOT && <td>{periodSummary.away.got}</td>}
                        <td className="font-bold bg-amber-50">{periodSummary.away.totalG}</td>
                        <td className="text-slate-600">{periodSummary.away.totalS}</td>
                      </tr>
                      <tr>
                        <td className="text-left font-bold font-sans py-1">{home?.team_name}</td>
                        <td>{periodSummary.home.g1}</td>
                        <td>{periodSummary.home.g2}</td>
                        <td>{periodSummary.home.g3}</td>
                        {isOT && <td>{periodSummary.home.got}</td>}
                        <td className="font-bold bg-amber-50">{periodSummary.home.totalG}</td>
                        <td className="text-slate-600">{periodSummary.home.totalS}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex border-b border-slate-200 gap-1 overflow-x-auto text-xs font-semibold">
                {[
                  { id: 'summary', label: 'Summary' },
                  { id: 'team_stats', label: 'Team Stats' },
                  { id: 'skaters', label: `Skaters (${gameBoxscore.skaters.length})` },
                  { id: 'goalies', label: `Goalies (${gameBoxscore.goalies.length})` },
                  { id: 'scoring', label: `Goals (${gameBoxscore.scoring.length})` },
                  { id: 'penalties', label: `Penalties (${gameBoxscore.penalties.length})` }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id as any)}
                    className={`px-3 py-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
                      activeTab === t.id
                        ? 'border-blue-600 text-blue-700 font-bold'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {gameBoxscore.loading ? (
                <div className="p-8 text-center text-xs text-slate-500 animate-pulse">
                  Loading game statistics...
                </div>
              ) : (
                <div className="pt-2">
                  {activeTab === 'summary' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 bg-slate-50 rounded border border-slate-200">
                          <span className="font-bold text-slate-700 block mb-1">Powerplay Efficiency:</span>
                          <p>
                            <strong>{away?.abbreviation || 'AWY'}:</strong> {awayStatsObj.away_pp_goals || 0}/{awayStatsObj.away_pp_opps || 0} ({formatDayFractionOrTime(awayStatsObj.away_pp_minutes)} TOI)
                          </p>
                          <p className="mt-1">
                            <strong>{home?.abbreviation || 'HOM'}:</strong> {homeStatsObj.home_pp_goals || 0}/{homeStatsObj.home_pp_opps || 0} ({formatDayFractionOrTime(homeStatsObj.home_pp_minutes)} TOI)
                          </p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded border border-slate-200">
                          <span className="font-bold text-slate-700 block mb-1">Zone Time & Physicality:</span>
                          <p>
                            <strong>Attack Zone:</strong> {formatDayFractionOrTime(awayStatsObj.away_atk)} vs {formatDayFractionOrTime(homeStatsObj.home_atk)}
                          </p>
                          <p className="mt-1">
                            <strong>Body Checks:</strong> {awayStatsObj.away_bodychecks || 0} vs {homeStatsObj.home_bodychecks || 0}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'team_stats' && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b text-slate-500 uppercase font-sans">
                            <th className="text-left py-1.5">{away?.team_name}</th>
                            <th className="text-center py-1.5 text-slate-900">Metric</th>
                            <th className="text-right py-1.5">{home?.team_name}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[
                            { label: 'Total Goals', away: selectedGame.away_score, home: selectedGame.home_score },
                            { label: 'Shots on Goal', away: awayStatsObj.away_shots || periodSummary?.away.totalS || 0, home: homeStatsObj.home_shots || periodSummary?.home.totalS || 0 },
                            { label: 'Power Play Goals / Opps', away: `${awayStatsObj.away_pp_goals || 0} / ${awayStatsObj.away_pp_opps || 0}`, home: `${homeStatsObj.home_pp_goals || 0} / ${homeStatsObj.home_pp_opps || 0}` },
                            { label: 'Body Checks', away: awayStatsObj.away_bodychecks || 0, home: homeStatsObj.home_bodychecks || 0 },
                            { label: 'Penalties / PIM', away: `${awayStatsObj.away_pen || 0} (${awayStatsObj.away_pim || 0} min)`, home: `${homeStatsObj.home_pen || 0} (${homeStatsObj.home_pim || 0} min)` },
                            { label: 'Attack Zone Time', away: formatDayFractionOrTime(awayStatsObj.away_atk), home: formatDayFractionOrTime(homeStatsObj.home_atk) }
                          ].map((m, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-1.5 text-left font-bold">{m.away}</td>
                              <td className="py-1.5 text-center font-sans text-slate-600">{m.label}</td>
                              <td className="py-1.5 text-right font-bold">{m.home}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeTab === 'skaters' && (
                    <div className="space-y-4">
                      <div>
                        <h5 className="font-bold text-xs uppercase text-slate-700 mb-1">{away?.team_name} Skaters</h5>
                        <table className="w-full text-xs font-mono text-center">
                          <thead>
                            <tr className="border-b text-slate-500 font-sans uppercase">
                              <th className="text-left py-1">Player</th>
                              <th>Pos</th>
                              <th>G</th>
                              <th>A</th>
                              <th>PTS</th>
                              <th>SOG</th>
                              <th>CHK</th>
                              <th>TOI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {gameBoxscore.skaters.filter(s => Number(s.team_id) === Number(match.away_team_id)).map((s, i) => (
                              <tr key={i} className="hover:bg-slate-50">
                                <td className="text-left font-sans font-medium py-1">{s.name}</td>
                                <td>{s.pos}</td>
                                <td className="font-bold">{s.goals}</td>
                                <td>{s.assists}</td>
                                <td className="font-bold bg-amber-50">{s.points}</td>
                                <td>{s.sog}</td>
                                <td>{s.checks}</td>
                                <td>{s.toi}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div>
                        <h5 className="font-bold text-xs uppercase text-slate-700 mb-1">{home?.team_name} Skaters</h5>
                        <table className="w-full text-xs font-mono text-center">
                          <thead>
                            <tr className="border-b text-slate-500 font-sans uppercase">
                              <th className="text-left py-1">Player</th>
                              <th>Pos</th>
                              <th>G</th>
                              <th>A</th>
                              <th>PTS</th>
                              <th>SOG</th>
                              <th>CHK</th>
                              <th>TOI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {gameBoxscore.skaters.filter(s => Number(s.team_id) === Number(match.home_team_id)).map((s, i) => (
                              <tr key={i} className="hover:bg-slate-50">
                                <td className="text-left font-sans font-medium py-1">{s.name}</td>
                                <td>{s.pos}</td>
                                <td className="font-bold">{s.goals}</td>
                                <td>{s.assists}</td>
                                <td className="font-bold bg-amber-50">{s.points}</td>
                                <td>{s.sog}</td>
                                <td>{s.checks}</td>
                                <td>{s.toi}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {activeTab === 'goalies' && (
                    <div className="space-y-4">
                      <div>
                        <h5 className="font-bold text-xs uppercase text-slate-700 mb-1">Goalies</h5>
                        <table className="w-full text-xs font-mono text-center">
                          <thead>
                            <tr className="border-b text-slate-500 font-sans uppercase">
                              <th className="text-left py-1">Goalie</th>
                              <th>GA</th>
                              <th>Saves</th>
                              <th>Shots</th>
                              <th>SV%</th>
                              <th>Dec</th>
                              <th>TOI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {gameBoxscore.goalies.map((g, i) => (
                              <tr key={i} className="hover:bg-slate-50">
                                <td className="text-left font-sans font-medium py-1">{g.name}</td>
                                <td>{g.ga}</td>
                                <td className="font-bold">{g.saves}</td>
                                <td>{g.shots}</td>
                                <td className="font-bold text-emerald-700">{(g.savePct * 100).toFixed(1)}%</td>
                                <td className="font-bold">{g.decision}</td>
                                <td>{g.toi}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {activeTab === 'scoring' && (
                    <div>
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b text-slate-500 font-sans uppercase">
                            <th className="text-left py-1.5">Goal</th>
                            <th>Per</th>
                            <th>Time</th>
                            <th>Team</th>
                            <th className="text-left">Scorer</th>
                            <th className="text-left">Assists</th>
                            <th>Type</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {gameBoxscore.scoring.map((s, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-1.5 font-bold">#{s.goalNum}</td>
                              <td className="text-center">{s.period === 4 ? 'OT' : `P${s.period}`}</td>
                              <td className="text-center">{s.time}</td>
                              <td className="text-center font-bold">{s.team}</td>
                              <td className="text-left font-bold">{s.scorer}</td>
                              <td className="text-left text-slate-600">
                                {s.assist1 !== '--' ? s.assist1 : 'Unassisted'}
                                {s.assist2 !== '--' ? `, ${s.assist2}` : ''}
                              </td>
                              <td className="text-center font-bold text-amber-700">{s.type}</td>
                            </tr>
                          ))}
                          {gameBoxscore.scoring.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-slate-400 italic">
                                No scoring events recorded.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeTab === 'penalties' && (
                    <div>
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b text-slate-500 font-sans uppercase">
                            <th className="text-left py-1.5">#</th>
                            <th>Per</th>
                            <th>Time</th>
                            <th>Team</th>
                            <th className="text-left">Player</th>
                            <th className="text-left">Infraction</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {gameBoxscore.penalties.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-1.5 font-bold">#{p.penNum}</td>
                              <td className="text-center">{p.period === 4 ? 'OT' : `P${p.period}`}</td>
                              <td className="text-center">{p.time}</td>
                              <td className="text-center font-bold">{p.team}</td>
                              <td className="text-left font-bold">{p.player}</td>
                              <td className="text-left text-slate-700">{p.type}</td>
                            </tr>
                          ))}
                          {gameBoxscore.penalties.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-6 text-center text-slate-400 italic">
                                No penalties recorded.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-between items-center shrink-0">
          <span className="text-xs text-slate-500 font-mono">NHL95 Playoff Series Viewer</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 text-white rounded text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

// ==========================================
// 4. MAIN PLAYOFF BRACKET PAGE COMPONENT
// ==========================================

export default function PlayoffBracket() {
  const [matches, setMatches] = useState<PlayoffMatch[]>([]);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<number | string>('');
  const [selectedSeries, setSelectedSeries] = useState<{ match: PlayoffMatch; label: string } | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [displayMode, setDisplayMode] = useState<CardDisplayMode>('banner-only');
  const [trophyImgFailed, setTrophyImgFailed] = useState<boolean>(false);
  const [isProjectedBracket, setIsProjectedBracket] = useState<boolean>(false);
  const [seasonRegGames, setSeasonRegGames] = useState<any[]>([]);
  const [mvpCandidates, setMvpCandidates] = useState<any[]>([]);
  const [mvpIsProjected, setMvpIsProjected] = useState<boolean>(false);
  const [clinchingScorer, setClinchingScorer] = useState<string | null>(null);

  useEffect(() => {
    const fetchSeasons = async () => {
      const [playoffsRes, leaguesRes, gamestatsRes] = await Promise.all([
        supabase
          .from('league_playoffs')
          .select(`
            league_id,
            leagues:league_id (
              league_name
            )
          `),
        supabase
          .from('leagues')
          .select('league_id, league_name, status')
          .order('league_id', { ascending: false }),
        supabase
          .from('league_gamestats')
          .select('league_id')
      ]);

      const activeGameLeagueIds = new Set<number>();
      const uniqueMap = new Map<number, { league_id: number; league_name: string; hasOfficialPlayoffs: boolean }>();

      (gamestatsRes.data || []).forEach((g: any) => {
        if (g.league_id) activeGameLeagueIds.add(Number(g.league_id));
      });

      (leaguesRes.data || []).forEach((l: any) => {
        const idNum = Number(l.league_id ?? l.id);
        if (!idNum) return;
        const name = l.league_name || l.name || `W${String(idNum).padStart(2, '0')}`;
        const status = String(l.status || '').toLowerCase();
        if (activeGameLeagueIds.has(idNum) || status === 'active' || (idNum >= 38 && idNum <= 40)) {
          uniqueMap.set(idNum, {
            league_id: idNum,
            league_name: String(name).trim(),
            hasOfficialPlayoffs: false
          });
        }
      });

      (playoffsRes.data || []).forEach((row: any) => {
        if (row.league_id) {
          const idNum = Number(row.league_id);
          const rawLeagues = row.leagues;
          const targetName = Array.isArray(rawLeagues)
            ? rawLeagues[0]?.league_name
            : rawLeagues?.league_name;
          const existing = uniqueMap.get(idNum);
          const labelName = targetName || existing?.league_name || `W0${idNum}`;
          uniqueMap.set(idNum, {
            league_id: idNum,
            league_name: String(labelName).trim(),
            hasOfficialPlayoffs: true
          });
        }
      });

      const getLeagueOrder = (name: string) => {
        const prefix = String(name || '').trim().toUpperCase()[0] || 'W';
        const prio: Record<string, number> = { W: 0, Q: 1, O: 2, V: 3, G: 4 };
        return prio[prefix] ?? 99;
      };
      const list = Array.from(uniqueMap.values()).sort((a, b) => {
        const pa = getLeagueOrder(a.league_name);
        const pb = getLeagueOrder(b.league_name);
        if (pa !== pb) return pa - pb;
        return Number(b.league_id) - Number(a.league_id);
      });
      setSeasons(list);
      if (list.length > 0) {
        const latestW = list.find(s => String(s.league_name || '').trim().toUpperCase().startsWith('W'));
        const defaultSeason = latestW || list.find(s => s.hasOfficialPlayoffs) || list[0];
        setSelectedLeagueId(defaultSeason.league_id);
      }
    };

    fetchSeasons();
  }, []);

  useEffect(() => {
    if (selectedLeagueId) {
      setTrophyImgFailed(false);
      fetchPlayoffs(selectedLeagueId);
    }
  }, [selectedLeagueId]);

  const fetchPlayoffs = async (leagueId: number | string) => {
    try {
      const numericLeagueId = Number(leagueId);
      const [playoffsRes, gamestatsRes, teamsRes, coachesRes, regGamesRes, standingsRes, leagueMetaRes] = await Promise.all([
        supabase
          .from('league_playoffs')
          .select(`
            *, 
            home_team:league_teams!league_playoffs_home_team_id_fkey(*),
            away_team:league_teams!league_playoffs_away_team_id_fkey(*)
          `)
          .eq('league_id', leagueId)
          .order('playoff_id', { ascending: true }),
        supabase
          .from('league_playoff_gamestats')
          .select('*')
          .eq('league_id', leagueId)
          .order('game_id', { ascending: true }),
        supabase
          .from('league_teams')
          .select('*')
          .eq('league_id', leagueId),
        supabase
          .from('league_coaches')
          .select('coach_id, coach_name'),
        supabase
          .from('league_gamestats')
          .select('game_id, home_team_id, away_team_id, home_score, away_score, game_meta, home_coach, away_coach')
          .eq('league_id', leagueId),
        supabase
          .from('league_standings')
          .select('*')
          .eq('season_id', leagueId),
        supabase
          .from('leagues')
          .select('*')
          .eq('league_id', leagueId)
      ]);

      if (playoffsRes.error) {
        console.error("Playoffs query error:", playoffsRes.error.message);
        return;
      }

      const rawPlayoffs = playoffsRes.data || [];
      const rawGames = gamestatsRes.data || [];
      const allTeams = teamsRes.data || [];
      const allCoaches = coachesRes.data || [];
      const regGames = regGamesRes.data || [];
      const regStandings = standingsRes.data || [];
      const leagueMeta = (leagueMetaRes.data && leagueMetaRes.data[0]) || null;
      setSeasonRegGames(regGames);

      const coachesMap = new Map<number, string>();
      allCoaches.forEach((c: any) => {
        if (c.coach_id !== undefined && c.coach_name) {
          coachesMap.set(Number(c.coach_id), String(c.coach_name).trim());
        }
      });

      const teamsMap = new Map<number, any>();
      allTeams.forEach((t: any) => {
        const tId = Number(t.team_id);
        const existing = teamsMap.get(tId);
        // Prefer the row matching the active leagueId when multiple rows share team_id
        if (!existing || Number(t.league_id) === numericLeagueId) {
          teamsMap.set(tId, t);
        }
      });

      const gameCoachByTeam = new Map<number, string>();
      regGames.forEach((g: any) => {
        if (g.home_team_id && g.home_coach) {
          gameCoachByTeam.set(Number(g.home_team_id), String(g.home_coach).trim());
        }
        if (g.away_team_id && g.away_coach) {
          gameCoachByTeam.set(Number(g.away_team_id), String(g.away_coach).trim());
        }
      });
      rawGames.forEach((g: any) => {
        if (g.home_team_id && g.home_coach) {
          gameCoachByTeam.set(Number(g.home_team_id), String(g.home_coach).trim());
        }
        if (g.away_team_id && g.away_coach) {
          gameCoachByTeam.set(Number(g.away_team_id), String(g.away_coach).trim());
        }
      });

      const resolveTeamCoach = (teamObj: any, teamId?: number | null): string | null => {
        if (!teamObj && !teamId) return null;
        const seasonSpecificTeam = teamId ? teamsMap.get(Number(teamId)) : null;
        const cId = Number(seasonSpecificTeam?.coach_id ?? teamObj?.coach_id);
        if (cId && coachesMap.has(cId)) {
          return coachesMap.get(cId)!;
        }
        const directName = seasonSpecificTeam?.coach_name || teamObj?.coach_name || teamObj?.coach;
        if (directName && String(directName).trim()) {
          return String(directName).trim();
        }
        if (teamId && gameCoachByTeam.has(Number(teamId))) {
          return gameCoachByTeam.get(Number(teamId))!;
        }
        return null;
      };

      const buildPlayoffTeam = (teamId: number | null | undefined, fallbackObj?: any): PlayoffTeam | null => {
        if (!teamId && !fallbackObj) return null;
        const tId = Number(teamId || fallbackObj?.team_id);
        const resolved = (tId ? teamsMap.get(tId) : null) || fallbackObj;
        if (!resolved) return null;

        const bannerInfo = getTeamBannerUrls({
          team_id: resolved.team_id ?? tId,
          team_name: resolved.team_name,
          abbreviation: resolved.abbreviation,
          banner_filename: resolved.banner_filename,
          league_id: leagueId
        }, leagueId);

        return {
          ...resolved,
          team_id: Number(resolved.team_id ?? tId),
          team_name: resolved.team_name || `Team #${tId}`,
          abbreviation: resolved.abbreviation || `TM${tId}`,
          coach_name: resolveTeamCoach(resolved, tId),
          banner_url: bannerInfo?.primaryUrl || null,
          fallback_urls: bannerInfo?.fallbackUrls || []
        };
      };

      // Compute Live Regular-Season Standings & Conference Seeds for this season
      const seasonTeams = allTeams.filter((t: any) => Number(t.league_id) === numericLeagueId);
      const activeTeamIds = new Set<number>();
      seasonTeams.forEach((t: any) => {
        const id = Number(t.team_id);
        if (id && id !== 999 && id !== 68) activeTeamIds.add(id);
      });
      regGames.forEach((g: any) => {
        const h = Number(g.home_team_id);
        const a = Number(g.away_team_id);
        if (h && h !== 999 && h !== 68) activeTeamIds.add(h);
        if (a && a !== 999 && a !== 68) activeTeamIds.add(a);
      });
      regStandings.forEach((s: any) => {
        const id = Number(s.team_id);
        if (id && id !== 999 && id !== 68) activeTeamIds.add(id);
      });

      interface RankedTeam {
        team_id: number;
        conference: 'east' | 'west';
        gp: number;
        w: number;
        l: number;
        t: number;
        otl: number;
        pts: number;
        gf: number;
        ga: number;
        gd: number;
        seed?: number;
        h2h?: Record<number, { wins: number; pts: number; gf: number; ga: number }>;
      }

      const teamRecords = new Map<number, RankedTeam>();
      activeTeamIds.forEach((tId) => {
        const meta = teamsMap.get(tId);
        const confRaw = String(meta?.conference || '').toLowerCase();
        const divRaw = String(meta?.division || '').toLowerCase();
        const isWest = confRaw.includes('west') || confRaw.includes('campbell') || divRaw.includes('west') || divRaw.includes('central') || divRaw.includes('pacific');
        teamRecords.set(tId, {
          team_id: tId,
          conference: isWest ? 'west' : 'east',
          gp: 0, w: 0, l: 0, t: 0, otl: 0, pts: 0, gf: 0, ga: 0, gd: 0, h2h: {}
        });
      });

      if (regGames.length > 0) {
        regGames.forEach((g: any) => {
          const hId = Number(g.home_team_id);
          const aId = Number(g.away_team_id);
          const hScore = Number(g.home_score ?? 0);
          const aScore = Number(g.away_score ?? 0);
          let isOT = false;
          if (g.game_meta) {
            try {
              const m = typeof g.game_meta === 'string' ? JSON.parse(g.game_meta) : g.game_meta;
              isOT = Boolean(m?.is_ot);
            } catch {}
          }
          const hRec = teamRecords.get(hId);
          const aRec = teamRecords.get(aId);
          if (hRec) {
            hRec.gp++;
            hRec.gf += hScore;
            hRec.ga += aScore;
            if (hScore > aScore) { hRec.w++; hRec.pts += 2; }
            else if (hScore < aScore) {
              if (isOT) { hRec.otl++; hRec.pts += 1; } else { hRec.l++; }
            } else { hRec.t++; hRec.pts += 1; }
            hRec.gd = hRec.gf - hRec.ga;
          }
          if (aRec) {
            aRec.gp++;
            aRec.gf += aScore;
            aRec.ga += hScore;
            if (aScore > hScore) { aRec.w++; aRec.pts += 2; }
            else if (aScore < hScore) {
              if (isOT) { aRec.otl++; aRec.pts += 1; } else { aRec.l++; }
            } else { aRec.t++; aRec.pts += 1; }
            aRec.gd = aRec.gf - aRec.ga;
            if (hRec) {
              if (!hRec.h2h) hRec.h2h = {};
              if (!aRec.h2h) aRec.h2h = {};
              if (!hRec.h2h[aId]) hRec.h2h[aId] = { wins: 0, pts: 0, gf: 0, ga: 0 };
              if (!aRec.h2h[hId]) aRec.h2h[hId] = { wins: 0, pts: 0, gf: 0, ga: 0 };
              hRec.h2h[aId].gf += hScore;
              hRec.h2h[aId].ga += aScore;
              aRec.h2h[hId].gf += aScore;
              aRec.h2h[hId].ga += hScore;
              if (hScore > aScore) {
                hRec.h2h[aId].wins += 1;
                hRec.h2h[aId].pts += 2;
                if (isOT) aRec.h2h[hId].pts += 1;
              } else if (aScore > hScore) {
                aRec.h2h[hId].wins += 1;
                aRec.h2h[hId].pts += 2;
                if (isOT) hRec.h2h[aId].pts += 1;
              } else {
                hRec.h2h[aId].pts += 1;
                aRec.h2h[hId].pts += 1;
              }
            }
          }
        });
      } else if (regStandings.length > 0) {
        regStandings.forEach((s: any) => {
          const tId = Number(s.team_id);
          const rec = teamRecords.get(tId);
          if (rec) {
            rec.gp = Number(s.gp || 0);
            rec.w = Number(s.w || 0);
            rec.l = Number(s.l || 0);
            rec.t = Number(s.t || 0);
            rec.otl = Number(s.otl || 0);
            rec.pts = Number(s.pts ?? (rec.w * 2 + rec.t));
            rec.gf = Number(s.gf || 0);
            rec.ga = Number(s.ga || 0);
            rec.gd = rec.gf - rec.ga;
          }
        });
      }

      const sortStandings = (a: RankedTeam, b: RankedTeam) => {
        if (b.pts !== a.pts) return b.pts - a.pts;
        if (b.w !== a.w) return b.w - a.w;
        const aVsB = a.h2h?.[b.team_id];
        const bVsA = b.h2h?.[a.team_id];
        if (aVsB || bVsA) {
          const h2hWinsDiff = (bVsA?.wins || 0) - (aVsB?.wins || 0);
          if (h2hWinsDiff !== 0) return h2hWinsDiff;
          const h2hPtsDiff = (bVsA?.pts || 0) - (aVsB?.pts || 0);
          if (h2hPtsDiff !== 0) return h2hPtsDiff;
          const h2hGdA = (aVsB?.gf || 0) - (aVsB?.ga || 0);
          const h2hGdB = (bVsA?.gf || 0) - (bVsA?.ga || 0);
          if (h2hGdB !== h2hGdA) return h2hGdB - h2hGdA;
        }
        if (b.gd !== a.gd) return b.gd - a.gd;
        if (b.gf !== a.gf) return b.gf - a.gf;
        return a.team_id - b.team_id;
      };

      const allRanked = Array.from(teamRecords.values()).sort(sortStandings);
      const eastRanked = allRanked.filter(r => r.conference === 'east');
      const westRanked = allRanked.filter(r => r.conference === 'west');

      const hasTwoConferences = eastRanked.length >= 3 && westRanked.length >= 3;
      const seedByTeamId = new Map<number, number>();
      if (hasTwoConferences) {
        eastRanked.forEach((r, idx) => { r.seed = idx + 1; seedByTeamId.set(r.team_id, idx + 1); });
        westRanked.forEach((r, idx) => { r.seed = idx + 1; seedByTeamId.set(r.team_id, idx + 1); });
      } else {
        allRanked.forEach((r, idx) => { r.seed = idx + 1; seedByTeamId.set(r.team_id, idx + 1); });
      }

      const hasSeededPlayoffTeams = rawPlayoffs.some((m: any) => Boolean(m.home_team_id || m.away_team_id)) || rawGames.length > 0;

      let compiledMatches: PlayoffMatch[] = [];

      if (!hasSeededPlayoffTeams && allRanked.length > 0) {
        setIsProjectedBracket(true);
        const leagueNameStr = String(leagueMeta?.league_name || seasons.find(s => Number(s.league_id) === numericLeagueId)?.league_name || '').toUpperCase();
        const isOriginalSix = leagueNameStr.startsWith('O') || numericLeagueId === 39 || allRanked.length <= 6;
        const isSixTeamBracket = isOriginalSix || allRanked.length <= 12;

        if (isOriginalSix && allRanked.length >= 4) {
          const s1 = allRanked[0];
          const s2 = allRanked[1];
          const s3 = allRanked[2];
          const s4 = allRanked[3];
          compiledMatches = [
            {
              match_label: 'Conference Finals 1',
              round_name: 'Conference Finals 1',
              series_length: 7,
              home_team_id: s1?.team_id,
              away_team_id: s4?.team_id,
              home_team_seed: 1,
              away_team_seed: 4,
              home_team: buildPlayoffTeam(s1?.team_id),
              away_team: buildPlayoffTeam(s4?.team_id),
              results: []
            },
            {
              match_label: 'Conference Finals 2',
              round_name: 'Conference Finals 2',
              series_length: 7,
              home_team_id: s2?.team_id,
              away_team_id: s3?.team_id,
              home_team_seed: 2,
              away_team_seed: 3,
              home_team: buildPlayoffTeam(s2?.team_id),
              away_team: buildPlayoffTeam(s3?.team_id),
              results: []
            },
            {
              match_label: 'Finals',
              round_name: 'Finals',
              series_length: 7,
              results: []
            }
          ];
        } else if (isSixTeamBracket && hasTwoConferences) {
          compiledMatches = [
            {
              match_label: 'Semi Finals 1',
              round_name: 'Semi Finals 1',
              series_length: 5,
              home_team_id: eastRanked[1]?.team_id,
              away_team_id: eastRanked[2]?.team_id,
              home_team_seed: 2,
              away_team_seed: 3,
              home_team: buildPlayoffTeam(eastRanked[1]?.team_id),
              away_team: buildPlayoffTeam(eastRanked[2]?.team_id),
              results: []
            },
            {
              match_label: 'Semi Finals 3',
              round_name: 'Semi Finals 3',
              series_length: 5,
              home_team_id: westRanked[1]?.team_id,
              away_team_id: westRanked[2]?.team_id,
              home_team_seed: 2,
              away_team_seed: 3,
              home_team: buildPlayoffTeam(westRanked[1]?.team_id),
              away_team: buildPlayoffTeam(westRanked[2]?.team_id),
              results: []
            },
            {
              match_label: 'Conference Finals 1',
              round_name: 'Conference Finals 1',
              series_length: 7,
              home_team_id: eastRanked[0]?.team_id,
              home_team_seed: 1,
              home_team: buildPlayoffTeam(eastRanked[0]?.team_id),
              results: []
            },
            {
              match_label: 'Conference Finals 2',
              round_name: 'Conference Finals 2',
              series_length: 7,
              home_team_id: westRanked[0]?.team_id,
              home_team_seed: 1,
              home_team: buildPlayoffTeam(westRanked[0]?.team_id),
              results: []
            },
            {
              match_label: 'Finals',
              round_name: 'Finals',
              series_length: 7,
              results: []
            }
          ];
        } else {
          const e = hasTwoConferences ? eastRanked : allRanked.filter((_, i) => i % 2 === 0);
          const w = hasTwoConferences ? westRanked : allRanked.filter((_, i) => i % 2 === 1);
          const qfPairs = [
            { label: 'Quarter Finals 1', top: e[0], bot: e[7], topSeed: 1, botSeed: 8 },
            { label: 'Quarter Finals 2', top: e[1], bot: e[6], topSeed: 2, botSeed: 7 },
            { label: 'Quarter Finals 3', top: e[2], bot: e[5], topSeed: 3, botSeed: 6 },
            { label: 'Quarter Finals 4', top: e[3], bot: e[4], topSeed: 4, botSeed: 5 },
            { label: 'Quarter Finals 5', top: w[0], bot: w[7], topSeed: 1, botSeed: 8 },
            { label: 'Quarter Finals 6', top: w[1], bot: w[6], topSeed: 2, botSeed: 7 },
            { label: 'Quarter Finals 7', top: w[2], bot: w[5], topSeed: 3, botSeed: 6 },
            { label: 'Quarter Finals 8', top: w[3], bot: w[4], topSeed: 4, botSeed: 5 },
          ];
          compiledMatches = [
            ...qfPairs.map(q => ({
              match_label: q.label,
              round_name: q.label,
              series_length: 7,
              home_team_id: q.top?.team_id,
              away_team_id: q.bot?.team_id,
              home_team_seed: q.topSeed,
              away_team_seed: q.botSeed,
              home_team: buildPlayoffTeam(q.top?.team_id),
              away_team: buildPlayoffTeam(q.bot?.team_id),
              results: []
            })),
            { match_label: 'Semi Finals 1', round_name: 'Semi Finals 1', series_length: 7, results: [] },
            { match_label: 'Semi Finals 2', round_name: 'Semi Finals 2', series_length: 7, results: [] },
            { match_label: 'Semi Finals 3', round_name: 'Semi Finals 3', series_length: 7, results: [] },
            { match_label: 'Semi Finals 4', round_name: 'Semi Finals 4', series_length: 7, results: [] },
            { match_label: 'Conference Finals 1', round_name: 'Conference Finals 1', series_length: 7, results: [] },
            { match_label: 'Conference Finals 2', round_name: 'Conference Finals 2', series_length: 7, results: [] },
            { match_label: 'Finals', round_name: 'Finals', series_length: 7, results: [] }
          ];
        }
      } else {
        setIsProjectedBracket(false);
        compiledMatches = rawPlayoffs.map((match: any) => {
          const pId = match.playoff_id ?? match.id;

          const matchedGames: SeriesGameResult[] = rawGames
            .filter((g: any) => Number(g.playoff_id) === Number(pId))
            .map((g: any) => ({
              game_number: Number(g.game_num ?? g.game_number ?? 1),
              home_score: Number(g.home_score ?? 0),
              away_score: Number(g.away_score ?? 0),
              home_team_id: Number(g.home_team_id),
              away_team_id: Number(g.away_team_id),
              game_id: g.game_id,
              home_stats: g.home_stats,
              away_stats: g.away_stats,
              game_results: g.game_results,
              game_meta: g.game_meta
            }))
            .sort((a: SeriesGameResult, b: SeriesGameResult) => a.game_number - b.game_number);

          const effectiveHomeTeamId = match.home_team_id || (matchedGames.length > 0 ? matchedGames[0].home_team_id : null);
          let effectiveAwayTeamId = match.away_team_id || (matchedGames.length > 0 ? matchedGames[0].away_team_id : null);
          if (effectiveHomeTeamId && effectiveAwayTeamId && Number(effectiveHomeTeamId) === Number(effectiveAwayTeamId)) {
            effectiveAwayTeamId = null;
          }

          const homeSeed = match.home_team_seed ?? (effectiveHomeTeamId ? seedByTeamId.get(Number(effectiveHomeTeamId)) : undefined);
          const awaySeed = effectiveAwayTeamId ? (match.away_team_seed ?? seedByTeamId.get(Number(effectiveAwayTeamId))) : undefined;

          return {
            ...match,
            playoff_id: pId,
            home_team_id: effectiveHomeTeamId,
            away_team_id: effectiveAwayTeamId,
            home_team_seed: homeSeed,
            away_team_seed: awaySeed,
            home_team: buildPlayoffTeam(effectiveHomeTeamId, match.home_team),
            away_team: buildPlayoffTeam(effectiveAwayTeamId, match.away_team),
            results: matchedGames
          };
        });
      }

      // Auto-Advance & Conference Re-Seed Completed Series Winners Across Rounds
      const norm = (s?: string | null) => (s || '').replace(/[\s\-_]+/g, '').toLowerCase();
      const findOrCreateMatch = (label: string, defaultSeriesLen = 7): PlayoffMatch => {
        const target = norm(label);
        let found = compiledMatches.find(
          m => norm(m.match_label) === target || norm(m.round_name) === target
        );
        if (!found) {
          found = { match_label: label, round_name: label, series_length: defaultSeriesLen, results: [] };
          compiledMatches.push(found);
        }
        return found;
      };

      interface AdvancingTeam {
        team_id: number;
        seed: number;
        team: PlayoffTeam;
      }

      const getWinnerFromMatch = (m?: PlayoffMatch): AdvancingTeam | null => {
        if (!m) return null;
        const details = getSeriesDetails(m);
        if (details.isComplete && details.winner) {
          if (details.winner === 'home' && m.home_team_id && m.home_team) {
            return {
              team_id: Number(m.home_team_id),
              seed: Number(m.home_team_seed ?? seedByTeamId.get(Number(m.home_team_id)) ?? 99),
              team: m.home_team
            };
          }
          if (details.winner === 'away' && m.away_team_id && m.away_team) {
            return {
              team_id: Number(m.away_team_id),
              seed: Number(m.away_team_seed ?? seedByTeamId.get(Number(m.away_team_id)) ?? 99),
              team: m.away_team
            };
          }
        }
        if (m.winner_id) {
          const wId = Number(m.winner_id);
          if (wId === Number(m.home_team_id) && m.home_team) {
            return {
              team_id: wId,
              seed: Number(m.home_team_seed ?? seedByTeamId.get(wId) ?? 99),
              team: m.home_team
            };
          }
          if (wId === Number(m.away_team_id) && m.away_team) {
            return {
              team_id: wId,
              seed: Number(m.away_team_seed ?? seedByTeamId.get(wId) ?? 99),
              team: m.away_team
            };
          }
        }
        return null;
      };

      const advanceBracketPair = (targetLabel: string, topFeederLabel: string, botFeederLabel: string) => {
        const targetMatch = findOrCreateMatch(targetLabel);
        const hasPlayedGames = (targetMatch.results || []).length > 0;
        if (hasPlayedGames) return;

        const wTop = getWinnerFromMatch(
          compiledMatches.find(m => norm(m.match_label) === norm(topFeederLabel) || norm(m.round_name) === norm(topFeederLabel))
        );
        const wBot = getWinnerFromMatch(
          compiledMatches.find(m => norm(m.match_label) === norm(botFeederLabel) || norm(m.round_name) === norm(botFeederLabel))
        );

        if (wTop && wBot) {
          const ordered = [wTop, wBot].sort((a, b) => a.seed - b.seed);
          targetMatch.home_team_id = ordered[0].team_id;
          targetMatch.home_team_seed = ordered[0].seed !== 99 ? ordered[0].seed : undefined;
          targetMatch.home_team = ordered[0].team;
          targetMatch.away_team_id = ordered[1].team_id;
          targetMatch.away_team_seed = ordered[1].seed !== 99 ? ordered[1].seed : undefined;
          targetMatch.away_team = ordered[1].team;
          return;
        }

        const singleAdv = wTop || wBot;
        if (!singleAdv) {
          targetMatch.home_team_id = undefined;
          targetMatch.home_team_seed = undefined;
          targetMatch.home_team = null;
          targetMatch.away_team_id = undefined;
          targetMatch.away_team_seed = undefined;
          targetMatch.away_team = null;
          return;
        }

        targetMatch.home_team_id = singleAdv.team_id;
        targetMatch.home_team_seed = singleAdv.seed !== 99 ? singleAdv.seed : undefined;
        targetMatch.home_team = singleAdv.team;
        targetMatch.away_team_id = undefined;
        targetMatch.away_team_seed = undefined;
        targetMatch.away_team = null;
      };

      const hasQuarterFinals = compiledMatches.some(m => norm(m.match_label).includes('quarterfinals'));
      if (hasQuarterFinals) {
        advanceBracketPair('Semi Finals 1', 'Quarter Finals 1', 'Quarter Finals 2');
        advanceBracketPair('Semi Finals 2', 'Quarter Finals 3', 'Quarter Finals 4');
        advanceBracketPair('Semi Finals 3', 'Quarter Finals 5', 'Quarter Finals 6');
        advanceBracketPair('Semi Finals 4', 'Quarter Finals 7', 'Quarter Finals 8');
      }

      advanceBracketPair('Conference Finals 1', 'Semi Finals 1', 'Semi Finals 2');
      advanceBracketPair('Conference Finals 2', 'Semi Finals 3', 'Semi Finals 4');
      advanceBracketPair('Finals', 'Conference Finals 1', 'Conference Finals 2');

      // Attach Series Win Probabilities (from regular-season Bayesian PTS% via log5 + DP)
      const teamRecMap = new Map<number, { pts: number; gp: number }>();
      regGames.forEach((rg: any) => {
        const h = Number(rg.home_team_id);
        const a = Number(rg.away_team_id);
        const hs = Number(rg.home_score ?? 0);
        const as = Number(rg.away_score ?? 0);
        const meta = typeof rg.game_meta === 'string' ? JSON.parse(rg.game_meta || '{}') : (rg.game_meta || {});
        const isOt = Boolean(meta?.is_ot || rg.is_ot);
        if (h) {
          const cur = teamRecMap.get(h) || { pts: 0, gp: 0 };
          cur.gp += 1;
          cur.pts += hs > as ? 2 : hs === as || isOt ? 1 : 0;
          teamRecMap.set(h, cur);
        }
        if (a) {
          const cur = teamRecMap.get(a) || { pts: 0, gp: 0 };
          cur.gp += 1;
          cur.pts += as > hs ? 2 : as === hs || isOt ? 1 : 0;
          teamRecMap.set(a, cur);
        }
      });
      regStandings.forEach((rs: any) => {
        const tid = Number(rs.team_id);
        if (tid && !teamRecMap.has(tid) && Number(rs.gp || 0) > 0) {
          teamRecMap.set(tid, { pts: Number(rs.pts || 0), gp: Number(rs.gp || 0) });
        }
      });

      const getTeamStrength = (tid?: number) => {
        const rec = tid ? teamRecMap.get(Number(tid)) : null;
        if (!rec || rec.gp === 0) return 0.5;
        return (rec.pts + 4) / (rec.gp * 2 + 8);
      };

      compiledMatches.forEach((m) => {
        if (m.home_team_id && m.away_team_id) {
          const det = getSeriesDetails(m);
          const sH = getTeamStrength(m.home_team_id);
          const sA = getTeamStrength(m.away_team_id);
          const pH = (sH * (1 - sA)) / (sH * (1 - sA) + sA * (1 - sH));
          const len = Number(m.series_length || 7);
          const winsNeeded = Math.ceil(len / 2);
          const hProb = calcSeriesWinProb(pH, det.homeWins, det.awayWins, winsNeeded);
          m.homeSeriesProb = hProb;
          m.awaySeriesProb = 100 - hProb;
        }
      });

      setMatches(compiledMatches);

      // Fetch Conn Smythe / Playoff MVP candidates + Series-Clinching Goal Scorer
      try {
        const poGameIds = rawGames.map((g: any) => Number(g.game_id)).filter((id: number) => !isNaN(id) && id > 0);
        const usingPlayoffStats = poGameIds.length > 0;
        setMvpIsProjected(!usingPlayoffStats);

        const [mvpStatsRes, rostersRes] = await Promise.all([
          usingPlayoffStats
            ? supabase.from('league_playoff_player_stats_master').select('player_id, team_id, pos_played, goals, assists, gwg, otg, saves, shots_against, goals_against, is_win, toi').in('game_id', poGameIds)
            : supabase.from('league_player_stats_master').select('player_id, team_id, pos_played, goals, assists, gwg, otg, saves, shots_against, goals_against, is_win, toi').eq('league_id', leagueId),
          supabase.from('league_rosters').select('player_id, player_name').eq('league_id', leagueId),
        ]);

        const rosterNameMap = new Map<number, string>();
        (rostersRes.data || []).forEach((r: any) => {
          if (r.player_id && r.player_name) rosterNameMap.set(Number(r.player_id), String(r.player_name).trim());
        });

        const rawMvpRows = mvpStatsRes.data || [];
        const missingIds = Array.from(new Set(
          rawMvpRows.map((r: any) => Number(r.player_id)).filter((id: number) => id > 1 && !rosterNameMap.has(id))
        ));
        if (missingIds.length > 0) {
          const { data: dbPlayers } = await supabase.from('league_player_database').select('player_id, player_name').in('player_id', missingIds);
          (dbPlayers || []).forEach((p: any) => {
            if (p.player_id && p.player_name) rosterNameMap.set(Number(p.player_id), String(p.player_name).trim());
          });
        }

        const agg = new Map<string, any>();
        rawMvpRows.forEach((r: any) => {
          const pid = Number(r.player_id);
          if (!pid || pid <= 1) return;
          const tid = Number(r.team_id);
          const isG = String(r.pos_played || '').toUpperCase() === 'G';
          const key = `${pid}_${tid}`;
          if (!agg.has(key)) {
            const tInfo = teamsMap.get(tid);
            agg.set(key, {
              player_id: pid,
              name: rosterNameMap.get(pid) || `Player #${pid}`,
              teamAbbr: tInfo?.abbreviation || 'TM',
              isGoalie: isG,
              gp: 0, g: 0, a: 0, pts: 0, gwg: 0, otg: 0,
              w: 0, so: 0, sv: 0, sa: 0, ga: 0
            });
          }
          const c = agg.get(key);
          c.gp += 1;
          if (isG) {
            if (r.is_win) c.w += 1;
            const ga = Number(r.goals_against || 0);
            const sa = Number(r.shots_against || 0);
            const sv = Number(r.saves || 0);
            c.ga += ga;
            c.sa += sa;
            c.sv += sv;
            if (ga === 0 && (sa > 0 || r.is_win)) c.so += 1;
          } else {
            const gl = Number(r.goals || 0);
            const as = Number(r.assists || 0);
            c.g += gl;
            c.a += as;
            c.pts += gl + as;
            c.gwg += Number(r.gwg || 0);
            c.otg += Number(r.otg || 0);
          }
        });

        const rankedMvp = Array.from(agg.values()).map((p: any) => {
          if (p.isGoalie) {
            const svPct = p.sa > 0 ? p.sv / p.sa : 0;
            const gaa = p.gp > 0 ? p.ga / p.gp : 99;
            const score = p.w * 4 + p.so * 5 + (svPct >= 0.85 ? (svPct - 0.8) * 30 : 0) - gaa * 0.5;
            return {
              ...p,
              score,
              statLine: `${p.w}W • ${p.gp > 0 ? gaa.toFixed(2) : '0.00'} GAA${p.so > 0 ? ` • ${p.so} SO` : ''}`
            };
          }
          const score = p.pts * 2 + p.g * 0.5 + p.gwg * 3 + p.otg * 4;
          return {
            ...p,
            score,
            statLine: `${p.pts} PTS (${p.g}G-${p.a}A)${p.gwg > 0 ? ` • ${p.gwg} GWG` : ''}`
          };
        }).filter(p => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);

        setMvpCandidates(rankedMvp);

        // Series-clinching goal scorer in Finals
        const finalsMatch = compiledMatches.find(m => normalizeLabel(m.round_name) === 'finals' || normalizeLabel(m.match_label) === 'finals');
        const finalsDet = finalsMatch ? getSeriesDetails(finalsMatch) : null;
        if (finalsMatch && finalsDet?.isComplete && finalsMatch.results && finalsMatch.results.length > 0) {
          const lastGame = finalsMatch.results[finalsMatch.results.length - 1];
          const winTid = finalsDet.winner === 'home' ? finalsMatch.home_team_id : finalsMatch.away_team_id;
          const loserGoals = Number(lastGame.home_team_id) === Number(winTid) ? Number(lastGame.away_score || 0) : Number(lastGame.home_score || 0);
          const { data: fScoring } = await supabase
            .from('league_playoff_scoring')
            .select('scorer, team_id, period, time')
            .eq('game_id', lastGame.game_id)
            .order('period', { ascending: true })
            .order('score_id', { ascending: true });
          const winGoals = (fScoring || []).filter((s: any) => Number(s.team_id) === Number(winTid));
          const clincher = winGoals[loserGoals] || winGoals[winGoals.length - 1];
          setClinchingScorer(clincher?.scorer ? String(clincher.scorer) : null);
        } else {
          setClinchingScorer(null);
        }
      } catch (mvpErr) {
        console.error('Error computing MVP / clinching scorer:', mvpErr);
      }
    } catch (err) {
      console.error("Error loading playoffs:", err);
    }
  };

  const normalizeLabel = (str?: string | null) =>
    (str || '').replace(/[\s\-_]+/g, '').toLowerCase();

  const getMatch = (searchLabel: string): PlayoffMatch => {
    const targetNorm = normalizeLabel(searchLabel);
    const byLabel = matches.find(m => normalizeLabel(m.match_label) === targetNorm);
    if (byLabel) return byLabel;

    const byRound = matches.find(m => normalizeLabel(m.round_name) === targetNorm);
    if (byRound) return byRound;

    const byPartial = matches.find(m => normalizeLabel(m.match_label).includes(targetNorm) || targetNorm.includes(normalizeLabel(m.match_label)));
    if (byPartial) return byPartial;

    return { match_label: searchLabel, results: [] };
  };

  const matchCount = matches.length;
  const playoffFormat = useMemo<'6-team' | '12-team' | '16-team'>(() => {
    if (matchCount <= 6 && matchCount > 0) return '6-team';
    if (matchCount > 6 && matchCount <= 12) return '12-team';
    return '16-team';
  }, [matchCount]);

  const getChampionDetails = () => {
    const finalsMatch = matches.find(m => normalizeLabel(m.round_name) === 'finals') || getMatch('Finals');
    if (!finalsMatch || !finalsMatch.results || finalsMatch.results.length === 0) return null;

    const series = getSeriesDetails(finalsMatch);
    if (!series.isComplete) return null;

    if (series.winner === 'home') {
      return {
        team: finalsMatch.home_team,
        score: `${series.homeWins}-${series.awayWins}`,
        opponent: finalsMatch.away_team
      };
    } else if (series.winner === 'away') {
      return {
        team: finalsMatch.away_team,
        score: `${series.awayWins}-${series.homeWins}`,
        opponent: finalsMatch.home_team
      };
    }

    return null;
  };

  const getCupMetadata = () => {
    const currentLeague = seasons.find(s => String(s.league_id) === String(selectedLeagueId));
    const databaseLeagueName = currentLeague?.league_name || "";
    const firstLetter = databaseLeagueName.trim().toUpperCase()[0];

    let filename = "stanley_cup.png";
    let title = "STANLEY CUP";

    if (firstLetter === 'W') {
      filename = "brule_cup.png";
      title = "BRULE CUP";
    } else if (firstLetter === 'Q') {
      filename = "q_cup.png";
      title = "Q CUP";
    } else if (firstLetter === 'V') {
      filename = "grail_cup.png";
      title = "GRAIL CUP";
    }

    const { data } = supabase.storage.from('awards').getPublicUrl(filename);

    return {
      title,
      trophyUrl: data?.publicUrl || null
    };
  };

  const championData = getChampionDetails();
  const cupMeta = getCupMetadata();

  const renderTrophyShowcase = () => (
    <div className="flex flex-col items-center justify-center text-center p-4 bg-amber-50/80 border-2 border-amber-400 rounded-xl shadow-md w-full">
      {cupMeta.trophyUrl && !trophyImgFailed ? (
        <img
          src={cupMeta.trophyUrl}
          alt={cupMeta.title}
          className="h-20 w-auto object-contain filter drop-shadow-md mb-2"
          onError={() => setTrophyImgFailed(true)}
        />
      ) : (
        <Trophy className="w-14 h-14 text-amber-500 drop-shadow-xs mb-2" />
      )}
      <div className="bg-slate-900 text-amber-300 px-3 py-1 rounded text-xs font-black uppercase tracking-widest shadow-xs whitespace-nowrap mb-2">
        ★ {cupMeta.title} ★
      </div>
      {championData ? (
        <div className="text-center w-full border-t border-amber-200 pt-2 mt-1">
          <span className="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">
            CHAMPION
          </span>
          {championData.team?.banner_url ? (
            <img
              src={championData.team.banner_url}
              alt={championData.team.team_name}
              className="h-7 w-auto max-w-[150px] object-contain mx-auto my-1 filter contrast-110"
              onError={(e) => {
                const fallbacks = championData.team?.fallback_urls || [];
                const currentIdx = fallbacks.indexOf(e.currentTarget.src);
                if (currentIdx + 1 < fallbacks.length) {
                  e.currentTarget.src = fallbacks[currentIdx + 1];
                }
              }}
            />
          ) : (
            <div className="text-sm font-black text-slate-900 truncate">
              {championData.team?.team_name}
            </div>
          )}
          {championData.team?.coach_name && (
            <div className="text-[11px] font-mono font-bold text-slate-700 truncate mt-0.5">
              Coach: {championData.team.coach_name}
            </div>
          )}
          <div className="text-xs text-emerald-700 font-mono font-black mt-1">
            Won Series {championData.score}
          </div>
        </div>
      ) : (
        <div className="text-xs font-semibold text-slate-500 mt-1 font-mono">
          Awaiting Champion
        </div>
      )}
    </div>
  );

  const handleCardSelect = (match: PlayoffMatch, label: string) => {
    setSelectedSeries({ match, label });
  };

  // Row height and card column width in pixels for the unified grid
  const ROW_H = 76;
  const COL_W = displayMode === 'banner-coach' ? 290 : 230;
  const centerY = (row: number) => (row + 0.5) * ROW_H;

  return (
    <div className="min-h-screen w-full bg-[#f8fafc] text-slate-900 font-sans pb-16">
      
      {/* Compact Controls Header */}
      <header className="bg-white border-b border-slate-200 py-2.5 mb-4">
        <div className="max-w-[1600px] mx-auto px-4 flex items-center justify-between gap-3 flex-wrap">
          {selectedLeagueId && (
            <SeasonEndCountdown leagueId={selectedLeagueId} variant="light" />
          )}
          <div className="flex items-center justify-end gap-3 flex-wrap ml-auto">
          {seasons.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700 font-mono">League:</span>
              <div className="relative">
                <select
                  value={selectedLeagueId}
                  onChange={(e) => setSelectedLeagueId(e.target.value)}
                  className="border border-slate-300 bg-white font-mono font-bold text-xs px-3 py-1.5 rounded pr-8 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                >
                  {seasons.map((s) => (
                    <option key={s.league_id} value={s.league_id}>
                      {s.league_name}{s.hasOfficialPlayoffs === false ? ' (Live Picture)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          <div className="flex items-center border border-slate-300 rounded bg-white shadow-xs text-xs font-mono">
            <button
              onClick={() => setZoomLevel(prev => Math.max(60, prev - 10))}
              title="Zoom Out"
              className="p-1.5 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 font-bold text-slate-700 border-x border-slate-200">
              {zoomLevel}%
            </span>
            <button
              onClick={() => setZoomLevel(prev => Math.min(125, prev + 10))}
              title="Zoom In"
              className="p-1.5 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoomLevel(100)}
              title="Reset Zoom"
              className="p-1.5 hover:bg-slate-100 text-slate-700 transition cursor-pointer border-l border-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          </div>
        </div>
      </header>

      {/* Champion Banner & Trophy Case + Conn Smythe / Playoff MVP Tracker */}
      {(championData || mvpCandidates.length > 0 || isProjectedBracket) && (
        <div className="max-w-[1600px] mx-auto px-4 mb-4 space-y-2.5">
          {championData && (
            <div className="bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 border border-amber-300 rounded-lg px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {cupMeta.trophyUrl && !trophyImgFailed ? (
                  <img src={cupMeta.trophyUrl} alt={cupMeta.title} className="h-10 w-auto object-contain" />
                ) : (
                  <Trophy className="w-8 h-8 text-amber-500" />
                )}
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-800">
                    {cupMeta.title} Champion
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {championData.team?.banner_url ? (
                      <img src={championData.team.banner_url} alt={championData.team.team_name} className="h-6 w-auto object-contain" />
                    ) : (
                      <span className="font-black text-base text-slate-900">{championData.team?.team_name}</span>
                    )}
                    {championData.team?.coach_name && (
                      <span className="text-xs font-mono font-bold text-slate-700">
                        • Coach: {championData.team.coach_name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 font-black">
                  Won Finals {championData.score}
                </span>
                {clinchingScorer && (
                  <span className="px-2.5 py-1 rounded bg-slate-900 text-amber-300 font-bold">
                    Clinching Goal: {clinchingScorer}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2 shadow-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                {mvpIsProjected ? 'Projected Bracket & MVP Watch' : 'Conn Smythe / Playoff MVP Tracker'}
              </span>
              {isProjectedBracket && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                  Live Standings Seedings &amp; Series Odds
                </span>
              )}
              {(() => {
                const allPoGames = matches.flatMap(m => m.results || []);
                const uniqueGames = new Map<number, any>();
                allPoGames.forEach(g => { if (g.game_id) uniqueGames.set(Number(g.game_id), g); });
                if (uniqueGames.size === 0) return null;
                let otCount = 0;
                let totalGoals = 0;
                uniqueGames.forEach(g => {
                  if (getGameOTStatus(g).isOT) otCount++;
                  totalGoals += Number(g.home_score || 0) + Number(g.away_score || 0);
                });
                return (
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    {uniqueGames.size} GP • {totalGoals} Goals ({(totalGoals / uniqueGames.size).toFixed(1)}/G){otCount > 0 ? ` • ${otCount} OT` : ''}
                  </span>
                );
              })()}
            </div>
            {mvpCandidates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {mvpCandidates.map((c, idx) => (
                  <div
                    key={`mvp-${c.player_id}-${c.teamAbbr}`}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] font-mono ${
                      idx === 0
                        ? 'bg-amber-50 border-amber-300 text-amber-950 font-black'
                        : 'bg-slate-50 border-slate-200 text-slate-700 font-semibold'
                    }`}
                  >
                    <span className="text-[10px] opacity-60">#{idx + 1}</span>
                    <span className="font-bold">{c.name}</span>
                    <span className="text-[10px] text-slate-500">({c.teamAbbr})</span>
                    <span className="text-[10px] text-emerald-700 font-bold">{c.statLine}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Bracket Canvas Container */}
      <div className="w-full overflow-x-auto pb-10 px-4 scrollbar-thin">
        <div 
          style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
          className="w-fit mx-auto transition-transform duration-200"
        >

          {/* ========================================================= */}
          {/* FORMAT A: 16-TEAM BRACKET                                  */}
          {/* ========================================================= */}
          {playoffFormat === '16-team' && (
            <div className="flex bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
              
              {/* ------------------------------------------------------------- */}
              {/* COLUMN 0: VERTICAL CONFERENCE BADGES ON FAR LEFT              */}
              {/* ------------------------------------------------------------- */}
              <div className="w-[36px] flex flex-col shrink-0 mr-3">
                {/* Eastern Conference Vertical Strip (Rows 0 to 6 = 7 rows) */}
                <div style={{ height: ROW_H * 7 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[490px] bg-[#831843] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-rose-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>EASTERN CONFERENCE</span>
                    </div>
                  </div>
                </div>

                {/* Row 7: Empty Center Gap */}
                <div style={{ height: ROW_H }} />

                {/* Western Conference Vertical Strip (Rows 8 to 14 = 7 rows) */}
                <div style={{ height: ROW_H * 7 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[490px] bg-[#1e3a8a] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-blue-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                      <span>WESTERN CONFERENCE</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COLUMN 1: QUARTERFINALS (Rows 0, 2, 4, 6, 8, 10, 12, 14)       */}
              {/* ------------------------------------------------------------- */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                {/* Row 0: QF 1 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 1')} label="Quarter Finals 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 1: Space for SF 1 */}
                <div style={{ height: ROW_H }} />
                {/* Row 2: QF 2 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 2')} label="Quarter Finals 2" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 3: Space for East CF */}
                <div style={{ height: ROW_H }} />
                {/* Row 4: QF 3 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 3')} label="Quarter Finals 3" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 5: Space for SF 2 */}
                <div style={{ height: ROW_H }} />
                {/* Row 6: QF 4 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 4')} label="Quarter Finals 4" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 7: Center Spacer */}
                <div style={{ height: ROW_H }} />
                {/* Row 8: QF 5 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 5')} label="Quarter Finals 5" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 9: Space for SF 3 */}
                <div style={{ height: ROW_H }} />
                {/* Row 10: QF 6 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 6')} label="Quarter Finals 6" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 11: Space for West CF */}
                <div style={{ height: ROW_H }} />
                {/* Row 12: QF 7 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 7')} label="Quarter Finals 7" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                {/* Row 13: Space for SF 4 */}
                <div style={{ height: ROW_H }} />
                {/* Row 14: QF 8 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Quarter Finals 8')} label="Quarter Finals 8" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* CONNECTOR 1: QF -> SF (Forks at Rows 0-2, 4-6, 8-10, 12-14)    */}
              {/* ------------------------------------------------------------- */}
              <div style={{ height: ROW_H * 15 }} className="w-[26px] shrink-0">
                <svg width="26" height={ROW_H * 15} viewBox={`0 0 26 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(0)} H 13 V ${centerY(2)} H -1`} />
                  <path d={`M 13 ${centerY(1)} H 27`} />
                  <path d={`M -1 ${centerY(4)} H 13 V ${centerY(6)} H -1`} />
                  <path d={`M 13 ${centerY(5)} H 27`} />
                  <path d={`M -1 ${centerY(8)} H 13 V ${centerY(10)} H -1`} />
                  <path d={`M 13 ${centerY(9)} H 27`} />
                  <path d={`M -1 ${centerY(12)} H 13 V ${centerY(14)} H -1`} />
                  <path d={`M 13 ${centerY(13)} H 27`} />
                </svg>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COLUMN 2: SEMIFINALS (Rows 1, 5, 9, 13)                        */}
              {/* ------------------------------------------------------------- */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H }} />
                {/* Row 1: Semifinal 1 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 1')} label="Semi Finals 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
                {/* Row 5: Semifinal 2 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 2')} label="Semi Finals 2" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
                {/* Row 9: Semifinal 3 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 3')} label="Semi Finals 3" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
                {/* Row 13: Semifinal 4 */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 4')} label="Semi Finals 4" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H }} />
              </div>

              {/* ------------------------------------------------------------- */}
              {/* CONNECTOR 2: SF -> CF (Forks at Rows 1-5 and 9-13)            */}
              {/* ------------------------------------------------------------- */}
              <div style={{ height: ROW_H * 15 }} className="w-[26px] shrink-0">
                <svg width="26" height={ROW_H * 15} viewBox={`0 0 26 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(1)} H 13 V ${centerY(5)} H -1`} />
                  <path d={`M 13 ${centerY(3)} H 27`} />
                  <path d={`M -1 ${centerY(9)} H 13 V ${centerY(13)} H -1`} />
                  <path d={`M 13 ${centerY(11)} H 27`} />
                </svg>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COLUMN 3: CONFERENCE FINALS (Rows 3, 11)                      */}
              {/* ------------------------------------------------------------- */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H * 3 }} />
                {/* Row 3: Conference Final 1 (East) */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Conference Finals 1')} label="Conference Finals 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 7 }} />
                {/* Row 11: Conference Final 2 (West) */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Conference Finals 2')} label="Conference Finals 2" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
              </div>

              {/* ------------------------------------------------------------- */}
              {/* CONNECTOR 3: CF -> FINALS (Fork from Row 3 to Row 11 into Row 7) */}
              {/* ------------------------------------------------------------- */}
              <div style={{ height: ROW_H * 15 }} className="w-[30px] shrink-0">
                <svg width="30" height={ROW_H * 15} viewBox={`0 0 30 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(3)} H 15 V ${centerY(11)} H -1`} />
                  <path d={`M 15 ${centerY(7)} H 31`} />
                </svg>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COLUMN 4: CHAMPIONSHIP FINALS (Row 7)                         */}
              {/* ------------------------------------------------------------- */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H * 7 }} />
                {/* Row 7: Championship Finals */}
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard
                    match={getMatch('Finals')}
                    label="CHAMPIONSHIP FINALS"
                    conference="finals"
                    isChampionship={true}
                    onSelect={handleCardSelect}
                    displayMode={displayMode}
                  />
                </div>
                <div style={{ height: ROW_H * 7 }} />
              </div>

              {/* ------------------------------------------------------------- */}
              {/* CONNECTOR 4: FINALS -> TROPHY & WINNER SHOWCASE                */}
              {/* ------------------------------------------------------------- */}
              <div style={{ height: ROW_H * 15 }} className="w-[24px] shrink-0">
                <svg width="24" height={ROW_H * 15} viewBox={`0 0 24 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(7)} H 25`} />
                </svg>
              </div>

              {/* ------------------------------------------------------------- */}
              {/* COLUMN 5: TROPHY & WINNER SHOWCASE (OFF TO THE RIGHT!)        */}
              {/* ------------------------------------------------------------- */}
              <div className="w-[185px] flex flex-col shrink-0 pl-1">
                <div style={{ height: ROW_H * 6 }} />
                {/* Aligned with Finals (Row 7) */}
                <div style={{ height: ROW_H * 3 }} className="flex items-center justify-center">
                  {renderTrophyShowcase()}
                </div>
                <div style={{ height: ROW_H * 6 }} />
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* FORMAT B: 6-TEAM BRACKET (Q01 STYLE)                      */}
          {/* ========================================================= */}
          {playoffFormat === '6-team' && (
            <div className="flex bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
              
              {/* Column 0: Vertical Conference Labels */}
              <div className="w-[36px] flex flex-col shrink-0 mr-3">
                <div style={{ height: ROW_H * 3 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[240px] bg-[#831843] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-rose-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>EASTERN</span>
                    </div>
                  </div>
                </div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H * 3 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[240px] bg-[#1e3a8a] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-blue-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                      <span>WESTERN</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Col 1: Semifinals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 1')} label="Semi Finals 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Semi Finals 3')} label="Semi Finals 3" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
              </div>

              {/* Connector 1: Straight leads into CF */}
              <div style={{ height: ROW_H * 5 }} className="w-[40px] shrink-0">
                <svg width="40" height={ROW_H * 5} viewBox={`0 0 40 ${ROW_H * 5}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(0)} H 41`} />
                  <path d={`M -1 ${centerY(4)} H 41`} />
                </svg>
              </div>

              {/* Col 2: Conference Finals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Conference Finals 1')} label="Conference Finals 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 3 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={getMatch('Conference Finals 2')} label="Conference Finals 2" conference="west" onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
              </div>

              {/* Connector 2: Fork into Finals */}
              <div style={{ height: ROW_H * 5 }} className="w-[50px] shrink-0">
                <svg width="50" height={ROW_H * 5} viewBox={`0 0 50 ${ROW_H * 5}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(0)} H 25 V ${centerY(4)} H -1`} />
                  <path d={`M 25 ${centerY(2)} H 51`} />
                </svg>
              </div>

              {/* Col 3: Finals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H * 2 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard
                    match={getMatch('Finals')}
                    label="CHAMPIONSHIP FINALS"
                    conference="finals"
                    isChampionship={true}
                    onSelect={handleCardSelect}
                    displayMode={displayMode}
                  />
                </div>
                <div style={{ height: ROW_H * 2 }} />
              </div>

              {/* Connector 3: Lead into Trophy Showcase */}
              <div style={{ height: ROW_H * 5 }} className="w-[40px] shrink-0">
                <svg width="40" height={ROW_H * 5} viewBox={`0 0 40 ${ROW_H * 5}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(2)} H 41`} />
                </svg>
              </div>

              {/* Col 4: Trophy Showcase */}
              <div className="w-[185px] flex flex-col shrink-0 pl-1">
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H * 3 }} className="flex items-center justify-center">
                  {renderTrophyShowcase()}
                </div>
                <div style={{ height: ROW_H }} />
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* FORMAT C: 12-TEAM BRACKET                                  */}
          {/* ========================================================= */}
          {playoffFormat === '12-team' && (
            <div className="flex bg-white p-6 rounded-lg border border-slate-200 shadow-xs">
              
              {/* Vertical Conference Labels on Far Left */}
              <div className="w-[36px] flex flex-col shrink-0 mr-3">
                <div style={{ height: ROW_H * 7 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[490px] bg-[#831843] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-rose-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>EASTERN CONFERENCE</span>
                    </div>
                  </div>
                </div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H * 7 }} className="flex items-center justify-center">
                  <div className="w-[32px] h-[490px] bg-[#1e3a8a] text-white rounded-lg flex items-center justify-center font-bold tracking-widest uppercase text-xs shadow-xs border border-blue-950 [writing-mode:vertical-rl] rotate-180 select-none">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                      <span>WESTERN CONFERENCE</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Col 1: Opening Round */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[0] || getMatch('Quarter Finals 1')} label="Wild Card 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[1] || getMatch('Quarter Finals 2')} label="Wild Card 2" conference="east" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 5 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[2] || getMatch('Quarter Finals 3')} label="Wild Card 3" conference="west" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[3] || getMatch('Quarter Finals 4')} label="Wild Card 4" conference="west" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 4 }} />
              </div>

              {/* Connector 1: Opening -> Semis */}
              <div style={{ height: ROW_H * 15 }} className="w-[40px] shrink-0">
                <svg width="40" height={ROW_H * 15} viewBox={`0 0 40 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(0)} H 41`} />
                  <path d={`M -1 ${centerY(2)} H 41`} />
                  <path d={`M -1 ${centerY(8)} H 41`} />
                  <path d={`M -1 ${centerY(10)} H 41`} />
                </svg>
              </div>

              {/* Col 2: Semifinals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[4] || getMatch('Semi Finals 1')} label="East Semi 1" conference="east" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[5] || getMatch('Semi Finals 2')} label="East Semi 2" conference="east" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 5 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[6] || getMatch('Semi Finals 3')} label="West Semi 1" conference="west" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[7] || getMatch('Semi Finals 4')} label="West Semi 2" conference="west" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 4 }} />
              </div>

              {/* Connector 2: Semis -> CF */}
              <div style={{ height: ROW_H * 15 }} className="w-[40px] shrink-0">
                <svg width="40" height={ROW_H * 15} viewBox={`0 0 40 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(0)} H 20 V ${centerY(2)} H -1`} />
                  <path d={`M 20 ${centerY(1)} H 41`} />
                  <path d={`M -1 ${centerY(8)} H 20 V ${centerY(10)} H -1`} />
                  <path d={`M 20 ${centerY(9)} H 41`} />
                </svg>
              </div>

              {/* Col 3: Conference Finals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[8] || getMatch('Conference Finals 1')} label="East Final" conference="east" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 7 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0"><ModernMatchupCard match={matches[9] || getMatch('Conference Finals 2')} label="West Final" conference="west" onSelect={handleCardSelect} displayMode={displayMode} /></div>
                <div style={{ height: ROW_H * 5 }} />
              </div>

              {/* Connector 3: CF -> Finals */}
              <div style={{ height: ROW_H * 15 }} className="w-[50px] shrink-0">
                <svg width="50" height={ROW_H * 15} viewBox={`0 0 50 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(1)} H 25 V ${centerY(9)} H -1`} />
                  <path d={`M 25 ${centerY(5)} H 51`} />
                </svg>
              </div>

              {/* Col 4: Finals */}
              <div style={{ width: COL_W }} className="flex flex-col shrink-0">
                <div style={{ height: ROW_H * 5 }} />
                <div style={{ height: ROW_H, width: COL_W }} className="flex items-center shrink-0">
                  <ModernMatchupCard match={matches[10] || getMatch('Finals')} label="CHAMPIONSHIP FINALS" conference="finals" isChampionship={true} onSelect={handleCardSelect} displayMode={displayMode} />
                </div>
                <div style={{ height: ROW_H * 9 }} />
              </div>

              {/* Connector 4: Finals -> Showcase */}
              <div style={{ height: ROW_H * 15 }} className="w-[40px] shrink-0">
                <svg width="40" height={ROW_H * 15} viewBox={`0 0 40 ${ROW_H * 15}`} fill="none" stroke="#cbd5e1" strokeWidth="1.5" className="overflow-visible">
                  <path d={`M -1 ${centerY(5)} H 41`} />
                </svg>
              </div>

              {/* Col 5: Showcase */}
              <div className="w-[185px] flex flex-col shrink-0 pl-1">
                <div style={{ height: ROW_H * 4 }} />
                <div style={{ height: ROW_H * 3 }} className="flex items-center justify-center">
                  {renderTrophyShowcase()}
                </div>
                <div style={{ height: ROW_H * 8 }} />
              </div>

            </div>
          )}

          {/* Footer Legend Bar */}
          <div className="mt-6 px-4 py-3 bg-white border border-slate-200 rounded-lg shadow-xs flex flex-wrap items-center justify-between text-xs text-slate-600 gap-3">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600" />
              <span>Click on any matchup card to view the complete game-by-game boxscores, skater and goalie stats.</span>
            </div>
            <div className="flex items-center gap-4 font-mono text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[#831843] text-white flex items-center justify-center font-bold text-[9px]">E</span>
                <span>Eastern Conference</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[#1e3a8a] text-white flex items-center justify-center font-bold text-[9px]">W</span>
                <span>Western Conference</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-neutral-900 text-white flex items-center justify-center font-bold text-[9px]">4</span>
                <span>Series Winner</span>
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* Boxscore Modal */}
      {selectedSeries && (
        <SeriesModal
          match={selectedSeries.match}
          label={selectedSeries.label}
          regGames={seasonRegGames}
          onClose={() => setSelectedSeries(null)}
        />
      )}

    </div>
  );
}