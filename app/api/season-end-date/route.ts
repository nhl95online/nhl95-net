import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : defaultSupabase;

function parseRulesJson(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, any>) };
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export async function GET(req: NextRequest) {
  try {
    const leagueIdParam = req.nextUrl.searchParams.get('leagueId') || '41';
    const leagueId = Number(leagueIdParam);
    if (!Number.isFinite(leagueId) || leagueId <= 0) {
      return NextResponse.json({ error: 'Invalid leagueId' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('leagues')
      .select('league_id, rules_json')
      .eq('league_id', leagueId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rules = parseRulesJson(data?.rules_json);
    const seasonEndDate = typeof rules.season_end_date === 'string' && rules.season_end_date.trim()
      ? rules.season_end_date.trim()
      : null;

    return NextResponse.json({ leagueId, seasonEndDate });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to read season end date' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const leagueId = Number(body?.leagueId);
    if (!Number.isFinite(leagueId) || leagueId <= 0) {
      return NextResponse.json({ error: 'Invalid leagueId' }, { status: 400 });
    }

    const rawEnd = body?.seasonEndDate;
    let normalizedEnd: string | null = null;
    if (typeof rawEnd === 'string' && rawEnd.trim()) {
      const parsed = new Date(rawEnd.trim());
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Invalid seasonEndDate format' }, { status: 400 });
      }
      normalizedEnd = parsed.toISOString();
    }

    const { data: existing, error: readErr } = await supabase
      .from('leagues')
      .select('league_id, rules_json')
      .eq('league_id', leagueId)
      .maybeSingle();

    if (readErr) {
      return NextResponse.json({ error: readErr.message }, { status: 500 });
    }

    if (!existing) {
      return NextResponse.json({ error: `League ${leagueId} not found` }, { status: 404 });
    }

    const updatedRules = parseRulesJson(existing.rules_json);
    if (normalizedEnd) {
      updatedRules.season_end_date = normalizedEnd;
    } else {
      delete updatedRules.season_end_date;
    }

    const { error: updateErr } = await supabase
      .from('leagues')
      .update({ rules_json: updatedRules })
      .eq('league_id', leagueId);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      leagueId,
      seasonEndDate: normalizedEnd,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update season end date' }, { status: 500 });
  }
}
