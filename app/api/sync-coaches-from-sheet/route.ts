import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : defaultSupabase;

interface SheetCoachEntry {
  teamAbbr: string;
  coachName: string;
  discordHandle?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const leagueId = Number(body?.leagueId || 41);
    let entries: SheetCoachEntry[] = Array.isArray(body?.coaches) ? body.coaches : [];

    if (entries.length === 0) {
      const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
      if (!webhookUrl) {
        return NextResponse.json(
          { error: 'GOOGLE_SHEETS_WEBHOOK_URL is not configured and no coaches array was provided.' },
          { status: 400 }
        );
      }
      const sep = webhookUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${webhookUrl}${sep}action=get_coaches`, { cache: 'no-store' });
      if (!res.ok) {
        return NextResponse.json(
          { error: `Failed to fetch coaches from Google Sheets (HTTP ${res.status}).` },
          { status: 502 }
        );
      }
      const json = await res.json();
      entries = Array.isArray(json?.coaches) ? json.coaches : [];
    }

    if (entries.length === 0) {
      return NextResponse.json({ success: true, updated: 0, message: 'No coach rows found in sheet.' });
    }

    const [{ data: teamsRows }, { data: coachesRows }] = await Promise.all([
      supabase.from('league_teams').select('team_id, abbreviation, team_name, coach_id').eq('league_id', leagueId),
      supabase.from('league_coaches').select('coach_id, coach_name, discord_handle'),
    ]);

    const teamByAbbr = new Map<string, any>();
    (teamsRows || []).forEach((t: any) => {
      if (t.abbreviation) teamByAbbr.set(String(t.abbreviation).trim().toUpperCase(), t);
    });

    const coachByName = new Map<string, any>();
    let maxCoachId = 0;
    (coachesRows || []).forEach((c: any) => {
      const cid = Number(c.coach_id || 0);
      if (cid > maxCoachId) maxCoachId = cid;
      if (c.coach_name) coachByName.set(String(c.coach_name).trim().toLowerCase(), c);
    });

    const updates: Array<{ teamAbbr: string; coachName: string; coachId: number }> = [];

    for (const item of entries) {
      const abbr = String(item.teamAbbr || '').trim().toUpperCase();
      const cName = String(item.coachName || '').trim();
      if (!abbr || !cName) continue;

      const team = teamByAbbr.get(abbr);
      if (!team) continue;

      let coachRow = coachByName.get(cName.toLowerCase());
      if (!coachRow) {
        maxCoachId += 1;
        const insertPayload: Record<string, any> = {
          coach_id: maxCoachId,
          coach_name: cName,
        };
        if (item.discordHandle) insertPayload.discord_handle = String(item.discordHandle).trim();
        const { data: created, error: createErr } = await supabase
          .from('league_coaches')
          .insert(insertPayload)
          .select('coach_id, coach_name')
          .maybeSingle();
        if (!createErr && created) {
          coachRow = created;
          coachByName.set(cName.toLowerCase(), coachRow);
        }
      }

      if (coachRow?.coach_id && Number(team.coach_id) !== Number(coachRow.coach_id)) {
        const { error: updErr } = await supabase
          .from('league_teams')
          .update({ coach_id: Number(coachRow.coach_id) })
          .eq('team_id', Number(team.team_id))
          .eq('league_id', leagueId);
        if (!updErr) {
          updates.push({ teamAbbr: abbr, coachName: cName, coachId: Number(coachRow.coach_id) });
        }
      }
    }

    return NextResponse.json({
      success: true,
      leagueId,
      checked: entries.length,
      updated: updates.length,
      updates,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to sync coaches from sheet' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
