import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : defaultSupabase;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const leagueId = Number(body?.leagueId);
    const teamId = Number(body?.teamId);
    const teamAbbr = String(body?.teamAbbr || '').trim().toUpperCase();
    const coachName = String(body?.coachName || '').trim();
    const players: Array<{ playerName: string; pos: 'G' | 'F' | 'D' }> = Array.isArray(body?.players)
      ? body.players
      : [];
    const droppedPlayers: Array<{ playerName: string; pos: 'G' | 'F' | 'D' }> = Array.isArray(
      body?.droppedPlayers
    )
      ? body.droppedPlayers
      : [];

    if (!leagueId || isNaN(leagueId) || (!teamId && !teamAbbr)) {
      return NextResponse.json({ error: 'Valid leagueId and teamId/teamAbbr are required.' }, { status: 400 });
    }

    // Resolve the exact team_id belonging to leagueId (e.g. W19 = 41 has its own team_id per franchise)
    let resolvedTeamId = teamId;
    if (teamAbbr) {
      const { data: seasonTeamRow } = await supabase
        .from('league_teams')
        .select('team_id')
        .eq('league_id', leagueId)
        .ilike('abbreviation', teamAbbr)
        .maybeSingle();
      if (seasonTeamRow?.team_id) {
        resolvedTeamId = Number(seasonTeamRow.team_id);
      }
    }
    if (!resolvedTeamId || isNaN(resolvedTeamId)) {
      return NextResponse.json({ error: 'Could not resolve team_id for target league.' }, { status: 400 });
    }

    const cleanPlayers = players
      .map((p) => ({
        playerName: String(p.playerName || '').trim(),
        pos: (['G', 'F', 'D'].includes(String(p.pos || '').toUpperCase())
          ? String(p.pos).toUpperCase()
          : 'F') as 'G' | 'F' | 'D',
      }))
      .filter((p) => p.playerName && p.playerName !== '--' && !p.playerName.startsWith('OPEN '));

    // Resolve player_id from league_player_database where available
    const names = cleanPlayers.map((p) => p.playerName);
    const playerIdByNorm = new Map<string, number>();
    if (names.length > 0) {
      const { data: dbPlayers } = await supabase
        .from('league_player_database')
        .select('player_id, player_name')
        .in('player_name', names);

      (dbPlayers || []).forEach((row: any) => {
        const key = String(row.player_name || '').trim().toLowerCase();
        if (key && row.player_id && !playerIdByNorm.has(key)) {
          playerIdByNorm.set(key, Number(row.player_id));
        }
      });
    }

    // Replace league_rosters rows for this team & league
    const { error: delErr } = await supabase
      .from('league_rosters')
      .delete()
      .eq('league_id', leagueId)
      .eq('team_id', resolvedTeamId);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    let insertedRows: any[] = [];
    if (cleanPlayers.length > 0) {
      const rowsToInsert = cleanPlayers.map((p) => ({
        league_id: leagueId,
        team_id: resolvedTeamId,
        player_id: playerIdByNorm.get(p.playerName.toLowerCase()) ?? null,
        player_name: p.playerName,
        pos: p.pos,
      }));

      const { data: insData, error: insErr } = await supabase
        .from('league_rosters')
        .insert(rowsToInsert)
        .select('*');

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400 });
      }
      insertedRows = insData || rowsToInsert;
    }

    // Record confirmed roster snapshot in leagues.rules_json.confirmed_rosters
    const { data: leagueRow } = await supabase
      .from('leagues')
      .select('rules_json')
      .eq('league_id', leagueId)
      .maybeSingle();

    let currentRules: Record<string, any> = {};
    if (leagueRow?.rules_json) {
      try {
        currentRules =
          typeof leagueRow.rules_json === 'string'
            ? JSON.parse(leagueRow.rules_json)
            : { ...leagueRow.rules_json };
      } catch {
        currentRules = {};
      }
    }

    const confirmedRosters = {
      ...(currentRules.confirmed_rosters && typeof currentRules.confirmed_rosters === 'object'
        ? currentRules.confirmed_rosters
        : {}),
      [String(teamAbbr || resolvedTeamId)]: {
        team_id: resolvedTeamId,
        team_abbr: teamAbbr,
        coach_name: coachName || undefined,
        updated_at: new Date().toISOString(),
        players: cleanPlayers,
      },
    };

    const normFa = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const activeRosterNorms = new Set(cleanPlayers.map((p) => normFa(p.playerName)));

    const existingFa: Array<{ playerName: string; pos: string; droppedFrom?: string; droppedAt?: string }> =
      Array.isArray(currentRules.free_agents) ? currentRules.free_agents : [];

    const faMap = new Map<string, { playerName: string; pos: string; droppedFrom?: string; droppedAt?: string }>();
    existingFa.forEach((fa) => {
      const k = normFa(fa.playerName);
      if (k && !activeRosterNorms.has(k)) {
        faMap.set(k, fa);
      }
    });
    droppedPlayers.forEach((dp) => {
      const cleanName = String(dp.playerName || '').trim();
      const k = normFa(cleanName);
      if (k && !activeRosterNorms.has(k)) {
        faMap.set(k, {
          playerName: cleanName,
          pos: ['G', 'F', 'D'].includes(String(dp.pos || '').toUpperCase())
            ? String(dp.pos).toUpperCase()
            : 'F',
          droppedFrom: teamAbbr || String(teamId),
          droppedAt: new Date().toISOString(),
        });
      }
    });
    const updatedFreeAgents = Array.from(faMap.values());

    await supabase
      .from('leagues')
      .update({
        rules_json: {
          ...currentRules,
          confirmed_rosters: confirmedRosters,
          free_agents: updatedFreeAgents,
        },
      })
      .eq('league_id', leagueId);

    // Best-effort sync with dedicated league_free_agents table (if created in Supabase)
    try {
      if (droppedPlayers.length > 0) {
        const dropNames = droppedPlayers.map((d) => String(d.playerName || '').trim()).filter(Boolean);
        const dropIdMap = new Map<string, number>();
        if (dropNames.length > 0) {
          const { data: dbDropped } = await supabase
            .from('league_player_database')
            .select('player_id, player_name')
            .in('player_name', dropNames);
          (dbDropped || []).forEach((r: any) => {
            const k = normFa(r.player_name);
            if (k && r.player_id && !dropIdMap.has(k)) dropIdMap.set(k, Number(r.player_id));
          });
        }
        const faInserts = droppedPlayers
          .map((dp) => {
            const cleanName = String(dp.playerName || '').trim();
            if (!cleanName || activeRosterNorms.has(normFa(cleanName))) return null;
            return {
              league_id: leagueId,
              player_id: dropIdMap.get(normFa(cleanName)) ?? null,
              player_name: cleanName,
              pos: ['G', 'F', 'D'].includes(String(dp.pos || '').toUpperCase())
                ? String(dp.pos).toUpperCase()
                : 'F',
              dropped_from_team_id: resolvedTeamId,
              dropped_from_abbr: teamAbbr || String(resolvedTeamId),
              status: 'available',
            };
          })
          .filter(Boolean);
        if (faInserts.length > 0) {
          await supabase.from('league_free_agents').insert(faInserts as any[]);
        }
      }
      if (names.length > 0) {
        await supabase
          .from('league_free_agents')
          .update({ status: 'signed' })
          .in('player_name', names)
          .eq('status', 'available');
      }
    } catch {
      // ignore if league_free_agents table is not created yet
    }

    return NextResponse.json({
      ok: true,
      leagueId,
      teamId: resolvedTeamId,
      teamAbbr,
      count: insertedRows.length,
      players: cleanPlayers,
      freeAgents: updatedFreeAgents,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update roster.' }, { status: 500 });
  }
}
