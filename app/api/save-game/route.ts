import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import { pushGameToGoogleSheets } from '@/lib/googleSheetsSync';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : defaultSupabase;

import {
  parseTimeToDayFraction,
  getLeagueCode,
  TEAM_CITY_ALIASES,
  W_LEAGUE_COACH_MAP,
  matchTeamFromList
} from '@/lib/seasons';

export {
  parseTimeToDayFraction,
  getLeagueCode,
  TEAM_CITY_ALIASES,
  W_LEAGUE_COACH_MAP,
  matchTeamFromList
};

function generateDeterministicId(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash) % 100000 + 1000;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { game, seasonId, targetGameId, allowOverwrite, gameMode, playoffId, gameNumber } = body as {
      game: any;
      seasonId: number | string;
      targetGameId?: number;
      allowOverwrite?: boolean;
      gameMode?: 'Season' | 'Playoffs';
      playoffId?: number;
      gameNumber?: number;
    };

    if (!game) {
      return NextResponse.json({ error: 'No game data provided' }, { status: 400 });
    }

    let isPlayoffMode = gameMode === 'Playoffs' || Boolean(playoffId);
    const sId = Number(seasonId) || 40;
    const homeTeamCode = (game.homeTeam?.teamCode || 'HOME').toUpperCase();
    const awayTeamCode = (game.awayTeam?.teamCode || 'AWAY').toUpperCase();

    // 1. Fetch Teams and Coaches from Supabase (scoped to season first)
    let teamsData: any[] | null = null;
    const { data: seasonTeams } = await supabase
      .from('league_teams')
      .select('team_id, team_name, abbreviation, coach_id, league_id, logo_url, league_coaches(coach_id, coach_name)')
      .eq('league_id', sId);

    if (seasonTeams && seasonTeams.length > 0) {
      teamsData = seasonTeams;
    } else {
      const { data: allTeams } = await supabase
        .from('league_teams')
        .select('team_id, team_name, abbreviation, coach_id, league_id, logo_url, league_coaches(coach_id, coach_name)');
      teamsData = allTeams;
    }

    const knownHome = W_LEAGUE_COACH_MAP[homeTeamCode];
    const knownAway = W_LEAGUE_COACH_MAP[awayTeamCode];

    const homeTeam = matchTeamFromList(homeTeamCode, teamsData || []);
    const awayTeam = matchTeamFromList(awayTeamCode, teamsData || []);

    const homeTeamId = homeTeam?.team_id || 0;
    const awayTeamId = awayTeam?.team_id || 0;

    const homeCoachId = (homeTeam?.coach_id && homeTeam.coach_id !== 0)
      ? homeTeam.coach_id
      : (knownHome?.coach_id || homeTeamId);

    const awayCoachId = (awayTeam?.coach_id && awayTeam.coach_id !== 0)
      ? awayTeam.coach_id
      : (knownAway?.coach_id || awayTeamId);

    const homeCoachName = (homeTeam as any)?.league_coaches?.coach_name ||
                          (homeTeam as any)?.league_coaches?.[0]?.coach_name ||
                          knownHome?.coach_name ||
                          homeTeam?.team_name ||
                          homeTeamCode;

    const awayCoachName = (awayTeam as any)?.league_coaches?.coach_name ||
                          (awayTeam as any)?.league_coaches?.[0]?.coach_name ||
                          knownAway?.coach_name ||
                          awayTeam?.team_name ||
                          awayTeamCode;

    // 2. Fetch ALL Rosters for this active season (league_id: sId)
    const { data: seasonRosters } = await supabase
      .from('league_rosters')
      .select('player_id, player_name, team_id, league_id')
      .eq('league_id', sId);

    // Also fetch all rosters across all seasons for these two teams as secondary fallback
    const { data: allSeasonRosters } = await supabase
      .from('league_rosters')
      .select('player_id, player_name, team_id, league_id')
      .in('team_id', [homeTeamId, awayTeamId]);

    const allPlayerNames = Array.from(
      new Set(
        [
          ...(game?.awaySkaters || []).map((s: any) => s?.name),
          ...(game?.homeSkaters || []).map((s: any) => s?.name),
          ...(game?.awayGoalies || []).map((g: any) => g?.name),
          ...(game?.homeGoalies || []).map((g: any) => g?.name),
          ...(game?.goals || []).flatMap((g: any) => [g?.scorer, g?.assist1, g?.assist2]),
          ...(game?.penalties || []).map((p: any) => p?.player),
        ]
          .map((n) => String(n || '').trim())
          .filter((n) => n && n !== '--')
      )
    );
    const { data: dbPlayerMatches } = allPlayerNames.length > 0
      ? await supabase
          .from('league_player_database')
          .select('player_id, player_name')
          .in('player_name', allPlayerNames)
          .order('player_id', { ascending: false })
      : { data: [] as any[] };

    const getPlayerId = (name: string, teamId: number): number => {
      if (!name || name === '--') return 1;
      const clean = name.trim().toLowerCase();
      const lastName = clean.split(' ').pop() || clean;

      // 1. EXACT match on this specific team in the active season roster
      const exactTeamRoster = seasonRosters?.find(
        r => Number(r.team_id) === Number(teamId) && r.player_name?.trim().toLowerCase() === clean
      );
      if (exactTeamRoster?.player_id) return Number(exactTeamRoster.player_id);

      // 2. PARTIAL / CONTAINS match on this specific team in the active season roster
      const partialTeamRoster = seasonRosters?.find(
        r => Number(r.team_id) === Number(teamId) && (
          r.player_name?.trim().toLowerCase().includes(clean) ||
          clean.includes(r.player_name?.trim().toLowerCase()) ||
          (lastName.length > 2 && r.player_name?.trim().toLowerCase().includes(lastName))
        )
      );
      if (partialTeamRoster?.player_id) return Number(partialTeamRoster.player_id);

      // 3. ANY team in the active season roster (handles player trades / line switches)
      const anySeasonRoster = seasonRosters?.find(
        r => r.player_name?.trim().toLowerCase() === clean ||
             (lastName.length > 2 && r.player_name?.trim().toLowerCase().includes(lastName))
      );
      if (anySeasonRoster?.player_id) return Number(anySeasonRoster.player_id);

      // 4. Historical rosters for this team in any previous season
      const historicalTeamRoster = allSeasonRosters?.find(
        r => Number(r.team_id) === Number(teamId) && (
          r.player_name?.trim().toLowerCase() === clean ||
          (lastName.length > 2 && r.player_name?.trim().toLowerCase().includes(lastName))
        )
      );
      if (historicalTeamRoster?.player_id) return Number(historicalTeamRoster.player_id);

      // 5. Fallback to league_player_database exact match before ever returning 1
      const dbMatch = dbPlayerMatches?.find(
        r => r.player_name?.trim().toLowerCase() === clean
      );
      if (dbMatch?.player_id) return Number(dbMatch.player_id);

      // 6. Default fallback to 1
      return 1;
    };

    // 3. Resolve Game ID (Matching schedule / playoff series or Target Game ID or next available)
    let finalGameId = targetGameId ? Number(targetGameId) : 0;
    let resolvedPlayoffId = playoffId ? Number(playoffId) : 0;
    let finalGameNumber = gameNumber ? Number(gameNumber) : 0;
    let activePlayoffSeries: any = null;

    // Auto-upgrade to Playoffs if an active incomplete playoff series exists between these two teams
    if (!isPlayoffMode && homeTeamId && awayTeamId) {
      const { data: activeSeriesCheck } = await supabase
        .from('league_playoffs')
        .select('*')
        .eq('league_id', sId);
      const hasActivePoMatch = (activeSeriesCheck || []).some((m: any) => {
        if (m.is_complete) return false;
        const mH = Number(m.home_team_id);
        const mA = Number(m.away_team_id);
        return mH !== mA && ((mH === homeTeamId && mA === awayTeamId) || (mH === awayTeamId && mA === homeTeamId));
      });
      if (hasActivePoMatch) {
        isPlayoffMode = true;
      }
    }

    if (isPlayoffMode) {
      // Look up matching playoff series in league_playoffs for these two teams in either Home/Away order
      let { data: seriesMatches } = await supabase
        .from('league_playoffs')
        .select('*')
        .eq('league_id', sId);

      const matchingSeriesList = (seriesMatches || []).filter((m: any) => {
        if (resolvedPlayoffId && Number(m.playoff_id) === resolvedPlayoffId) return true;
        const mH = Number(m.home_team_id);
        const mA = Number(m.away_team_id);
        return (mH === homeTeamId && mA === awayTeamId) || (mH === awayTeamId && mA === homeTeamId);
      });

      // Prefer an incomplete series if multiple rounds exist, or exact playoffId match
      activePlayoffSeries = matchingSeriesList.find((m: any) => resolvedPlayoffId && Number(m.playoff_id) === resolvedPlayoffId)
        || matchingSeriesList.find((m: any) => !m.is_complete)
        || matchingSeriesList[matchingSeriesList.length - 1]
        || null;

      if (!activePlayoffSeries && homeTeamId && awayTeamId) {
        // Auto-create a playoff series in league_playoffs if not pre-seeded yet
        const { data: latestSeries } = await supabase
          .from('league_playoffs')
          .select('playoff_id')
          .order('playoff_id', { ascending: false })
          .limit(1);
        const nextPlayoffId = (latestSeries && latestSeries.length > 0 && latestSeries[0].playoff_id)
          ? Number(latestSeries[0].playoff_id) + 1
          : 1;

        const newSeriesRow = {
          playoff_id: nextPlayoffId,
          league_id: sId,
          round_name: 'Playoffs',
          match_label: `${awayTeamCode} vs ${homeTeamCode}`,
          home_team_id: homeTeamId,
          away_team_id: awayTeamId,
          series_length: 7,
          is_complete: false
        };

        const { data: createdSeries } = await supabase
          .from('league_playoffs')
          .upsert(newSeriesRow, { onConflict: 'playoff_id' })
          .select()
          .single();

        activePlayoffSeries = createdSeries || newSeriesRow;
      }

      resolvedPlayoffId = Number(activePlayoffSeries?.playoff_id || resolvedPlayoffId || 1);
      const seriesLength = Number(activePlayoffSeries?.series_length || 7);
      const winsNeeded = Math.ceil(seriesLength / 2);

      const { data: existingPlayoffGames } = await supabase
        .from('league_playoff_gamestats')
        .select('game_id, game_number, home_team_id, away_team_id, home_score, away_score, total_faceoffs')
        .eq('playoff_id', resolvedPlayoffId)
        .order('game_number', { ascending: true });

      const seriesGames = existingPlayoffGames || [];
      const matchedDuplicatePo = seriesGames.find(
        (g: any) =>
          Number(g.home_team_id) === homeTeamId &&
          Number(g.away_team_id) === awayTeamId &&
          Number(g.home_score ?? -1) === Number(game.homeTeam?.goals ?? -2) &&
          Number(g.away_score ?? -1) === Number(game.awayTeam?.goals ?? -2) &&
          Number(g.total_faceoffs ?? -1) === Number(game.totalFaceoffs ?? -2)
      );
      if (matchedDuplicatePo && !allowOverwrite && !targetGameId) {
        return NextResponse.json({
          error: `Duplicate playoff save state: ${awayTeamCode} @ ${homeTeamCode} (${game.awayTeam?.goals}-${game.homeTeam?.goals}) has already been recorded as Game #${matchedDuplicatePo.game_number} (Game ID #${matchedDuplicatePo.game_id}).`,
          alreadyPlayed: true,
          playedGameIds: [matchedDuplicatePo.game_id]
        }, { status: 409 });
      }
      let team1Wins = 0;
      let team2Wins = 0;
      seriesGames.forEach((g: any) => {
        const hScore = Number(g.home_score || 0);
        const aScore = Number(g.away_score || 0);
        const winnerId = hScore > aScore ? Number(g.home_team_id) : aScore > hScore ? Number(g.away_team_id) : 0;
        if (winnerId === homeTeamId) team1Wins++;
        else if (winnerId === awayTeamId) team2Wins++;
      });

      const isSeriesAlreadyWon = team1Wins >= winsNeeded || team2Wins >= winsNeeded;

      if (isSeriesAlreadyWon && !allowOverwrite && !finalGameNumber) {
        return NextResponse.json({
          error: `Playoff series already completed! (${awayTeamCode} ${team2Wins} - ${team1Wins} ${homeTeamCode} in Best-of-${seriesLength}). Check "Allow Resubmit / Overwrite" or select a specific game number if you want to replace a game.`,
          alreadyPlayed: true,
          playedGameIds: seriesGames.map((g: any) => g.game_id)
        }, { status: 409 });
      }

      if (!finalGameNumber) {
        if (allowOverwrite && seriesGames.length > 0 && isSeriesAlreadyWon) {
          finalGameNumber = Number(seriesGames[seriesGames.length - 1].game_number);
        } else {
          const maxGameNum = seriesGames.reduce((max: number, g: any) => Math.max(max, Number(g.game_number || 0)), 0);
          finalGameNumber = maxGameNum + 1;
        }
      }

      // Check if this specific game_number already exists in this playoff series
      const existingGameForNumber = seriesGames.find((g: any) => Number(g.game_number) === finalGameNumber);
      if (existingGameForNumber && !allowOverwrite && !targetGameId) {
        return NextResponse.json({
          error: `Playoff Game #${finalGameNumber} for this series has already been recorded (Game ID #${existingGameForNumber.game_id}). Enable overwrite or pick the next game in the series.`,
          alreadyPlayed: true,
          playedGameIds: [existingGameForNumber.game_id]
        }, { status: 409 });
      }

      if (!finalGameId) {
        if (existingGameForNumber) {
          finalGameId = Number(existingGameForNumber.game_id);
        } else {
          const { data: latestPlayoffGame } = await supabase
            .from('league_playoff_gamestats')
            .select('game_id')
            .order('game_id', { ascending: false })
            .limit(1);

          finalGameId = (latestPlayoffGame && latestPlayoffGame.length > 0 && latestPlayoffGame[0].game_id)
            ? Number(latestPlayoffGame[0].game_id) + 1
            : 1;
        }
      }
    } else {
      // Regular Season: Check for scheduled games in this season for this matchup
      const { data: scheduledGames } = await supabase
        .from('league_schedule')
        .select('game_id, played, home_team_id, away_team_id')
        .eq('league_id', sId)
        .eq('home_team_id', homeTeamId)
        .eq('away_team_id', awayTeamId)
        .order('game_id', { ascending: true });

      if (!finalGameId) {
        if (scheduledGames && scheduledGames.length > 0) {
          const schedIds = scheduledGames.map(g => g.game_id);
          const { data: playedGames } = await supabase
            .from('league_gamestats')
            .select('game_id, home_team_id, away_team_id, home_score, away_score, total_faceoffs')
            .in('game_id', schedIds);

          const matchedDuplicateReg = (playedGames || []).find(
            (p: any) =>
              Number(p.home_team_id) === homeTeamId &&
              Number(p.away_team_id) === awayTeamId &&
              Number(p.home_score ?? -1) === Number(game.homeTeam?.goals ?? -2) &&
              Number(p.away_score ?? -1) === Number(game.awayTeam?.goals ?? -2) &&
              Number(p.total_faceoffs ?? -1) === Number(game.totalFaceoffs ?? -2)
          );
          if (matchedDuplicateReg && !allowOverwrite) {
            return NextResponse.json({
              error: `Duplicate save state: ${awayTeamCode} @ ${homeTeamCode} (${game.awayTeam?.goals}-${game.homeTeam?.goals}) has already been recorded as Game #${matchedDuplicateReg.game_id}.`,
              alreadyPlayed: true,
              playedGameIds: [matchedDuplicateReg.game_id]
            }, { status: 409 });
          }

          const playedSet = new Set((playedGames || []).map(p => p.game_id));
          const unplayed = scheduledGames.find(g => {
            const rawPlayed = String(g.played || '').trim().toLowerCase();
            const isPlayed = rawPlayed === 'true' || rawPlayed === '1' || rawPlayed === 'y' || rawPlayed === 'yes';
            return !isPlayed && !playedSet.has(g.game_id);
          });

          if (unplayed) {
            finalGameId = Number(unplayed.game_id);
          } else {
            // ALL scheduled games between these teams for this season have ALREADY been played!
            if (!allowOverwrite) {
              return NextResponse.json({
                error: `Matchup already completed! All scheduled regular-season games between ${awayTeamCode} and ${homeTeamCode} for Season ${sId} have already been played (Game #${schedIds.join(', #')}). If this is a Playoff game, switch Game Mode to "Playoffs (Bracket Series)".`,
                alreadyPlayed: true,
                playedGameIds: schedIds
              }, { status: 409 });
            } else {
              // Overwrite allowed: overwrite the last played game
              finalGameId = Number(schedIds[schedIds.length - 1]);
            }
          }
        }
      }

      if (!finalGameId) {
        const { data: latestGame } = await supabase
          .from('league_gamestats')
          .select('game_id')
          .order('game_id', { ascending: false })
          .limit(1);

        finalGameId = (latestGame && latestGame.length > 0 && latestGame[0].game_id)
          ? Number(latestGame[0].game_id) + 1
          : 1;
      }
    }

    // 4. Format game_meta and game_results
    const gameMeta = {
      is_ot: Boolean(game.isOT),
      is_tie: Number(game.homeTeam?.goals) === Number(game.awayTeam?.goals),
      league: getLeagueCode(sId),
      league_mode: isPlayoffMode ? 'Playoffs' : 'Season'
    };

    const gameResults = `${awayTeamCode} ${game.awayTeam?.goals || 0} - ${game.homeTeam?.goals || 0} ${homeTeamCode}`;

    // 5. Format home_stats and away_stats JSON
    const homeStats = {
      home_atk: parseTimeToDayFraction(game.homeTeam?.attackZoneTime),
      home_pen: String(game.homeTeam?.penalties || 0),
      home_pim: String(game.homeTeam?.pim || 0),
      home_goals: String(game.homeTeam?.goals || 0),
      home_shots: String(game.homeTeam?.shots || 0),
      home_pp_opps: String(game.homeTeam?.ppTries || 0),
      home_ot_goals: String(game.homeTeam?.goalsOT || 0),
      home_ot_shots: String(game.homeTeam?.shotsOT || 0),
      home_pp_goals: String(game.homeTeam?.ppGoals || 0),
      home_pp_shots: String(game.homeTeam?.ppShots || 0),
      home_sh_goals: String(game.homeTeam?.shGoals || 0),
      home_1st_goals: String(game.homeTeam?.goalsP1 || 0),
      home_1st_shots: String(game.homeTeam?.shotsP1 || 0),
      home_2nd_goals: String(game.homeTeam?.goalsP2 || 0),
      home_2nd_shots: String(game.homeTeam?.shotsP2 || 0),
      home_3rd_goals: String(game.homeTeam?.goalsP3 || 0),
      home_3rd_shots: String(game.homeTeam?.shotsP3 || 0),
      home_onetimers: String(game.homeTeam?.oneTimerTries || 0),
      home_bodychecks: String(game.homeTeam?.checks || 0),
      home_breakaways: String(game.homeTeam?.breakawayTries || 0),
      home_pp_minutes: parseTimeToDayFraction(game.homeTeam?.ppTime),
      home_faceoff_won: String(game.homeTeam?.faceoffWins || 0),
      home_pass_attempts: String(game.homeTeam?.passTries || 0),
      home_penalty_shots: String(game.homeTeam?.penaltyShotTries || 0),
      home_onetimer_goals: String(game.homeTeam?.oneTimerGoals || 0),
      home_breakaway_goals: String(game.homeTeam?.breakawayGoals || 0),
      home_pass_completions: String(game.homeTeam?.passComps || 0),
      home_penalty_shot_goals: String(game.homeTeam?.penaltyShotGoals || 0)
    };

    const awayStats = {
      away_atk: parseTimeToDayFraction(game.awayTeam?.attackZoneTime),
      away_pen: String(game.awayTeam?.penalties || 0),
      away_pim: String(game.awayTeam?.pim || 0),
      away_goals: String(game.awayTeam?.goals || 0),
      away_shots: String(game.awayTeam?.shots || 0),
      away_pp_opps: String(game.awayTeam?.ppTries || 0),
      away_ot_goals: String(game.awayTeam?.goalsOT || 0),
      away_ot_shots: String(game.awayTeam?.shotsOT || 0),
      away_pp_goals: String(game.awayTeam?.ppGoals || 0),
      away_pp_shots: String(game.awayTeam?.ppShots || 0),
      away_sh_goals: String(game.awayTeam?.shGoals || 0),
      away_1st_goals: String(game.awayTeam?.goalsP1 || 0),
      away_1st_shots: String(game.awayTeam?.shotsP1 || 0),
      away_2nd_goals: String(game.awayTeam?.goalsP2 || 0),
      away_2nd_shots: String(game.awayTeam?.shotsP2 || 0),
      away_3rd_goals: String(game.awayTeam?.goalsP3 || 0),
      away_3rd_shots: String(game.awayTeam?.shotsP3 || 0),
      away_onetimers: String(game.awayTeam?.oneTimerTries || 0),
      away_bodychecks: String(game.awayTeam?.checks || 0),
      away_breakaways: String(game.awayTeam?.breakawayTries || 0),
      away_pp_minutes: parseTimeToDayFraction(game.awayTeam?.ppTime),
      away_faceoff_won: String(game.awayTeam?.faceoffWins || 0),
      away_pass_attempts: String(game.awayTeam?.passTries || 0),
      away_penalty_shots: String(game.awayTeam?.penaltyShotTries || 0),
      away_onetimer_goals: String(game.awayTeam?.oneTimerGoals || 0),
      away_breakaway_goals: String(game.awayTeam?.breakawayGoals || 0),
      away_pass_completions: String(game.awayTeam?.passComps || 0),
      away_penalty_shot_goals: String(game.awayTeam?.penaltyShotGoals || 0)
    };

    const rawGameLength = game.gameLength || '15:00';
    const formattedGameLength = rawGameLength.includes(':') && rawGameLength.split(':').length === 2
      ? `${rawGameLength}:00`
      : rawGameLength;

    // 6. Assemble Row for league_gamestats / league_playoff_gamestats
    const gamestatsTable = isPlayoffMode ? 'league_playoff_gamestats' : 'league_gamestats';
    const gamestatsRow: Record<string, any> = {
      game_id: finalGameId,
      league_id: sId,
      game_meta: gameMeta,
      game_results: gameResults,
      home_team_id: homeTeamId,
      home_coach_id: homeCoachId,
      home_coach: homeCoachName,
      home_score: Number(game.homeTeam?.goals || 0),
      home_stats: homeStats,
      away_team_id: awayTeamId,
      away_coach_id: awayCoachId,
      away_coach: awayCoachName,
      away_score: Number(game.awayTeam?.goals || 0),
      away_stats: awayStats,
      total_faceoffs: Number(game.totalFaceoffs || 0),
      game_length: formattedGameLength
    };

    if (isPlayoffMode) {
      gamestatsRow.playoff_id = resolvedPlayoffId;
      gamestatsRow.game_number = finalGameNumber;
    }

    // 7. Insert into league_gamestats / league_playoff_gamestats (UPSERT to avoid unique collision)
    const { data: insertedGame, error: insertGameErr } = await supabase
      .from(gamestatsTable)
      .upsert(gamestatsRow, { onConflict: 'game_id' })
      .select();

    if (insertGameErr) {
      console.error(`Supabase ${gamestatsTable} insert error:`, insertGameErr);
      return NextResponse.json({
        error: insertGameErr.message,
        details: insertGameErr.details || insertGameErr.hint
      }, { status: 500 });
    }

    // 7b. If Playoff Mode: check if series is now complete, update winner_id, and advance + re-seed next round in league_playoffs
    if (isPlayoffMode && resolvedPlayoffId) {
      try {
        const [{ data: allSeasonSeries }, { data: allSeasonPlayoffGames }] = await Promise.all([
          supabase.from('league_playoffs').select('*').eq('league_id', sId).order('playoff_id', { ascending: true }),
          supabase.from('league_playoff_gamestats').select('playoff_id, game_number, home_team_id, away_team_id, home_score, away_score').eq('league_id', sId)
        ]);

        const seriesList = allSeasonSeries || [];
        const pGamesList = allSeasonPlayoffGames || [];

        const normLbl = (str?: string | null) => (str || '').replace(/[\s\-_]+/g, '').toLowerCase();

        const evaluateSeriesWinner = (seriesRow: any): { winnerId: number; winnerSeed: number } | null => {
          if (!seriesRow) return null;
          const pId = Number(seriesRow.playoff_id ?? seriesRow.id);
          const sLen = Number(seriesRow.series_length || 7);
          const needed = Math.ceil(sLen / 2);
          const hId = Number(seriesRow.home_team_id);
          const aId = Number(seriesRow.away_team_id);
          if (!hId || !aId) return null;

          let hWins = 0;
          let aWins = 0;
          pGamesList
            .filter((g: any) => Number(g.playoff_id) === pId)
            .forEach((g: any) => {
              const hs = Number(g.home_score ?? 0);
              const as = Number(g.away_score ?? 0);
              const wTeam = hs > as ? Number(g.home_team_id) : as > hs ? Number(g.away_team_id) : 0;
              if (wTeam === hId) hWins++;
              else if (wTeam === aId) aWins++;
            });

          if (hWins >= needed) {
            return { winnerId: hId, winnerSeed: Number(seriesRow.home_team_seed || 99) };
          }
          if (aWins >= needed) {
            return { winnerId: aId, winnerSeed: Number(seriesRow.away_team_seed || 99) };
          }
          return null;
        };

        const currentSeriesRow = seriesList.find((m: any) => Number(m.playoff_id) === Number(resolvedPlayoffId));
        const currentOutcome = evaluateSeriesWinner(currentSeriesRow);
        if (currentOutcome && Number(currentSeriesRow?.winner_id) !== currentOutcome.winnerId) {
          await supabase
            .from('league_playoffs')
            .update({ winner_id: currentOutcome.winnerId })
            .eq('playoff_id', resolvedPlayoffId);
          currentSeriesRow.winner_id = currentOutcome.winnerId;
        }

        const upsertNextRoundMatchup = async (
          label: string,
          topWinner: { winnerId: number; winnerSeed: number } | null,
          botWinner: { winnerId: number; winnerSeed: number } | null
        ) => {
          if (!topWinner && !botWinner) return;
          const targetNorm = normLbl(label);
          const existingTarget = seriesList.find(
            (m: any) => normLbl(m.match_label) === targetNorm || normLbl(m.round_name) === targetNorm
          );

          if (existingTarget) {
            const existingPId = Number(existingTarget.playoff_id);
            const hasGamesAlready = pGamesList.some((g: any) => Number(g.playoff_id) === existingPId);
            if (!hasGamesAlready) {
              const updates: Record<string, any> = {};
              if (topWinner && botWinner) {
                updates.home_team_id = topWinner.winnerId;
                updates.home_team_seed = topWinner.winnerSeed !== 99 ? topWinner.winnerSeed : null;
                updates.away_team_id = botWinner.winnerId;
                updates.away_team_seed = botWinner.winnerSeed !== 99 ? botWinner.winnerSeed : null;
              } else if (topWinner) {
                updates.home_team_id = topWinner.winnerId;
                updates.home_team_seed = topWinner.winnerSeed !== 99 ? topWinner.winnerSeed : null;
                updates.away_team_id = null;
                updates.away_team_seed = null;
              } else if (botWinner) {
                updates.home_team_id = botWinner.winnerId;
                updates.home_team_seed = botWinner.winnerSeed !== 99 ? botWinner.winnerSeed : null;
                updates.away_team_id = null;
                updates.away_team_seed = null;
              }
              if (Object.keys(updates).length > 0) {
                await supabase.from('league_playoffs').update(updates).eq('playoff_id', existingPId);
              }
            }
          } else if (topWinner && botWinner) {
            const { data: latestRow } = await supabase
              .from('league_playoffs')
              .select('playoff_id')
              .order('playoff_id', { ascending: false })
              .limit(1);
            const nextId = (latestRow && latestRow.length > 0 && latestRow[0].playoff_id)
              ? Number(latestRow[0].playoff_id) + 1
              : 1;

            const newMatchup: Record<string, any> = {
              playoff_id: nextId,
              league_id: sId,
              round_name: label,
              match_label: label,
              home_team_id: topWinner.winnerId,
              away_team_id: botWinner.winnerId,
              series_length: 7
            };
            if (topWinner.winnerSeed !== 99) newMatchup.home_team_seed = topWinner.winnerSeed;
            if (botWinner.winnerSeed !== 99) newMatchup.away_team_seed = botWinner.winnerSeed;
            await supabase.from('league_playoffs').upsert(newMatchup, { onConflict: 'playoff_id' });
          }
        };

        const findSeriesByLabel = (lbl: string) =>
          seriesList.find((m: any) => normLbl(m.match_label) === normLbl(lbl) || normLbl(m.round_name) === normLbl(lbl));

        const advancePairDb = async (targetLbl: string, topLbl: string, botLbl: string) => {
          const wTop = evaluateSeriesWinner(findSeriesByLabel(topLbl));
          const wBot = evaluateSeriesWinner(findSeriesByLabel(botLbl));
          if (!wTop && !wBot) return;
          if (wTop && wBot) {
            const ordered = [wTop, wBot].sort((a, b) => a.winnerSeed - b.winnerSeed);
            await upsertNextRoundMatchup(targetLbl, ordered[0], ordered[1]);
          } else if (wTop) {
            await upsertNextRoundMatchup(targetLbl, wTop, null);
          } else if (wBot) {
            await upsertNextRoundMatchup(targetLbl, null, wBot);
          }
        };

        await advancePairDb('Semi Finals 1', 'Quarter Finals 1', 'Quarter Finals 2');
        await advancePairDb('Semi Finals 2', 'Quarter Finals 3', 'Quarter Finals 4');
        await advancePairDb('Semi Finals 3', 'Quarter Finals 5', 'Quarter Finals 6');
        await advancePairDb('Semi Finals 4', 'Quarter Finals 7', 'Quarter Finals 8');
        await advancePairDb('Conference Finals 1', 'Semi Finals 1', 'Semi Finals 2');
        await advancePairDb('Conference Finals 2', 'Semi Finals 3', 'Semi Finals 4');
        await advancePairDb('Finals', 'Conference Finals 1', 'Conference Finals 2');
      } catch (advErr) {
        console.warn('Non-fatal error advancing playoff bracket round:', advErr);
      }
    }

    // 8. Assemble Rows for league_player_stats_master
    // Determine Game Winning Goal (GWG) and Overtime Goal (OTG)
    const homeGoals = Number(game.homeTeam?.goals || 0);
    const awayGoals = Number(game.awayTeam?.goals || 0);
    const isHomeWin = homeGoals > awayGoals;
    const isAwayWin = awayGoals > homeGoals;

    let gwgScorerName: string | null = null;
    let otgScorerName: string | null = null;

    if (isHomeWin) {
      const homeScoringGoals = (game.goals || []).filter((g: any) => g.side === 'Home');
      if (homeScoringGoals[awayGoals]) {
        gwgScorerName = homeScoringGoals[awayGoals].scorer;
      }
    } else if (isAwayWin) {
      const awayScoringGoals = (game.goals || []).filter((g: any) => g.side === 'Away');
      if (awayScoringGoals[homeGoals]) {
        gwgScorerName = awayScoringGoals[homeGoals].scorer;
      }
    }

    if (game.isOT && (isHomeWin || isAwayWin)) {
      const lastGoal = (game.goals || [])[game.goals?.length - 1];
      if (lastGoal && Number(lastGoal.period) >= 4) {
        otgScorerName = lastGoal.scorer;
      }
    }

    const parseToiSeconds = (toiVal: any): number => {
      if (typeof toiVal === 'number') return isNaN(toiVal) ? 0 : toiVal;
      if (typeof toiVal === 'string') {
        const trimmed = toiVal.trim();
        if (!trimmed || trimmed === '-' || trimmed === '--' || trimmed === '0:00' || trimmed === '00:00') return 0;
        if (trimmed.includes(':')) {
          const parts = trimmed.split(':').map(Number);
          if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
          return (parts[0] || 0) * 60 + (parts[1] || 0);
        }
        const num = parseFloat(trimmed);
        return isNaN(num) ? 0 : num;
      }
      return 0;
    };

    const hasSkaterPlayed = (s: any): boolean => {
      if (!s) return false;
      const name = String(s.name || s.player || s.player_name || '').trim();
      if (!name || name === '--') return false;
      const toiSec = parseToiSeconds(s.toiSeconds ?? s.toi_seconds ?? s.toi);
      const goals = Number(s.goals ?? s.g) || 0;
      const assists = Number(s.assists ?? s.a) || 0;
      const points = Number(s.points ?? s.pts) || 0;
      const shots = Number(s.sog ?? s.shots) || 0;
      const checks = Number(s.checks ?? s.chk) || 0;
      const pim = Number(s.pim) || 0;
      const ppp = Number(s.ppp ?? s.pp_points) || 0;
      const shp = Number(s.shp ?? s.sh_points) || 0;
      return toiSec > 0 || goals > 0 || assists > 0 || points > 0 || shots > 0 || checks > 0 || pim > 0 || ppp > 0 || shp > 0;
    };

    const hasGoaliePlayed = (g: any): boolean => {
      if (!g) return false;
      const name = String(g.name || g.goalie || g.player || g.player_name || '').trim();
      if (!name || name === '--') return false;
      const toiSec = parseToiSeconds(g.toiSeconds ?? g.toi_seconds ?? g.toi);
      const shots = Number(g.shots ?? g.shots_against ?? g.sog) || 0;
      const saves = Number(g.saves ?? g.sv) || 0;
      const ga = Number(g.ga ?? g.goals_against) || 0;
      const goals = Number(g.goals ?? g.g) || 0;
      const assists = Number(g.assists ?? g.a) || 0;
      const hasDecision = Boolean(g.w) || Boolean(g.l) || Boolean(g.t) || Boolean(g.otl);
      return toiSec > 0 || shots > 0 || saves > 0 || ga > 0 || hasDecision || goals > 0 || assists > 0;
    };

    const playerStatsRows: any[] = [];

    // Away Skaters
    (game.awaySkaters || []).forEach((s: any) => {
      if (!hasSkaterPlayed(s)) return;
      const sName = String(s.name || s.player || s.player_name || '').trim();
      const ppg = (game.goals || []).filter((g: any) => g.scorer === sName && g.type?.startsWith('PP')).length;
      const shg = (game.goals || []).filter((g: any) => g.scorer === sName && g.type?.startsWith('SH')).length;
      const goals = Number(s.goals ?? s.g) || 0;
      const assists = Number(s.assists ?? s.a) || 0;
      const shots = Number(s.sog ?? s.shots) || 0;
      const checks = Number(s.checks ?? s.chk) || 0;
      const pim = Number(s.pim) || 0;
      const ppp = Number(s.ppp ?? s.pp_points) || 0;
      const shp = Number(s.shp ?? s.sh_points) || 0;
      const evg = Math.max(0, goals - ppg - shg);
      const isGWG = gwgScorerName && sName.toLowerCase() === gwgScorerName.trim().toLowerCase() ? 1 : 0;
      const isOTG = otgScorerName && sName.toLowerCase() === otgScorerName.trim().toLowerCase() ? 1 : 0;

      playerStatsRows.push({
        game_id: finalGameId,
        league_id: sId,
        team_id: awayTeamId,
        player_id: getPlayerId(sName, awayTeamId),
        pos_played: s.pos || 'F',
        goals,
        assists,
        shots,
        checks,
        pim,
        pp_points: ppp,
        sh_points: shp,
        evg,
        gwg: isGWG,
        otg: isOTG,
        toi: parseToiSeconds(s.toiSeconds ?? s.toi_seconds ?? s.toi),
        saves: 0,
        shots_against: 0,
        goals_against: 0,
        is_win: false,
        is_loss: false,
        is_tie: false,
        is_otl: false
      });
    });

    // Home Skaters
    (game.homeSkaters || []).forEach((s: any) => {
      if (!hasSkaterPlayed(s)) return;
      const sName = String(s.name || s.player || s.player_name || '').trim();
      const ppg = (game.goals || []).filter((g: any) => g.scorer === sName && g.type?.startsWith('PP')).length;
      const shg = (game.goals || []).filter((g: any) => g.scorer === sName && g.type?.startsWith('SH')).length;
      const goals = Number(s.goals ?? s.g) || 0;
      const assists = Number(s.assists ?? s.a) || 0;
      const shots = Number(s.sog ?? s.shots) || 0;
      const checks = Number(s.checks ?? s.chk) || 0;
      const pim = Number(s.pim) || 0;
      const ppp = Number(s.ppp ?? s.pp_points) || 0;
      const shp = Number(s.shp ?? s.sh_points) || 0;
      const evg = Math.max(0, goals - ppg - shg);
      const isGWG = gwgScorerName && sName.toLowerCase() === gwgScorerName.trim().toLowerCase() ? 1 : 0;
      const isOTG = otgScorerName && sName.toLowerCase() === otgScorerName.trim().toLowerCase() ? 1 : 0;

      playerStatsRows.push({
        game_id: finalGameId,
        league_id: sId,
        team_id: homeTeamId,
        player_id: getPlayerId(sName, homeTeamId),
        pos_played: s.pos || 'F',
        goals,
        assists,
        shots,
        checks,
        pim,
        pp_points: ppp,
        sh_points: shp,
        evg,
        gwg: isGWG,
        otg: isOTG,
        toi: parseToiSeconds(s.toiSeconds ?? s.toi_seconds ?? s.toi),
        saves: 0,
        shots_against: 0,
        goals_against: 0,
        is_win: false,
        is_loss: false,
        is_tie: false,
        is_otl: false
      });
    });

    // Away Goalies
    (game.awayGoalies || []).forEach((g: any) => {
      if (!hasGoaliePlayed(g)) return;
      const gName = String(g.name || g.goalie || g.player || g.player_name || '').trim();
      playerStatsRows.push({
        game_id: finalGameId,
        league_id: sId,
        team_id: awayTeamId,
        player_id: getPlayerId(gName, awayTeamId),
        pos_played: 'G',
        goals: Number(g.goals ?? g.g) || 0,
        assists: Number(g.assists ?? g.a) || 0,
        shots: 0,
        checks: 0,
        pim: 0,
        pp_points: 0,
        sh_points: 0,
        evg: 0,
        gwg: 0,
        otg: 0,
        toi: parseToiSeconds(g.toiSeconds ?? g.toi_seconds ?? g.toi),
        saves: Number(g.saves ?? g.sv) || 0,
        shots_against: Number(g.shots ?? g.shots_against ?? g.sog) || 0,
        goals_against: Number(g.ga ?? g.goals_against) || 0,
        is_win: Boolean(g.w),
        is_loss: Boolean(g.l),
        is_tie: Boolean(g.t),
        is_otl: Boolean(g.otl)
      });
    });

    // Home Goalies
    (game.homeGoalies || []).forEach((g: any) => {
      if (!hasGoaliePlayed(g)) return;
      const gName = String(g.name || g.goalie || g.player || g.player_name || '').trim();
      playerStatsRows.push({
        game_id: finalGameId,
        league_id: sId,
        team_id: homeTeamId,
        player_id: getPlayerId(gName, homeTeamId),
        pos_played: 'G',
        goals: Number(g.goals ?? g.g) || 0,
        assists: Number(g.assists ?? g.a) || 0,
        shots: 0,
        checks: 0,
        pim: 0,
        pp_points: 0,
        sh_points: 0,
        evg: 0,
        gwg: 0,
        otg: 0,
        toi: parseToiSeconds(g.toiSeconds ?? g.toi_seconds ?? g.toi),
        saves: Number(g.saves ?? g.sv) || 0,
        shots_against: Number(g.shots ?? g.shots_against ?? g.sog) || 0,
        goals_against: Number(g.ga ?? g.goals_against) || 0,
        is_win: Boolean(g.w),
        is_loss: Boolean(g.l),
        is_tie: Boolean(g.t),
        is_otl: Boolean(g.otl)
      });
    });

    // Clean existing rows for this game and insert new player stats
    const playerStatsTable = isPlayoffMode ? 'league_playoff_player_stats_master' : 'league_player_stats_master';
    await supabase.from(playerStatsTable).delete().eq('game_id', finalGameId);
    const { error: insertPlayerErr } = await supabase
      .from(playerStatsTable)
      .insert(playerStatsRows);

    if (insertPlayerErr) {
      console.error(`Error inserting ${playerStatsTable}:`, insertPlayerErr);
    }

    // 9. Assemble Rows for league_scoring / league_playoff_scoring (matching exact schema with time, team, scorer, assist1, assist2, way)
    const scoringRows = (game.goals || []).map((g: any) => {
      const gTeamId = g.side === 'Home' ? homeTeamId : awayTeamId;
      const gTeamCode = g.side === 'Home' ? homeTeamCode : awayTeamCode;

      const scorerId = getPlayerId(g.scorer, gTeamId);
      const a1Valid = g.assist1 && g.assist1 !== '--';
      const a2Valid = g.assist2 && g.assist2 !== '--';

      const a1Id = a1Valid ? (getPlayerId(g.assist1, gTeamId) || null) : null;
      const a2Id = a2Valid ? (getPlayerId(g.assist2, gTeamId) || null) : null;

      return {
        game_id: finalGameId,
        league_id: sId,
        period: Number(g.period),
        time: String(g.time),
        team_id: gTeamId,
        team: gTeamCode,
        scorer_id: scorerId,
        scorer: String(g.scorer),
        assist1_id: a1Id,
        assist1: a1Valid ? String(g.assist1) : null,
        assist2_id: a2Id,
        assist2: a2Valid ? String(g.assist2) : null,
        way: String(g.type || 'EV')
      };
    });

    const scoringTable = isPlayoffMode ? 'league_playoff_scoring' : 'league_scoring';
    await supabase.from(scoringTable).delete().eq('game_id', finalGameId);
    let insertScoringErr: any = null;
    if (scoringRows.length > 0) {
      const res = await supabase
        .from(scoringTable)
        .insert(scoringRows);
      insertScoringErr = res.error;

      if (insertScoringErr) {
        console.error(`Error inserting ${scoringTable}:`, insertScoringErr);
      }
    }

    // 10. Assemble Rows for league_penalties / league_playoff_penalties (matching exact schema with period, time, team_id, team, player_id, player, penalty_type)
    const penaltyRows = (game.penalties || []).map((p: any) => {
      const pTeamId = p.side === 'Home' ? homeTeamId : awayTeamId;
      const pTeamCode = p.side === 'Home' ? homeTeamCode : awayTeamCode;
      const playerId = getPlayerId(p.player, pTeamId);
      return {
        game_id: finalGameId,
        league_id: sId,
        period: Number(p.period),
        time: String(p.time),
        team_id: pTeamId,
        team: pTeamCode,
        player_id: playerId,
        player: String(p.player),
        penalty_type: String(p.type)
      };
    });

    const penaltiesTable = isPlayoffMode ? 'league_playoff_penalties' : 'league_penalties';
    await supabase.from(penaltiesTable).delete().eq('game_id', finalGameId);
    let insertPenErr: any = null;
    if (penaltyRows.length > 0) {
      const res = await supabase
        .from(penaltiesTable)
        .insert(penaltyRows);
      insertPenErr = res.error;

      if (insertPenErr) {
        console.error(`Error inserting ${penaltiesTable}:`, insertPenErr);
      }
    }

    let scheduleUpdateSuccess = false;
    let scheduleUpdateErr: any = null;
    let standingsResult: { success: boolean; updatedRows?: number; error?: string } = { success: true, updatedRows: 0 };
    let playoffSeriesSummary: string | null = null;

    if (isPlayoffMode) {
      // 11 (Playoffs). Recompute series wins from league_playoff_gamestats and update league_playoffs
      const { data: updatedSeriesGames } = await supabase
        .from('league_playoff_gamestats')
        .select('game_id, game_number, home_team_id, away_team_id, home_score, away_score')
        .eq('playoff_id', resolvedPlayoffId)
        .order('game_number', { ascending: true });

      const sHomeId = Number(activePlayoffSeries?.home_team_id || homeTeamId);
      const sAwayId = Number(activePlayoffSeries?.away_team_id || awayTeamId);
      const sLength = Number(activePlayoffSeries?.series_length || 7);
      const winsNeeded = Math.ceil(sLength / 2);

      let sHomeWins = 0;
      let sAwayWins = 0;
      (updatedSeriesGames || []).forEach((g: any) => {
        const hScore = Number(g.home_score || 0);
        const aScore = Number(g.away_score || 0);
        const gWinner = hScore > aScore ? Number(g.home_team_id) : aScore > hScore ? Number(g.away_team_id) : 0;
        if (gWinner === sHomeId) sHomeWins++;
        else if (gWinner === sAwayId) sAwayWins++;
      });

      const seriesWinnerId = sHomeWins >= winsNeeded
        ? sHomeId
        : sAwayWins >= winsNeeded
        ? sAwayId
        : null;
      const isNowComplete = Boolean(seriesWinnerId);

      const { error: poErr } = await supabase
        .from('league_playoffs')
        .update({
          is_complete: isNowComplete,
          winner_id: seriesWinnerId
        })
        .eq('playoff_id', resolvedPlayoffId);

      if (poErr) {
        scheduleUpdateErr = poErr;
      } else {
        scheduleUpdateSuccess = true;
      }

      playoffSeriesSummary = `Playoff Series #${resolvedPlayoffId} (${activePlayoffSeries?.round_name || 'Playoffs'} • Game #${finalGameNumber}): Series Wins ${sHomeWins}-${sAwayWins}${isNowComplete ? ' [SERIES COMPLETE]' : ''}`;
    } else {
      // 11 (Regular Season). Update league_schedule to mark this game as played (played: true)
      const schedUpdateRes = await supabase
        .from('league_schedule')
        .update({
          played: true
        })
        .eq('game_id', finalGameId);

      if (schedUpdateRes.error) {
        console.error('Error updating league_schedule by game_id:', schedUpdateRes.error);
        scheduleUpdateErr = schedUpdateRes.error;

        // Fallback: try updating with string 'true' or string game_id
        const fallbackRes = await supabase
          .from('league_schedule')
          .update({
            played: 'true' as any
          })
          .eq('game_id', String(finalGameId));

        if (!fallbackRes.error) {
          scheduleUpdateSuccess = true;
          scheduleUpdateErr = null;
        }
      } else {
        scheduleUpdateSuccess = true;
      }

      if (homeTeamId && awayTeamId) {
        await supabase
          .from('league_schedule')
          .update({
            played: true
          })
          .eq('league_id', sId)
          .eq('home_team_id', homeTeamId)
          .eq('away_team_id', awayTeamId)
          .eq('game_id', finalGameId);
      }

      // 12. Recalculate and synchronize league_standings for this active season
      standingsResult = await recalculateAndSaveSeasonStandings(sId);
    }

    // 13. Automatically broadcast rich Boxscore to Discord server
    let discordSent = false;
    try {
      await sendDiscordBoxscore({
        game,
        seasonId: sId,
        gameId: finalGameId,
        homeTeam: homeTeam || { team_name: homeTeamCode, abbreviation: homeTeamCode },
        awayTeam: awayTeam || { team_name: awayTeamCode, abbreviation: awayTeamCode },
        homeCoachName,
        awayCoachName,
        isPlayoffMode
      });
      discordSent = true;
    } catch (discErr) {
      console.warn("Could not post boxscore to Discord:", discErr);
    }

    // 14. Forward W-League game data to Partner Coach's Supabase Webhook (W18, W19+, skipping Original 6)
    let partnerSyncResult: { synced: boolean; skipped?: boolean; status?: number; error?: string; response?: any } = {
      synced: false,
      skipped: true
    };
    try {
      partnerSyncResult = await forwardGameToPartnerWebhook({
        game,
        seasonId: sId,
        homeTeamCode,
        awayTeamCode,
        homeTeamId,
        awayTeamId,
        homeCoachName,
        awayCoachName,
        isPlayoffMode,
        activePlayoffSeries
      });
    } catch (partnerErr: any) {
      console.warn("Non-fatal error forwarding to partner webhook:", partnerErr);
      partnerSyncResult = { synced: false, error: partnerErr.message || String(partnerErr) };
    }

    // 15. Push raw game, scoring, penalty, and player stats to Google Sheets (non-blocking if GOOGLE_SHEETS_WEBHOOK_URL is set)
    try {
      await pushGameToGoogleSheets({
        game,
        seasonId: sId,
        gameId: finalGameId,
        homeTeamCode,
        awayTeamCode,
        isPlayoffMode
      });
    } catch (gsErr) {
      console.warn("Non-fatal error pushing game to Google Sheets:", gsErr);
    }

    const tableErrors: Record<string, string> = {};
    if (insertPlayerErr) tableErrors[playerStatsTable] = insertPlayerErr.message || JSON.stringify(insertPlayerErr);
    if (insertScoringErr) tableErrors[scoringTable] = insertScoringErr.message || JSON.stringify(insertScoringErr);
    if (insertPenErr) tableErrors[penaltiesTable] = insertPenErr.message || JSON.stringify(insertPenErr);
    if (scheduleUpdateErr) tableErrors[isPlayoffMode ? 'league_playoffs' : 'league_schedule'] = scheduleUpdateErr.message || JSON.stringify(scheduleUpdateErr);
    if (!isPlayoffMode && !standingsResult.success) tableErrors['league_standings'] = standingsResult.error || 'Failed updating standings';

    return NextResponse.json({
      success: true,
      gameId: finalGameId,
      gameMode: isPlayoffMode ? 'Playoffs' : 'Season',
      playoffId: isPlayoffMode ? resolvedPlayoffId : undefined,
      gameNumber: isPlayoffMode ? finalGameNumber : undefined,
      message: isPlayoffMode
        ? `Playoff Game #${finalGameId} (${gameResults}) • ${playoffSeriesSummary} saved to Supabase!`
        : `Game #${finalGameId} (${gameResults}) saved to Supabase!`,
      details: {
        gamestats: true,
        scheduleUpdated: !scheduleUpdateErr,
        standingsUpdated: isPlayoffMode ? true : standingsResult.success,
        standingsTeamsUpdated: isPlayoffMode ? 0 : (standingsResult.updatedRows || 0),
        playerStatsInserted: !insertPlayerErr,
        playerRows: playerStatsRows.length,
        scoringInserted: !insertScoringErr,
        scoringRows: scoringRows.length,
        penaltiesInserted: !insertPenErr,
        penaltyRows: penaltyRows.length,
        discordBroadcast: discordSent,
        partnerWebhookSynced: partnerSyncResult.synced,
        partnerWebhookSkipped: partnerSyncResult.skipped,
        partnerWebhookError: partnerSyncResult.error,
        playoffSeriesSummary: playoffSeriesSummary || undefined,
        tableErrors: Object.keys(tableErrors).length > 0 ? tableErrors : undefined
      },
      insertedRow: insertedGame?.[0] || gamestatsRow
    });
  } catch (error: any) {
    console.error('Error saving game to Supabase:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to save game to Supabase' },
      { status: 500 }
    );
  }
}

async function recalculateAndSaveSeasonStandings(sId: number): Promise<{ success: boolean; updatedRows?: number; error?: string }> {
  try {
    // 1. Fetch all schedule fixtures for this season
    const { data: scheduleData, error: schedErr } = await supabase
      .from('league_schedule')
      .select('game_id, home_team_id, away_team_id, played, league_id')
      .eq('league_id', sId)
      .order('game_id', { ascending: true });

    if (schedErr) {
      console.error('recalculateAndSaveSeasonStandings schedule query error:', schedErr);
      return { success: false, error: schedErr.message };
    }

    // 2. Fetch all gamestats results for this season
    const { data: statsData, error: statsErr } = await supabase
      .from('league_gamestats')
      .select('game_id, home_score, away_score, game_meta, league_id, home_team_id, away_team_id')
      .eq('league_id', sId);

    if (statsErr) {
      console.error('recalculateAndSaveSeasonStandings gamestats query error:', statsErr);
      return { success: false, error: statsErr.message };
    }

    // 3. Fetch team metadata and current standings to preserve division/conference/clinch/champion flags
    const [teamsRes, existingStandingsRes] = await Promise.all([
      supabase.from('league_teams').select('team_id, team_name, abbreviation, conference, division, league_id'),
      supabase.from('league_standings').select('*').eq('season_id', sId)
    ]);

    const existingMap = new Map<number, any>();
    (existingStandingsRes.data || []).forEach((row: any) => {
      existingMap.set(Number(row.team_id), row);
    });

    const teamMetaMap = new Map<number, any>();
    (teamsRes.data || []).forEach((t: any) => {
      teamMetaMap.set(Number(t.team_id), t);
    });

    // 4. Identify all participating teams in this season
    const activeTeamIds = new Set<number>();
    (teamsRes.data || []).forEach((t: any) => {
      if (Number(t.league_id) === sId) {
        activeTeamIds.add(Number(t.team_id));
      }
    });

    (scheduleData || []).forEach((g: any) => {
      const h = Number(g.home_team_id);
      const a = Number(g.away_team_id);
      if (h && h !== 999 && h !== 0 && h !== 68) activeTeamIds.add(h);
      if (a && a !== 999 && a !== 0 && a !== 68) activeTeamIds.add(a);
    });

    (statsData || []).forEach((s: any) => {
      const h = Number(s.home_team_id);
      const a = Number(s.away_team_id);
      if (h && h !== 999 && h !== 0 && h !== 68) activeTeamIds.add(h);
      if (a && a !== 999 && a !== 0 && a !== 68) activeTeamIds.add(a);
    });

    // 5. Initialize team records accumulator
    const teamMap: Record<number, any> = {};
    activeTeamIds.forEach((tId: number) => {
      const existing = existingMap.get(tId);
      const teamInfo = teamMetaMap.get(tId);
      teamMap[tId] = {
        season_id: sId,
        team_id: tId,
        gp: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        pts: 0,
        gf: 0,
        ga: 0,
        otWins: 0,
        otLosses: 0,
        homeWins: 0,
        homeLosses: 0,
        homeTies: 0,
        awayWins: 0,
        awayLosses: 0,
        awayTies: 0,
        history: [] as string[],
        conference: existing?.conference?.trim() || teamInfo?.conference?.trim() || null,
        division: existing?.division?.trim() || teamInfo?.division?.trim() || null,
        clinch: existing?.clinch || null,
        is_champion: existing?.is_champion || false
      };
    });

    // 6. Aggregate played games
    const resolveTeamKey = (id: any): number | null => {
      const num = Number(id);
      if (!num || num === 999 || num === 0 || num === 68) return null;
      if (teamMap[num]) return num;

      const matchTeam = (teamsRes.data || []).find((t: any) => 
        Number(t.team_id) === num || 
        Number(t.coach_id) === num
      );

      if (matchTeam) {
        const seasonMatch = (teamsRes.data || []).find((t: any) => 
          Number(t.league_id) === sId && 
          (
            (t.abbreviation && t.abbreviation.trim().toUpperCase() === (matchTeam.abbreviation || '').trim().toUpperCase()) ||
            (t.team_name && t.team_name.trim().toUpperCase() === (matchTeam.team_name || '').trim().toUpperCase()) ||
            (Number(t.coach_id) > 0 && Number(t.coach_id) === Number(matchTeam.coach_id))
          )
        );

        if (seasonMatch && teamMap[Number(seasonMatch.team_id)]) {
          return Number(seasonMatch.team_id);
        }
      }

      const tInfo = matchTeam || (teamsRes.data || []).find((t: any) => Number(t.team_id) === num);
      teamMap[num] = {
        season_id: sId,
        team_id: num,
        gp: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        pts: 0,
        gf: 0,
        ga: 0,
        otWins: 0,
        otLosses: 0,
        homeWins: 0,
        homeLosses: 0,
        homeTies: 0,
        awayWins: 0,
        awayLosses: 0,
        awayTies: 0,
        history: [] as string[],
        conference: tInfo?.conference?.trim() || null,
        division: tInfo?.division?.trim() || null,
        clinch: null,
        is_champion: false
      };
      return num;
    };

    const processGameResult = (rawHId: any, rawAId: any, homeScore: number, awayScore: number, gameMeta: any) => {
      const hId = resolveTeamKey(rawHId);
      const aId = resolveTeamKey(rawAId);

      if (!hId || !aId || hId === aId) return;
      if (!teamMap[hId] || !teamMap[aId]) return;

      let isOT = false;
      let isTie = false;

      if (gameMeta) {
        try {
          const meta = typeof gameMeta === 'string' ? JSON.parse(gameMeta) : gameMeta;
          isOT = meta.is_ot === true || meta.is_ot === 'true' || meta.is_ot === 1 || meta.is_ot === '1';
          isTie = meta.is_tie === true || meta.is_tie === 'true' || meta.is_tie === 1 || meta.is_tie === '1';
        } catch {
          const lowStr = String(gameMeta || '').toLowerCase();
          isOT = lowStr.includes('"is_ot":true') || lowStr.includes('"is_ot":"true"') || lowStr.includes('"is_ot":1');
          isTie = lowStr.includes('"is_tie":true') || lowStr.includes('"is_tie":"true"') || lowStr.includes('"is_tie":1');
        }
      }

      if (homeScore === awayScore && !isOT) {
        isTie = true;
      }

      teamMap[hId].gp += 1;
      teamMap[aId].gp += 1;
      teamMap[hId].gf += homeScore;
      teamMap[hId].ga += awayScore;
      teamMap[aId].gf += awayScore;
      teamMap[aId].ga += homeScore;

      if (isTie) {
        teamMap[hId].ties += 1;
        teamMap[hId].homeTies += 1;
        teamMap[hId].pts += 1;
        teamMap[hId].history.push('T');

        teamMap[aId].ties += 1;
        teamMap[aId].awayTies += 1;
        teamMap[aId].pts += 1;
        teamMap[aId].history.push('T');
      } else if (homeScore > awayScore) {
        // Home Team Wins
        teamMap[hId].wins += 1;
        teamMap[hId].homeWins += 1;
        teamMap[hId].pts += 2;
        teamMap[hId].history.push('W');

        if (isOT) {
          teamMap[hId].otWins += 1;
          // Away Team loses in OT: gets 1 point, 0 regulation losses, increment OTL
          teamMap[aId].otLosses += 1;
          teamMap[aId].pts += 1;
          teamMap[aId].history.push('OTL');
        } else {
          // Away Team loses in Regulation: increment regulation losses (L)
          teamMap[aId].losses += 1;
          teamMap[aId].awayLosses += 1;
          teamMap[aId].history.push('L');
        }
      } else if (awayScore > homeScore) {
        // Away Team Wins
        teamMap[aId].wins += 1;
        teamMap[aId].awayWins += 1;
        teamMap[aId].pts += 2;
        teamMap[aId].history.push('W');

        if (isOT) {
          teamMap[aId].otWins += 1;
          // Home Team loses in OT: gets 1 point, 0 regulation losses, increment OTL
          teamMap[hId].otLosses += 1;
          teamMap[hId].pts += 1;
          teamMap[hId].history.push('OTL');
        } else {
          // Home Team loses in Regulation: increment regulation losses (L)
          teamMap[hId].losses += 1;
          teamMap[hId].homeLosses += 1;
          teamMap[hId].history.push('L');
        }
      }
    };

    // Process all games in league_gamestats
    const processedStatsGameIds = new Set<string>();
    (statsData || []).forEach((stats: any) => {
      const gIdStr = String(stats.game_id).trim();
      processedStatsGameIds.add(gIdStr);

      const homeScore = Number(stats.home_score) || 0;
      const awayScore = Number(stats.away_score) || 0;
      processGameResult(stats.home_team_id, stats.away_team_id, homeScore, awayScore, stats.game_meta);
    });

    // Also process any schedule fixtures marked played
    (scheduleData || []).forEach((game: any) => {
      const gIdStr = String(game.game_id).trim();
      const rawPlayed = String(game.played || '').trim().toLowerCase();
      const isPlayed = rawPlayed === 'true' || rawPlayed === '1' || rawPlayed === 'y';

      if (isPlayed && !processedStatsGameIds.has(gIdStr) && (game as any).game_meta) {
        const homeScore = Number((game as any).home_score) || 0;
        const awayScore = Number((game as any).away_score) || 0;
        processGameResult(game.home_team_id, game.away_team_id, homeScore, awayScore, (game as any).game_meta);
      }
    });

    // 7. Format rows for league_standings table
    const standingsRows = Object.values(teamMap).map((team: any) => {
      let streakStr = '-';
      if (team.history.length > 0) {
        const lastResult = team.history[team.history.length - 1];
        let count = 0;
        for (let i = team.history.length - 1; i >= 0; i--) {
          if (team.history[i] === lastResult) {
            count++;
          } else {
            break;
          }
        }
        streakStr = `${lastResult}${count}`;
      }

      const last10 = team.history.slice(-10);
      const l10W = last10.filter((r: string) => r === 'W').length;
      const l10L = last10.filter((r: string) => r === 'L').length;
      const l10T = last10.filter((r: string) => r === 'T').length;

      return {
        season_id: sId,
        team_id: team.team_id,
        gp: team.gp,
        w: team.wins,
        l: team.losses,
        t: team.ties,
        pts: team.pts,
        gf: team.gf,
        ga: team.ga,
        gd: team.gf - team.ga,
        otw: team.otWins,
        otl: team.otLosses,
        strk: streakStr,
        l10: `${l10W}-${l10L}-${l10T}`,
        home: `${team.homeWins}-${team.homeLosses}-${team.homeTies}`,
        away: `${team.awayWins}-${team.awayLosses}-${team.awayTies}`,
        conference: team.conference,
        division: team.division,
        clinch: team.clinch,
        is_champion: team.is_champion
      };
    });

    if (standingsRows.length === 0) {
      return { success: true, updatedRows: 0 };
    }

    // 8. Upsert into league_standings (with fallback to delete + insert)
    const { error: upsertErr } = await supabase
      .from('league_standings')
      .upsert(standingsRows, { onConflict: 'season_id,team_id' });

    if (upsertErr) {
      console.warn('league_standings upsert warning, fallback to delete+insert:', upsertErr.message);
      await supabase.from('league_standings').delete().eq('season_id', sId);
      const { error: insertErr } = await supabase.from('league_standings').insert(standingsRows);
      if (insertErr) {
        console.error('Error inserting into league_standings:', insertErr);
        return { success: false, error: insertErr.message };
      }
    }

    return { success: true, updatedRows: standingsRows.length };
  } catch (err: any) {
    console.error('Exception in recalculateAndSaveSeasonStandings:', err);
    return { success: false, error: err.message };
  }
}

export interface ThreeStarsCandidate {
  star: number;
  name: string;
  team: string;
  pos: string;
  summary: string;
  score: number;
}

function calculateThreeStars(game: any, awayCode: string, homeCode: string): ThreeStarsCandidate[] {
  const candidates: { name: string; team: string; pos: string; summary: string; score: number }[] = [];
  const awayGoals = Number(game?.awayTeam?.goals || 0);
  const homeGoals = Number(game?.homeTeam?.goals || 0);
  const awayWon = awayGoals > homeGoals;
  const homeWon = homeGoals > awayGoals;

  // 1. Away Goalies
  (game?.awayGoalies || []).forEach((g: any) => {
    const ga = Number(g.ga ?? g.goals_against ?? 0);
    const sv = Number(g.saves ?? g.sv ?? 0);
    const sh = Number(g.shots ?? g.shots_against ?? (sv + ga) ?? 0);
    const svPct = sh > 0 ? sv / sh : 0;
    if (sh === 0 && ga === 0) return;

    let score = (sv * 0.3) + (awayWon ? 4.5 : 0) - (ga * 1.2);
    if (ga === 0 && sh >= 4) score += 5.0;
    if (svPct >= 0.85) score += 2.0;

    const summary = `${sv} SV on ${sh} SH (${(svPct * 100).toFixed(1)}%)${awayWon ? ' [WIN]' : ''}${ga === 0 && sh > 0 ? ' [SO]' : ''}`;
    candidates.push({ name: g.name, team: awayCode, pos: 'G', summary, score });
  });

  // 2. Home Goalies
  (game?.homeGoalies || []).forEach((g: any) => {
    const ga = Number(g.ga ?? g.goals_against ?? 0);
    const sv = Number(g.saves ?? g.sv ?? 0);
    const sh = Number(g.shots ?? g.shots_against ?? (sv + ga) ?? 0);
    const svPct = sh > 0 ? sv / sh : 0;
    if (sh === 0 && ga === 0) return;

    let score = (sv * 0.3) + (homeWon ? 4.5 : 0) - (ga * 1.2);
    if (ga === 0 && sh >= 4) score += 5.0;
    if (svPct >= 0.85) score += 2.0;

    const summary = `${sv} SV on ${sh} SH (${(svPct * 100).toFixed(1)}%)${homeWon ? ' [WIN]' : ''}${ga === 0 && sh > 0 ? ' [SO]' : ''}`;
    candidates.push({ name: g.name, team: homeCode, pos: 'G', summary, score });
  });

  // 3. Away Skaters
  (game?.awaySkaters || []).forEach((s: any) => {
    const g = Number(s.goals ?? s.g ?? 0);
    const a = Number(s.assists ?? s.a ?? 0);
    const pts = g + a;
    const sog = Number(s.sog ?? s.shots ?? 0);
    const chk = Number(s.checks ?? s.chk ?? 0);
    const ppp = Number(s.ppp ?? s.pp_points ?? 0);
    const shp = Number(s.shp ?? s.sh_points ?? 0);

    let score = (g * 4.0) + (a * 2.5) + (sog * 0.25) + (chk * 0.15) + (ppp * 0.5) + (shp * 1.0) + (awayWon && pts > 0 ? 1.5 : 0);
    if (pts === 0 && sog < 4 && chk < 4) return;

    const statParts: string[] = [];
    if (g > 0) statParts.push(`${g}G`);
    if (a > 0) statParts.push(`${a}A`);
    if (pts > 0) statParts.push(`(${pts} PTS)`);
    if (sog > 0) statParts.push(`${sog} SOG`);
    if (chk > 2) statParts.push(`${chk} CHK`);

    candidates.push({
      name: s.name,
      team: awayCode,
      pos: s.pos || 'F',
      summary: statParts.join(', ') || `${sog} SOG`,
      score
    });
  });

  // 4. Home Skaters
  (game?.homeSkaters || []).forEach((s: any) => {
    const g = Number(s.goals ?? s.g ?? 0);
    const a = Number(s.assists ?? s.a ?? 0);
    const pts = g + a;
    const sog = Number(s.sog ?? s.shots ?? 0);
    const chk = Number(s.checks ?? s.chk ?? 0);
    const ppp = Number(s.ppp ?? s.pp_points ?? 0);
    const shp = Number(s.shp ?? s.sh_points ?? 0);

    let score = (g * 4.0) + (a * 2.5) + (sog * 0.25) + (chk * 0.15) + (ppp * 0.5) + (shp * 1.0) + (homeWon && pts > 0 ? 1.5 : 0);
    if (pts === 0 && sog < 4 && chk < 4) return;

    const statParts: string[] = [];
    if (g > 0) statParts.push(`${g}G`);
    if (a > 0) statParts.push(`${a}A`);
    if (pts > 0) statParts.push(`(${pts} PTS)`);
    if (sog > 0) statParts.push(`${sog} SOG`);
    if (chk > 2) statParts.push(`${chk} CHK`);

    candidates.push({
      name: s.name,
      team: homeCode,
      pos: s.pos || 'F',
      summary: statParts.join(', ') || `${sog} SOG`,
      score
    });
  });

  candidates.sort((a, b) => b.score - a.score);

  return candidates.slice(0, 3).map((c, idx) => ({
    star: idx + 1,
    ...c
  }));
}

async function sendDiscordBoxscore(params: {
  game: any;
  seasonId: number | string;
  gameId: number;
  homeTeam: any;
  awayTeam: any;
  homeCoachName: string;
  awayCoachName: string;
  isPlayoffMode?: boolean;
}) {
  const webhookUrl = process.env.DISCORD_BOXSCORE_WEBHOOK_URL || process.env.DISCORD_WEBHOOK_URL;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const channelId = process.env.DISCORD_BOXSCORE_CHANNEL_ID || process.env.DISCORD_CHANNEL_ID;

  if (!webhookUrl && !botToken) {
    console.log("No Discord Boxscore Webhook or Bot Token configured, skipping Discord boxscore push.");
    return { skipped: true };
  }

  const { game, seasonId, gameId, homeTeam, awayTeam, homeCoachName, awayCoachName, isPlayoffMode } = params;

  // First try rendering and posting the clean retro boxscore.png via scripts/discord_savestate_bot.py
  try {
    const { spawn } = await import('child_process');
    const path = await import('path');
    const fs = await import('fs');
    const localAppData = process.env.LOCALAPPDATA || 'C:\\Users\\wn95h\\AppData\\Local';
    const armPython = path.join(localAppData, 'Programs', 'Python', 'Python312-arm64', 'python.exe');
    const pythonCmd = fs.existsSync(armPython) ? armPython : 'python';
    const scriptPath = path.join(process.cwd(), 'scripts', 'discord_savestate_bot.py');

    const pngPosted = await new Promise<boolean>((resolve) => {
      const child = spawn(pythonCmd, ['-u', scriptPath, '--post-boxscore-stdin'], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
      child.on('error', () => resolve(false));
      child.on('close', (code) => resolve(code === 0));
      child.stdin.write(JSON.stringify({ game, awayTeam, homeTeam, seasonId, isPlayoffMode: Boolean(isPlayoffMode) }));
      child.stdin.end();
    });
    if (pngPosted) {
      return { success: true, format: 'png' };
    }
  } catch (pyErr) {
    console.warn("Python boxscore.png render fallback:", pyErr);
  }
  const awayCode = (game.awayTeam?.teamCode || awayTeam?.abbreviation || 'AWAY').toUpperCase();
  const homeCode = (game.homeTeam?.teamCode || homeTeam?.abbreviation || 'HOME').toUpperCase();
  const awayName = awayTeam?.team_name || W_LEAGUE_COACH_MAP[awayCode]?.city || awayCode;
  const homeName = homeTeam?.team_name || W_LEAGUE_COACH_MAP[homeCode]?.city || homeCode;
  const awayGoals = Number(game.awayTeam?.goals || 0);
  const homeGoals = Number(game.homeTeam?.goals || 0);
  const isOT = Boolean(game.isOT);

  const awayLogo = awayTeam?.logo_url || null;
  const homeLogo = homeTeam?.logo_url || null;
  const winningLogo = awayGoals > homeGoals ? awayLogo : (homeGoals > awayGoals ? homeLogo : (homeLogo || awayLogo));

  // Helper string padder
  const pad = (val: any, len: number, alignLeft = true): string => {
    const s = String(val ?? '').slice(0, len);
    return alignLeft ? s.padEnd(len) : s.padStart(len);
  };

  // 1. Period Line Score
  const periodTable = `\`\`\`\n` +
    `      1rst 2nd 3rd OT Total\n` +
    `${pad(awayCode, 4, true)}  ${pad(game.awayTeam?.goalsP1 || 0, 3, false)} ${pad(game.awayTeam?.goalsP2 || 0, 3, false)} ${pad(game.awayTeam?.goalsP3 || 0, 3, false)} ${isOT ? pad(game.awayTeam?.goalsOT || 0, 2, false) : ' 0'} ${pad(awayGoals, 4, false)}\n` +
    `${pad(homeCode, 4, true)}  ${pad(game.homeTeam?.goalsP1 || 0, 3, false)} ${pad(game.homeTeam?.goalsP2 || 0, 3, false)} ${pad(game.homeTeam?.goalsP3 || 0, 3, false)} ${isOT ? pad(game.homeTeam?.goalsOT || 0, 2, false) : ' 0'} ${pad(homeGoals, 4, false)}\n` +
    `\`\`\``;

  // 2. Side-by-Side Game Stats Table (matching exact layout from retro screen)
  const aShots = game.awayTeam?.shots || 0;
  const hShots = game.homeTeam?.shots || 0;
  const aShoot = aShots > 0 ? ((awayGoals / aShots) * 100).toFixed(2) + '%' : '0.00%';
  const hShoot = hShots > 0 ? ((homeGoals / hShots) * 100).toFixed(2) + '%' : '0.00%';

  const totalFaceoffs = (Number(game.awayTeam?.faceoffWins) || 0) + (Number(game.homeTeam?.faceoffWins) || 0);
  const aFO = `${game.awayTeam?.faceoffWins || 0}/${totalFaceoffs}`;
  const hFO = `${game.homeTeam?.faceoffWins || 0}/${totalFaceoffs}`;

  const aPP = `${game.awayTeam?.ppGoals || 0}/${game.awayTeam?.ppTries || 0}`;
  const hPP = `${game.homeTeam?.ppGoals || 0}/${game.homeTeam?.ppTries || 0}`;

  const aBrk = `${game.awayTeam?.breakawayGoals || 0}/${game.awayTeam?.breakawayTries || 0}`;
  const hBrk = `${game.homeTeam?.breakawayGoals || 0}/${game.homeTeam?.breakawayTries || 0}`;

  const a1T = `${game.awayTeam?.oneTimerGoals || 0}/${game.awayTeam?.oneTimerTries || 0}`;
  const h1T = `${game.homeTeam?.oneTimerGoals || 0}/${game.homeTeam?.oneTimerTries || 0}`;

  const aPS = `${game.awayTeam?.penaltyShotGoals || 0}/${game.awayTeam?.penaltyShotTries || 0}`;
  const hPS = `${game.homeTeam?.penaltyShotGoals || 0}/${game.homeTeam?.penaltyShotTries || 0}`;

  const statsRows = [
    `${pad(aShots, 7, false)}       Shots       ${pad(hShots, 7, true)}`,
    `${pad(game.awayTeam?.shotsP1 || 0, 7, false)}    1st Period    ${pad(game.homeTeam?.shotsP1 || 0, 7, true)}`,
    `${pad(game.awayTeam?.shotsP2 || 0, 7, false)}    2nd Period    ${pad(game.homeTeam?.shotsP2 || 0, 7, true)}`,
    `${pad(game.awayTeam?.shotsP3 || 0, 7, false)}    3rd Period    ${pad(game.homeTeam?.shotsP3 || 0, 7, true)}`,
    `${pad(game.awayTeam?.shotsOT || 0, 7, false)}     Overtime     ${pad(game.homeTeam?.shotsOT || 0, 7, true)}`,
    `${pad(aShoot, 7, false)}    Shooting %    ${pad(hShoot, 7, true)}`,
    `${pad(aPP, 7, false)}    PowerPlay     ${pad(hPP, 7, true)}`,
    `${pad(game.awayTeam?.ppShots || 0, 7, false)}  PowerPlay Shots  ${pad(game.homeTeam?.ppShots || 0, 7, true)}`,
    `${pad(game.awayTeam?.shGoals || 0, 7, false)}  Shorthanded G    ${pad(game.homeTeam?.shGoals || 0, 7, true)}`,
    `${pad(aBrk, 7, false)}    Breakaways    ${pad(hBrk, 7, true)}`,
    `${pad(a1T, 7, false)}    One-Timers    ${pad(h1T, 7, true)}`,
    `${pad(aPS, 7, false)}  Penalty Shots   ${pad(hPS, 7, true)}`,
    `${pad(aFO, 7, false)}     Faceoffs     ${pad(hFO, 7, true)}`,
    `${pad(game.awayTeam?.checks || 0, 7, false)}   Body Checks    ${pad(game.homeTeam?.checks || 0, 7, true)}`,
    `${pad(game.awayTeam?.penalties || 0, 7, false)}    Penalties     ${pad(game.homeTeam?.penalties || 0, 7, true)}`,
    `${pad(game.awayTeam?.attackZoneTime || '0:00', 7, false)}   Attack Zone    ${pad(game.homeTeam?.attackZoneTime || '0:00', 7, true)}`
  ];

  const gameStatsTable = `\`\`\`\n${pad(awayName.toUpperCase(), 14, true)}   Game Stats   ${pad(homeName.toUpperCase(), 14, false)}\n` +
    statsRows.join('\n') + `\n\`\`\``;

  // 3. Lineup Boxscores (Goalies + Skaters with G-A, Pts, SOG, CHK, PIM, PPP, SHP, TOI)
  const formatBoxscoreBlock = (goalies: any[], skaters: any[]) => {
    let gLines = `Goalies            G-A Pts SO GA SV SH   SV%   TOI\n`;
    (goalies || []).forEach(g => {
      const gName = pad(g.name || 'Goalie', 18, true);
      const ga = pad(g.ga ?? g.goals_against ?? 0, 2, false);
      const sv = pad(g.saves ?? g.sv ?? 0, 2, false);
      const sh = pad(g.shots ?? g.shots_against ?? (Number(g.saves || 0) + Number(g.ga || 0)) ?? 0, 2, false);
      const svPct = typeof g.savePct === 'number' ? g.savePct.toFixed(3) : (Number(sh) > 0 ? (Number(sv) / Number(sh)).toFixed(3) : '0.000');
      const toi = pad(g.toi || '15:00', 5, false);
      const so = pad(g.so ?? (Number(ga) === 0 ? 1 : 0), 2, false);
      gLines += `${gName} 0-0   0 ${so} ${ga} ${sv} ${sh} ${svPct} ${toi}\n`;
    });

    let sLines = `Players            G-A Pts SOG CHK PIM PPP SHP   TOI\n`;
    (skaters || []).forEach(s => {
      const sName = pad(s.name || 'Player', 18, true);
      const goals = Number(s.goals ?? s.g) || 0;
      const assists = Number(s.assists ?? s.a) || 0;
      const gaStr = `${goals}-${assists}`;
      const pts = pad(goals + assists, 3, false);
      const sog = pad(s.sog ?? s.shots ?? 0, 3, false);
      const chk = pad(s.checks ?? s.chk ?? 0, 3, false);
      const pim = pad(s.pim ?? 0, 3, false);
      const ppp = pad(s.ppp ?? s.pp_points ?? 0, 3, false);
      const shp = pad(s.shp ?? s.sh_points ?? 0, 3, false);
      const toi = pad(s.toi || '15:00', 5, false);
      sLines += `${sName} ${pad(gaStr, 4, true)} ${pts} ${sog} ${chk} ${pim} ${ppp} ${shp} ${toi}\n`;
    });

    return `\`\`\`\n${gLines}\n${sLines}\`\`\``;
  };

  // 4. Scoring Summary Table
  let scoringBlock = `\`\`\`\nPer. Time Team Goal             Primary          Secondary        Type\n`;
  if (game.goals && game.goals.length > 0) {
    game.goals.forEach((g: any) => {
      const per = pad(g.period, 3, false);
      const time = pad(g.time, 5, false);
      const team = pad(g.team, 4, false);
      const scorer = pad(g.scorer, 16, true);
      const a1 = pad(g.assist1 && g.assist1 !== '--' ? g.assist1 : '--', 16, true);
      const a2 = pad(g.assist2 && g.assist2 !== '--' ? g.assist2 : '--', 16, true);
      const type = pad(g.type || 'EV', 4, true);
      scoringBlock += `${per} ${time} ${team} ${scorer} ${a1} ${a2} ${type}\n`;
    });
    scoringBlock += `\`\`\``;
  } else {
    scoringBlock = "`No goals scored in this match.`";
  }

  // 5. Penalty Summary Table
  let penaltyBlock = `\`\`\`\nPer. Time Team Player             Penalty\n`;
  if (game.penalties && game.penalties.length > 0) {
    game.penalties.forEach((p: any) => {
      const per = pad(p.period, 3, false);
      const time = pad(p.time, 5, false);
      const team = pad(p.team, 4, false);
      const player = pad(p.player, 18, true);
      const type = pad(p.type, 15, true);
      penaltyBlock += `${per} ${time} ${team} ${player} ${type}\n`;
    });
    penaltyBlock += `\`\`\``;
  } else {
    penaltyBlock = "`No penalties assessed.`";
  }

  // 0. Three Stars of the Game
  const threeStars = calculateThreeStars(game, awayCode, homeCode);
  const threeStarsBlock = threeStars.length > 0
    ? threeStars.map((s, idx) => {
        const starPrefix = idx === 0 ? '⭐ **1st Star:**' : idx === 1 ? '⭐⭐ **2nd Star:**' : '⭐⭐⭐ **3rd Star:**';
        return `${starPrefix} **${s.name}** (${s.team}) — \`${s.summary}\``;
      }).join('\n')
    : null;

  // Build Rich Discord Embed
  const embed = {
    author: {
      name: `WN95HL OFFICIAL BOXSCORE • SEASON ${seasonId} (${getLeagueCode(seasonId)})`,
      icon_url: "https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/brule_cup.png"
    },
    title: `🏒 ${awayName.toUpperCase()} (${awayGoals}) at ${homeName.toUpperCase()} (${homeGoals})${isOT ? ' [OT]' : ''}`,
    description: `**Game #${gameId}** • Nostradamus Coliseum\n**Matchup:** ${awayName} (${awayCoachName}) vs ${homeName} (${homeCoachName})`,
    color: awayGoals > homeGoals ? 0x2b82d9 : 0xd9532b,
    thumbnail: winningLogo ? { url: winningLogo } : undefined,
    fields: [
      ...(threeStarsBlock ? [{ name: "🌟 Three Stars of the Game", value: threeStarsBlock, inline: false }] : []),
      { name: "📊 Period Summary", value: periodTable, inline: false },
      { name: "⚡ Game Stats", value: gameStatsTable, inline: false },
      { name: `🔴 ${awayName.toUpperCase()} (${awayCode}) LINEUP`, value: formatBoxscoreBlock(game.awayGoalies, game.awaySkaters), inline: false },
      { name: `🔵 ${homeName.toUpperCase()} (${homeCode}) LINEUP`, value: formatBoxscoreBlock(game.homeGoalies, game.homeSkaters), inline: false },
      { name: "🚨 Scoring Summary", value: scoringBlock, inline: false },
      { name: "🛑 Penalty Summary", value: penaltyBlock, inline: false }
    ],
    footer: {
      text: "NHL95 Gazette Boxscore System • nhl95.net",
      icon_url: "https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/brule_cup.png"
    },
    timestamp: new Date().toISOString()
  };

  const payload = {
    username: "NHL95 Boxscore Wire",
    avatar_url: "https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/brule_cup.png",
    embeds: [embed]
  };

  try {
    const numSeasonId = Number(seasonId) || 40;
    const isOrig6 = numSeasonId === 39 || numSeasonId >= 54;
    const resolvedChannelId = channelId || (isOrig6 ? "1459581630581838045" : "1537489581077692646");

    if (botToken && resolvedChannelId) {
      await fetch(`https://discord.com/api/v10/channels/${resolvedChannelId}/messages`, {
        method: "POST",
        headers: {
          "Authorization": `Bot ${botToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      console.log(`✅ Discord Boxscore sent successfully via Bot API to channel ${resolvedChannelId}!`);
    }
    return { success: true };
  } catch (err: any) {
    console.error("Failed to push boxscore to Discord:", err);
    return { error: err.message };
  }
}

function formatPartnerInterval(timeStr?: string): string {
  if (!timeStr) return '00:00:00';
  const parts = String(timeStr).trim().split(':').map(p => parseInt(p, 10) || 0);
  if (parts.length === 3) {
    return `${String(parts[0]).padStart(2, '0')}:${String(parts[1]).padStart(2, '0')}:${String(parts[2]).padStart(2, '0')}`;
  }
  const mins = parts[0] || 0;
  const secs = parts[1] || 0;
  return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatPartnerGoalTime(timeStr?: string): string {
  if (!timeStr) return '00:00';
  const parts = String(timeStr).trim().split(':').map(p => parseInt(p, 10) || 0);
  const mins = parts[0] || 0;
  const secs = parts[1] || 0;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizePartnerScoreType(rawType?: string): string {
  const t = String(rawType || 'EV').toUpperCase();
  if (t.startsWith('PP')) return 'PP';
  if (t.startsWith('SH')) return 'SH';
  if (t.startsWith('PS')) return 'PS';
  return 'EV';
}

async function forwardGameToPartnerWebhook(params: {
  game: any;
  seasonId: number;
  homeTeamCode: string;
  awayTeamCode: string;
  homeTeamId: number;
  awayTeamId: number;
  homeCoachName: string;
  awayCoachName: string;
  isPlayoffMode: boolean;
  activePlayoffSeries?: any;
}): Promise<{ synced: boolean; skipped?: boolean; status?: number; error?: string; response?: any }> {
  const partnerUrl = process.env.PARTNER_INGEST_URL;
  const partnerSecret = process.env.PARTNER_WEBHOOK_SECRET;

  if (!partnerUrl || !partnerSecret) {
    return { synced: false, skipped: true };
  }

  const {
    game,
    seasonId,
    homeTeamCode,
    awayTeamCode,
    homeTeamId,
    awayTeamId,
    homeCoachName,
    awayCoachName,
    isPlayoffMode,
    activePlayoffSeries
  } = params;

  const lg = getLeagueCode(seasonId).toUpperCase();

  // Only forward W-League games (W17, W18, W19, etc.) — skip Original 6 (O01, O02, etc.)
  if (!lg.startsWith('W')) {
    return { synced: false, skipped: true };
  }

  const ht = game.homeTeam || {};
  const at = game.awayTeam || {};
  const homeGoals = Number(ht.goals || 0);
  const awayGoals = Number(at.goals || 0);

  let payload: Record<string, any>;
  let homeSeed = 0;
  let awaySeed = 0;

  if (isPlayoffMode) {

    // Partner bracket uses overall 1-16 seeds (1 vs 16, 2 vs 15, ..., 3 TAI vs 6 WDY).
    // Check if league_playoffs has 1-16 seeds for this season; otherwise rank all teams 1-16 overall.
    const { data: poRows } = await supabase
      .from('league_playoffs')
      .select('home_team_id, away_team_id, home_team_seed, away_team_seed')
      .eq('league_id', seasonId);

    if (poRows && poRows.length > 0) {
      const maxPoSeed = Math.max(
        0,
        ...poRows.map((r: any) => Math.max(Number(r.home_team_seed || 0), Number(r.away_team_seed || 0)))
      );
      if (maxPoSeed > 8) {
        for (const r of poRows) {
          const hIdR = Number(r.home_team_id || 0);
          const aIdR = Number(r.away_team_id || 0);
          const hSR = Number(r.home_team_seed || 0);
          const aSR = Number(r.away_team_seed || 0);
          if (hIdR === homeTeamId && hSR > 0 && !homeSeed) homeSeed = hSR;
          if (aIdR === homeTeamId && aSR > 0 && !homeSeed) homeSeed = aSR;
          if (hIdR === awayTeamId && hSR > 0 && !awaySeed) awaySeed = hSR;
          if (aIdR === awayTeamId && aSR > 0 && !awaySeed) awaySeed = aSR;
        }
      }
    }

    if (!homeSeed || !awaySeed) {
      const { data: stRows } = await supabase
        .from('league_standings')
        .select('team_id, pts, w, gd, gf')
        .eq('season_id', seasonId);
      if (stRows && stRows.length > 0) {
        const sorted = [...stRows].sort((a: any, b: any) =>
          (Number(b.pts || 0) - Number(a.pts || 0)) ||
          (Number(b.w || 0) - Number(a.w || 0)) ||
          (Number(b.gd || 0) - Number(a.gd || 0)) ||
          (Number(b.gf || 0) - Number(a.gf || 0))
        );
        if (!homeSeed) {
          const idx = sorted.findIndex((r: any) => Number(r.team_id) === homeTeamId);
          if (idx >= 0) homeSeed = idx + 1;
        }
        if (!awaySeed) {
          const idx = sorted.findIndex((r: any) => Number(r.team_id) === awayTeamId);
          if (idx >= 0) awaySeed = idx + 1;
        }
      }
    }

    if ((!homeSeed || !awaySeed) && activePlayoffSeries) {
      const sHId = Number(activePlayoffSeries.home_team_id || 0);
      const sAId = Number(activePlayoffSeries.away_team_id || 0);
      if (homeTeamId === sHId && activePlayoffSeries.home_team_seed && !homeSeed) {
        homeSeed = Number(activePlayoffSeries.home_team_seed);
      } else if (homeTeamId === sAId && activePlayoffSeries.away_team_seed && !homeSeed) {
        homeSeed = Number(activePlayoffSeries.away_team_seed);
      }
      if (awayTeamId === sAId && activePlayoffSeries.away_team_seed && !awaySeed) {
        awaySeed = Number(activePlayoffSeries.away_team_seed);
      } else if (awayTeamId === sHId && activePlayoffSeries.home_team_seed && !awaySeed) {
        awaySeed = Number(activePlayoffSeries.home_team_seed);
      }
    }

    if (!homeSeed) homeSeed = 1;
    if (!awaySeed) awaySeed = 2;
  }

  const modeStr = isPlayoffMode ? 'playoff' : 'season';
  const scoringPlays = (game.goals || []).map((g: any, idx: number) => {
    const play: Record<string, any> = {
      season: lg,
      mode: modeStr,
      goal_num: Number(g.goalNum || idx + 1),
      period: Number(g.period || 1),
      g_time: formatPartnerGoalTime(g.time),
      g_team: String(g.team || (g.side === 'Home' ? homeTeamCode : awayTeamCode)).toUpperCase(),
      goal_player_name: String(g.scorer || ''),
      score_type: normalizePartnerScoreType(g.type)
    };
    if (g.assist1 && g.assist1 !== '--') {
      play.assist_primary_name = String(g.assist1);
    }
    if (g.assist2 && g.assist2 !== '--') {
      play.assist_secondary_name = String(g.assist2);
    }
    return play;
  });

  const skaterRows: Record<string, any>[] = [];
  for (const [sideCode, skList] of [
    [homeTeamCode, game.homeSkaters || []],
    [awayTeamCode, game.awaySkaters || []]
  ] as const) {
    for (const sk of skList) {
      const sName = String(sk.name || sk.player || '').trim();
      if (!sName) continue;
      const sG = Number(sk.goals ?? sk.g ?? 0);
      const sA = Number(sk.assists ?? sk.a ?? 0);
      skaterRows.push({
        lg,
        type: modeStr,
        team_code: sideCode,
        player_name: sName,
        goals: sG,
        assists: sA,
        points: Number(sk.points ?? sk.pts ?? (sG + sA)),
        shots: Number(sk.shots ?? sk.sog ?? 0),
        chk: Number(sk.checks ?? sk.chk ?? 0),
        pim: Number(sk.pim ?? 0),
        toi: formatPartnerInterval(sk.toi || '00:00')
      });
    }
  }

  const goalieRows: Record<string, any>[] = [];
  for (const [sideCode, glList] of [
    [homeTeamCode, game.homeGoalies || []],
    [awayTeamCode, game.awayGoalies || []]
  ] as const) {
    for (const gl of glList) {
      const gName = String(gl.name || gl.goalie || gl.player || '').trim();
      if (!gName) continue;
      const gToi = String(gl.toi || '0:00').trim();
      const gShots = Number(gl.shots ?? gl.sa ?? 0);
      const gSaves = Number(gl.saves ?? gl.sv ?? 0);
      const gGa = Number(gl.ga ?? gl.goalsAgainst ?? 0);
      if ((gToi === '0:00' || gToi === '00:00' || gToi === '0') && gShots === 0 && gSaves === 0 && gGa === 0) {
        continue;
      }
      const gG = Number(gl.goals ?? gl.g ?? 0);
      const gA = Number(gl.assists ?? gl.a ?? 0);
      goalieRows.push({
        lg,
        type: modeStr,
        team_code: sideCode,
        player_name: gName,
        goals: gG,
        assists: gA,
        points: gG + gA,
        shots: 0,
        goals_against: gGa,
        saves: gSaves,
        shots_against: gShots,
        shutouts: gGa === 0 && gShots > 0 ? 1 : 0,
        toi: formatPartnerInterval(gToi)
      });
    }
  }

  const teamStatsObj = {
    season: lg,
    type: modeStr,
    home: homeTeamCode,
    away: awayTeamCode,
    home_score: homeGoals,
    away_score: awayGoals,
    home_shots: Number(ht.shots || 0),
    away_shots: Number(at.shots || 0),
    home_pp_g: Number(ht.ppGoals || 0),
    away_pp_g: Number(at.ppGoals || 0),
    home_pp_amt: Number(ht.ppTries || 0),
    away_pp_amt: Number(at.ppTries || 0),
    home_pp_shots: Number(ht.ppShots || 0),
    away_pp_shots: Number(at.ppShots || 0),
    home_pp_mins: formatPartnerInterval(ht.ppTime),
    away_pp_mins: formatPartnerInterval(at.ppTime),
    home_shg: Number(ht.shGoals || 0),
    away_shg: Number(at.shGoals || 0),
    home_pens: Number(ht.penalties || 0),
    away_pens: Number(at.penalties || 0),
    home_pim: Number(ht.pim || 0),
    away_pim: Number(at.pim || 0),
    home_fow: Number(ht.faceoffWins || 0),
    away_fow: Number(at.faceoffWins || 0),
    fo_total: Number(game.totalFaceoffs ?? (Number(ht.faceoffWins || 0) + Number(at.faceoffWins || 0))),
    home_chk: Number(ht.checks || 0),
    away_chk: Number(at.checks || 0),
    home_attack: formatPartnerInterval(ht.attackZoneTime),
    away_attack: formatPartnerInterval(at.attackZoneTime),
    home_pass_attempts: Number(ht.passTries || 0),
    away_pass_attempts: Number(at.passTries || 0),
    home_pass_complete: Number(ht.passComps || 0),
    away_pass_complete: Number(at.passComps || 0),
    home_break_attempts: Number(ht.breakawayTries || 0),
    away_break_attempts: Number(at.breakawayTries || 0),
    home_break_goals: Number(ht.breakawayGoals || 0),
    away_break_goals: Number(at.breakawayGoals || 0),
    home_1xa: Number(ht.oneTimerTries || 0),
    away_1xa: Number(at.oneTimerTries || 0),
    home_1xg: Number(ht.oneTimerGoals || 0),
    away_1xg: Number(at.oneTimerGoals || 0),
    home_ps: Number(ht.penaltyShotTries || 0),
    away_ps: Number(at.penaltyShotTries || 0),
    home_psg: Number(ht.penaltyShotGoals || 0),
    away_psg: Number(at.penaltyShotGoals || 0),
    home_1p_s: Number(ht.shotsP1 || 0),
    away_1p_s: Number(at.shotsP1 || 0),
    home_2p_s: Number(ht.shotsP2 || 0),
    away_2p_s: Number(at.shotsP2 || 0),
    home_3p_s: Number(ht.shotsP3 || 0),
    away_3p_s: Number(at.shotsP3 || 0),
    home_ot_s: Number(ht.shotsOT || 0),
    away_ot_s: Number(at.shotsOT || 0),
    home_1p_g: Number(ht.goalsP1 || 0),
    away_1p_g: Number(at.goalsP1 || 0),
    home_2p_g: Number(ht.goalsP2 || 0),
    away_2p_g: Number(at.goalsP2 || 0),
    home_3p_g: Number(ht.goalsP3 || 0),
    away_3p_g: Number(at.goalsP3 || 0),
    home_ot_g: Number(ht.goalsOT || 0),
    away_ot_g: Number(at.goalsOT || 0),
    ot_flag: game.isOT ? 1 : 0,
    total_time: formatPartnerInterval(game.gameLength || '15:00')
  };

  if (isPlayoffMode) {
    const isHomeHigherSeed = homeSeed <= awaySeed;
    payload = {
      type: 'playoff',
      lg,
      seed_a: isHomeHigherSeed ? homeSeed : awaySeed,
      seed_b: isHomeHigherSeed ? awaySeed : homeSeed,
      team_code_a: isHomeHigherSeed ? homeTeamCode : awayTeamCode,
      team_code_b: isHomeHigherSeed ? awayTeamCode : homeTeamCode,
      score_a: isHomeHigherSeed ? homeGoals : awayGoals,
      score_b: isHomeHigherSeed ? awayGoals : homeGoals,
      game_date: new Date().toISOString().slice(0, 10),
      teamStats: teamStatsObj,
      scoring: scoringPlays,
      skaters: skaterRows,
      goalies: goalieRows
    };
  } else {
    payload = {
      game: {
        lg,
        mode: 'season',
        home: homeTeamCode,
        away: awayTeamCode,
        coach_home: homeCoachName,
        coach_away: awayCoachName,
        score_home: homeGoals,
        score_away: awayGoals,
        ot: game.isOT ? 1 : 0
      },
      teamStats: teamStatsObj,
      scoring: scoringPlays,
      skaters: skaterRows,
      goalies: goalieRows
    };
  }

  let res = await fetch(partnerUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': partnerSecret
    },
    body: JSON.stringify(payload)
  });

  let respJson = await res.json().catch(() => ({}));
  if (!res.ok && isPlayoffMode && res.status === 404 && String(respJson.error || '').includes('Series not found')) {
    const swappedPayload = {
      ...payload,
      seed_a: payload.seed_b,
      seed_b: payload.seed_a,
      team_code_a: payload.team_code_b,
      team_code_b: payload.team_code_a,
      score_a: payload.score_b,
      score_b: payload.score_a
    };
    res = await fetch(partnerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': partnerSecret
      },
      body: JSON.stringify(swappedPayload)
    });
    respJson = await res.json().catch(() => ({}));
  }

  if (!res.ok) {
    return {
      synced: false,
      status: res.status,
      error: respJson.error || `HTTP ${res.status}`,
      response: respJson
    };
  }

  return {
    synced: true,
    status: res.status,
    response: respJson
  };
}



