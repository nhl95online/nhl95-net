import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import { buildGoogleSheetsPayload } from '@/lib/googleSheetsSync';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : defaultSupabase;

function dayFracToClock(val: any): string {
  if (typeof val === 'string' && val.includes(':')) return val;
  const num = Number(val);
  if (isNaN(num) || num <= 0) return '0:00';
  const totalSec = Math.round(num * 86400);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function secToClock(sec: any): string {
  const n = Number(sec || 0);
  if (isNaN(n) || n <= 0) return '0:00';
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export async function POST(req: NextRequest) {
  try {
    const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
    if (!webhookUrl) {
      return NextResponse.json(
        { error: 'GOOGLE_SHEETS_WEBHOOK_URL is not configured in Vercel / .env.local.' },
        { status: 400 }
      );
    }

    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const leagueId = Number(body?.leagueId || url.searchParams.get('leagueId') || 41);

    const [{ data: games }, { data: teams }, { data: pstats }, { data: scoring }, { data: penalties }] =
      await Promise.all([
        supabase.from('league_gamestats').select('*').eq('league_id', leagueId).order('game_id', { ascending: true }),
        supabase.from('league_teams').select('team_id, abbreviation').eq('league_id', leagueId),
        supabase.from('league_player_stats_master').select('*').eq('league_id', leagueId),
        supabase.from('league_scoring').select('*').eq('league_id', leagueId).order('period', { ascending: true }),
        supabase.from('league_penalties').select('*').eq('league_id', leagueId).order('period', { ascending: true }),
      ]);

    const playerIds = Array.from(
      new Set((pstats || []).map((r: any) => Number(r.player_id)).filter((id) => !isNaN(id) && id > 1))
    );
    const { data: dbPlayers } = playerIds.length > 0
      ? await supabase.from('league_player_database').select('player_id, player_name').in('player_id', playerIds)
      : { data: [] as any[] };

    const nameById = new Map<number, string>();
    (dbPlayers || []).forEach((p: any) => nameById.set(Number(p.player_id), String(p.player_name || '').trim()));

    const abbrByTid = new Map<number, string>();
    (teams || []).forEach((t: any) => abbrByTid.set(Number(t.team_id), String(t.abbreviation || '').toUpperCase()));

    const payloads = (games || []).map((g: any) => {
      const gid = Number(g.game_id);
      const hAbbr = abbrByTid.get(Number(g.home_team_id)) || 'HOME';
      const aAbbr = abbrByTid.get(Number(g.away_team_id)) || 'AWAY';
      const hs = typeof g.home_stats === 'string' ? JSON.parse(g.home_stats) : g.home_stats || {};
      const as = typeof g.away_stats === 'string' ? JSON.parse(g.away_stats) : g.away_stats || {};
      const meta = typeof g.game_meta === 'string' ? JSON.parse(g.game_meta) : g.game_meta || {};

      const gamePstats = (pstats || []).filter((p: any) => Number(p.game_id) === gid);
      const toSkater = (p: any) => ({
        name: nameById.get(Number(p.player_id)) || `Player #${p.player_id}`,
        pos: p.pos_played || 'F',
        goals: Number(p.goals || 0),
        assists: Number(p.assists || 0),
        sog: Number(p.shots || 0),
        checks: Number(p.checks || 0),
        pim: Number(p.pim || 0),
        ppp: Number(p.pp_points || 0),
        shp: Number(p.sh_points || 0),
        toi: secToClock(p.toi),
      });
      const toGoalie = (p: any) => ({
        name: nameById.get(Number(p.player_id)) || `Goalie #${p.player_id}`,
        goals: Number(p.goals || 0),
        assists: Number(p.assists || 0),
        ga: Number(p.goals_against || 0),
        saves: Number(p.saves || 0),
        shots: Number(p.shots_against || 0),
        w: Boolean(p.is_win),
        l: Boolean(p.is_loss),
        t: Boolean(p.is_tie),
        otl: Boolean(p.is_otl),
        toi: secToClock(p.toi),
      });

      const gameObj = {
        totalFaceoffs: Number(g.total_faceoffs || 0),
        isOT: Boolean(meta?.is_ot),
        gameLength: String(g.game_length || '15:00').replace(/:00$/, ''),
        homeTeam: {
          goals: Number(g.home_score || 0),
          shots: Number(hs.home_shots || 0),
          penalties: Number(hs.home_pen || 0),
          pim: Number(hs.home_pim || 0),
          attackZoneTime: dayFracToClock(hs.home_atk),
          faceoffWins: Number(hs.home_faceoff_won || 0),
          checks: Number(hs.home_bodychecks || 0),
          passTries: Number(hs.home_pass_attempts || 0),
          passComps: Number(hs.home_pass_completions || 0),
          ppTime: dayFracToClock(hs.home_pp_minutes),
          ppGoals: Number(hs.home_pp_goals || 0),
          ppTries: Number(hs.home_pp_opps || 0),
          ppShots: Number(hs.home_pp_shots || 0),
          shGoals: Number(hs.home_sh_goals || 0),
          breakawayTries: Number(hs.home_breakaways || 0),
          breakawayGoals: Number(hs.home_breakaway_goals || 0),
          oneTimerTries: Number(hs.home_onetimers || 0),
          oneTimerGoals: Number(hs.home_onetimer_goals || 0),
          penaltyShotTries: Number(hs.home_penalty_shots || 0),
          penaltyShotGoals: Number(hs.home_penalty_shot_goals || 0),
          shotsP1: Number(hs.home_1st_shots || 0),
          shotsP2: Number(hs.home_2nd_shots || 0),
          shotsP3: Number(hs.home_3rd_shots || 0),
          shotsOT: Number(hs.home_ot_shots || 0),
          goalsP1: Number(hs.home_1st_goals || 0),
          goalsP2: Number(hs.home_2nd_goals || 0),
          goalsP3: Number(hs.home_3rd_goals || 0),
          goalsOT: Number(hs.home_ot_goals || 0),
        },
        awayTeam: {
          goals: Number(g.away_score || 0),
          shots: Number(as.away_shots || 0),
          penalties: Number(as.away_pen || 0),
          pim: Number(as.away_pim || 0),
          attackZoneTime: dayFracToClock(as.away_atk),
          faceoffWins: Number(as.away_faceoff_won || 0),
          checks: Number(as.away_bodychecks || 0),
          passTries: Number(as.away_pass_attempts || 0),
          passComps: Number(as.away_pass_completions || 0),
          ppTime: dayFracToClock(as.away_pp_minutes),
          ppGoals: Number(as.away_pp_goals || 0),
          ppTries: Number(as.away_pp_opps || 0),
          ppShots: Number(as.away_pp_shots || 0),
          shGoals: Number(as.away_sh_goals || 0),
          breakawayTries: Number(as.away_breakaways || 0),
          breakawayGoals: Number(as.away_breakaway_goals || 0),
          oneTimerTries: Number(as.away_onetimers || 0),
          oneTimerGoals: Number(as.away_onetimer_goals || 0),
          penaltyShotTries: Number(as.away_penalty_shots || 0),
          penaltyShotGoals: Number(as.away_penalty_shot_goals || 0),
          shotsP1: Number(as.away_1st_shots || 0),
          shotsP2: Number(as.away_2nd_shots || 0),
          shotsP3: Number(as.away_3rd_shots || 0),
          shotsOT: Number(as.away_ot_shots || 0),
          goalsP1: Number(as.away_1st_goals || 0),
          goalsP2: Number(as.away_2nd_goals || 0),
          goalsP3: Number(as.away_3rd_goals || 0),
          goalsOT: Number(as.away_ot_goals || 0),
        },
        awaySkaters: gamePstats.filter((p: any) => Number(p.team_id) === Number(g.away_team_id) && p.pos_played !== 'G').map(toSkater),
        homeSkaters: gamePstats.filter((p: any) => Number(p.team_id) === Number(g.home_team_id) && p.pos_played !== 'G').map(toSkater),
        awayGoalies: gamePstats.filter((p: any) => Number(p.team_id) === Number(g.away_team_id) && p.pos_played === 'G').map(toGoalie),
        homeGoalies: gamePstats.filter((p: any) => Number(p.team_id) === Number(g.home_team_id) && p.pos_played === 'G').map(toGoalie),
        goals: (scoring || []).filter((sc: any) => Number(sc.game_id) === gid).map((sc: any) => ({
          period: sc.period,
          time: sc.time,
          side: Number(sc.team_id) === Number(g.home_team_id) ? 'Home' : 'Away',
          scorer: sc.scorer,
          assist1: sc.assist1,
          assist2: sc.assist2,
          type: sc.way || 'EV',
        })),
        penalties: (penalties || []).filter((pn: any) => Number(pn.game_id) === gid).map((pn: any) => ({
          period: pn.period,
          time: pn.time,
          side: Number(pn.team_id) === Number(g.home_team_id) ? 'Home' : 'Away',
          player: pn.player,
          type: pn.penalty_type,
        })),
      };

      return buildGoogleSheetsPayload({
        game: gameObj,
        seasonId: leagueId,
        gameId: gid,
        homeTeamCode: hAbbr,
        awayTeamCode: aAbbr,
        isPlayoffMode: false,
      });
    });

    const gsRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_all_games', games: payloads }),
    });
    const gsText = await gsRes.text();
    if (!gsRes.ok) {
      return NextResponse.json({ error: `Google Sheets returned HTTP ${gsRes.status}: ${gsText.slice(0, 200)}` }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      leagueId,
      gamesSynced: payloads.length,
      sheetResponse: gsText,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to sync games to Google Sheets' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
