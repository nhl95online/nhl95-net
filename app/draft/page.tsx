"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';
import { 
  Trophy, Clock, CheckCircle2, Search, Filter, Sparkles, UserCheck, 
  AlertCircle, ChevronDown, ChevronRight, Layers, ArrowRight, Shield, 
  Flame, ExternalLink, RefreshCw, Send, PlusCircle, HelpCircle, Eye,
  SlidersHorizontal, Check, Award, Calendar, Star, Lock, Unlock, Timer,
  Users, MessageSquare, X
} from 'lucide-react';
import { useCoachAuth } from '@/lib/coach-auth';
import { getDraftPickValue, buildTradedPickOwnersMap, sortTeamsBestFirst } from '@/lib/draftPickValues';
import CoachLockOverlay from '@/components/CoachLockOverlay';
import ActiveRostersFuturesView from '@/components/ActiveRostersFuturesView';
import {
  W_LEAGUE_GOALIES,
  W_LEAGUE_SKATERS,
  W_LEAGUE_POSITION_COUNTS,
  O_LEAGUE_GOALIES,
  O_LEAGUE_SKATERS,
  O_LEAGUE_POSITION_COUNTS,
  TEAM_CITY_ALIASES,
  W_LEAGUE_COACH_MAP,
  matchTeamFromList
} from '@/lib/seasons';

interface SeasonOption {
  leagueId: string;
  seasonBadge: string;
  seasonName: string;
  leagueType: string;
  year: number;
  draftDate?: string | null;
  status?: string | null;
  draftStarted?: boolean;
}

interface DraftData {
  id?: string | number;
  draftId?: number;
  team: string;
  teamId?: string | number;
  coachId?: string | number | null;
  coachName?: string | null;
  rd: number;
  pk: number;
  player: string;
  playerId?: string | number;
  pos: string | null;
  ovr: number | null;
  transaction: string;
  logo: string;
  year: number;
  leagueId: string;
  seasonBadge: string;
  seasonName: string;
  leagueType: string;
  ratings?: Record<string, any>;
  playerInfo?: Record<string, any>;
  isSubmitted?: boolean;
}

interface DatabasePlayer {
  player_id: number | string;
  player_name: string;
  pos: string;
  team_default: string;
  orig_nhl_team?: string;
  rookie?: boolean;
  isFreeAgent?: boolean;
  isDroppedFa?: boolean;
  droppedFromTeam?: string;
  prospectType?: 'ROOKIE' | 'FREE AGENT';
  ratings?: Record<string, any>;
  player_info?: Record<string, any>;
  star_rating?: number | null;
  ovr: number;
}

interface TeamInfo {
  team_id: number;
  team_name: string;
  abbreviation: string;
  logo_url: string | null;
  league_id: number;
  coach_id?: number | null;
  coach_name?: string | null;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://prdfunbzqsvqlyiwmuqp.supabase.co';
const PORTRAIT_BUCKET = "nhl%20players";

const LEAGUE_LOGOS: Record<string, { name: string; logoUrl: string; fallbackUrl?: string }> = {
  W: {
    name: 'W League',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/WN95HL.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/WN95HL.png'
  },
  Q: {
    name: 'The Q',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/TheQ.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/TheQ.png'
  },
  O: {
    name: 'Original 6',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png'
  },
  V: {
    name: 'Vintage',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Vintage.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/Vintage.png'
  },
  G: {
    name: 'Golden Era',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/GoldenEra.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/Golden%20Era.png'
  }
};

// Known accurate base seasons mapping
export const KNOWN_LEAGUE_SEASON_MAP: Record<number | string, { badge: string; prefix: string; year: number; name: string }> = {
  1: { badge: 'W01 (1995)', prefix: 'W', year: 1995, name: 'W League - Season 1 (1995)' },
  2: { badge: 'W02 (1996)', prefix: 'W', year: 1996, name: 'W League - Season 2 (1996)' },
  3: { badge: 'W03 (1997)', prefix: 'W', year: 1997, name: 'W League - Season 3 (1997)' },
  4: { badge: 'W04 (1998)', prefix: 'W', year: 1998, name: 'W League - Season 4 (1998)' },
  5: { badge: 'Q01 (1995)', prefix: 'Q', year: 1995, name: 'The Q - Season 1 (1995)' },
  6: { badge: 'W05 (1999)', prefix: 'W', year: 1999, name: 'W League - Season 5 (1999)' },
  7: { badge: 'Q02 (1996)', prefix: 'Q', year: 1996, name: 'The Q - Season 2 (1996)' },
  8: { badge: 'Q03 (1996)', prefix: 'Q', year: 1996, name: 'The Q - Season 3 (1996)' },
  9: { badge: 'W06 (2000)', prefix: 'W', year: 2000, name: 'W League - Season 6 (2000)' },
  10: { badge: 'Q04 (1997)', prefix: 'Q', year: 1997, name: 'The Q - Season 4 (1997)' },
  11: { badge: 'W07 (2001)', prefix: 'W', year: 2001, name: 'W League - Season 7 (2001)' },
  12: { badge: 'Q05 (1997)', prefix: 'Q', year: 1997, name: 'The Q - Season 5 (1997)' },
  13: { badge: 'Q06 (1997)', prefix: 'Q', year: 1997, name: 'The Q - Season 6 (1997)' },
  14: { badge: 'W08 (2002)', prefix: 'W', year: 2002, name: 'W League - Season 8 (2002)' },
  15: { badge: 'Q07 (1997)', prefix: 'Q', year: 1997, name: 'The Q - Season 7 (1997)' },
  16: { badge: 'G01 (1980)', prefix: 'G', year: 1980, name: 'Golden Era (1980)' },
  17: { badge: 'Q08 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 8 (1998)' },
  18: { badge: 'W09 (2003)', prefix: 'W', year: 2003, name: 'W League - Season 9 (2003)' },
  19: { badge: 'Q09 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 9 (1998)' },
  20: { badge: 'V01 (1917)', prefix: 'V', year: 1917, name: 'Vintage (1917)' },
  21: { badge: 'Q10 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 10 (1998)' },
  22: { badge: 'W10 (2004)', prefix: 'W', year: 2004, name: 'W League - Season 10 (2004)' },
  23: { badge: 'Q11 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 11 (1998)' },
  24: { badge: 'W11 (2005)', prefix: 'W', year: 2005, name: 'W League - Season 11 (2005)' },
  25: { badge: 'Q12 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 12 (1998)' },
  26: { badge: 'Q13 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 13 (1998)' },
  27: { badge: 'Q14 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 14 (1998)' },
  28: { badge: 'W12 (2006)', prefix: 'W', year: 2006, name: 'W League - Season 12 (2006)' },
  29: { badge: 'Q15 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 15 (1998)' },
  30: { badge: 'Q16 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 16 (1998)' },
  31: { badge: 'W13 (2007)', prefix: 'W', year: 2007, name: 'W League - Season 13 (2007)' },
  32: { badge: 'Q17 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 17 (1998)' },
  33: { badge: 'W14 (2008)', prefix: 'W', year: 2008, name: 'W League - Season 14 (2008)' },
  34: { badge: 'Q18 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 18 (1998)' },
  35: { badge: 'W15 (2009)', prefix: 'W', year: 2009, name: 'W League - Season 15 (2009)' },
  36: { badge: 'Q19 (1998)', prefix: 'Q', year: 1998, name: 'The Q - Season 19 (1998)' },
  37: { badge: 'W16 (2010)', prefix: 'W', year: 2010, name: 'W League - Season 16 (2010)' },
  38: { badge: 'W17 (2012)', prefix: 'W', year: 2012, name: 'W League - Season 17 (2012)' },
  39: { badge: 'O01 (1927)', prefix: 'O', year: 1927, name: 'Original 6 (1927)' },
  40: { badge: 'W18 (2013)', prefix: 'W', year: 2013, name: 'W League - Season 18 (2013)' },
  41: { badge: 'W19 (2014)', prefix: 'W', year: 2014, name: 'W League - Season 19 (2014)' },
  42: { badge: 'W20 (2015)', prefix: 'W', year: 2015, name: 'W League - Season 20 (2015)' },
  43: { badge: 'W21 (2016)', prefix: 'W', year: 2016, name: 'W League - Season 21 (2016)' },
  44: { badge: 'W22 (2017)', prefix: 'W', year: 2017, name: 'W League - Season 22 (2017)' },
  45: { badge: 'W23 (2018)', prefix: 'W', year: 2018, name: 'W League - Season 23 (2018)' },
  46: { badge: 'W24 (2019)', prefix: 'W', year: 2019, name: 'W League - Season 24 (2019)' },
  47: { badge: 'W25 (2020)', prefix: 'W', year: 2020, name: 'W League - Season 25 (2020)' },
  48: { badge: 'W26 (2021)', prefix: 'W', year: 2021, name: 'W League - Season 26 (2021)' },
  49: { badge: 'W27 (2022)', prefix: 'W', year: 2022, name: 'W League - Season 27 (2022)' },
  50: { badge: 'W28 (2023)', prefix: 'W', year: 2023, name: 'W League - Season 28 (2023)' },
  51: { badge: 'W29 (2024)', prefix: 'W', year: 2024, name: 'W League - Season 29 (2024)' },
  52: { badge: 'W30 (2025)', prefix: 'W', year: 2025, name: 'W League - Season 30 (2025)' },
  53: { badge: 'W31 (2026)', prefix: 'W', year: 2026, name: 'W League - Season 31 (2026)' },
  54: { badge: 'O02 (1928)', prefix: 'O', year: 1928, name: 'Original 6 - Season 2 (1928)' },
  55: { badge: 'O03 (1929)', prefix: 'O', year: 1929, name: 'Original 6 - Season 3 (1929)' },
  56: { badge: 'O04 (1930)', prefix: 'O', year: 1930, name: 'Original 6 - Season 4 (1930)' }
};

// Helper: Dynamically resolve accurate season badge, prefix, and year for ANY league_id (including 41+, O02, etc.)
const resolveSeasonInfo = (leagueId: number | string, dbLeagueName?: string, dbYear?: number): { badge: string; prefix: string; year: number; name: string } => {
  const numId = Number(leagueId);

  // 1. If dbLeagueName explicitly gives an O-league or custom level (e.g. "O02", "O03"), prioritize it
  if (dbLeagueName && /^O0*[2-9]/i.test(dbLeagueName.trim())) {
    const codeMatch = dbLeagueName.trim().match(/^O0*(\d+)/i);
    const sNum = codeMatch ? parseInt(codeMatch[1], 10) : 2;
    const yr = dbYear || (1926 + sNum);
    return {
      badge: `O${String(sNum).padStart(2, '0')} (${yr})`,
      prefix: 'O',
      year: yr,
      name: `Original 6 - Season ${sNum} (${yr})`
    };
  }

  // 2. Check known base map
  if (!isNaN(numId) && KNOWN_LEAGUE_SEASON_MAP[numId]) {
    const known = KNOWN_LEAGUE_SEASON_MAP[numId];
    if (dbLeagueName && dbLeagueName.includes('(') && /^[A-Z]+\d+/i.test(dbLeagueName.trim())) {
      return { ...known, badge: dbLeagueName.trim() };
    }
    return known;
  }

  // 2. Parse from dynamic dbLeagueName if provided (e.g. "W19", "O02", "W19 (2025)", "Original 6 - Season 2")
  let prefix = 'W';
  let seasonNumber = numId || 1;
  let year = dbYear || new Date().getFullYear();

  if (dbLeagueName) {
    const trimmed = dbLeagueName.trim();
    // Check if starts with a code like W19, O02, Q20, V02, G02
    const codeMatch = trimmed.match(/^([A-Za-z]+)\s*0*(\d+)/);
    if (codeMatch) {
      prefix = codeMatch[1].toUpperCase();
      seasonNumber = parseInt(codeMatch[2], 10);
    } else if (trimmed.toUpperCase().includes('ORIGINAL')) {
      prefix = 'O';
    } else if (trimmed.toUpperCase().includes('VINTAGE')) {
      prefix = 'V';
    } else if (trimmed.toUpperCase().includes('GOLDEN')) {
      prefix = 'G';
    } else if (trimmed.toUpperCase().includes('THE Q') || trimmed.toUpperCase().startsWith('Q')) {
      prefix = 'Q';
    }

    const yrMatch = trimmed.match(/\b(19\d\d|20\d\d)\b/);
    if (yrMatch) year = parseInt(yrMatch[1], 10);
  } else if (!isNaN(numId) && numId > 40) {
    // Dynamic formula for upcoming W-League seasons beyond 40 (e.g. 41 -> W19, 42 -> W20)
    prefix = 'W';
    seasonNumber = numId - 22; // 40 is W18 -> 41 is W19
    year = 2013 + (numId - 40);
  }

  const badge = `${prefix}${String(seasonNumber).padStart(2, '0')} (${year})`;
  const name = dbLeagueName || `${prefix === 'O' ? 'Original 6' : prefix === 'Q' ? 'The Q' : 'W League'} - Season ${seasonNumber} (${year})`;

  return { badge, prefix, year, name };
};

const parsePlayerOvr = (ratings: any): number | null => {
  if (!ratings) return null;
  try {
    const r = typeof ratings === 'string' ? JSON.parse(ratings) : ratings;
    const candidates = [r?.Ovr, r?.OVR, r?.OVERALL, r?.overall, r?.Overall, r?.ovr];
    for (const c of candidates) {
      const n = Number(c);
      if (!isNaN(n) && n > 0) return n;
    }
    return null;
  } catch {
    return null;
  }
};

const DRAFT_WEIGHT_LOOKUP = [120, 132, 140, 148, 156, 164, 172, 180, 188, 196, 204, 212, 220, 228, 236, 244, 252, 260];

const parseRatingJsonObj = (val: any): Record<string, any> => {
  if (!val) return {};
  if (typeof val === 'object') return val;
  try {
    let parsed = JSON.parse(val);
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {}
    }
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

const getDraftRatingVal = (ratingsObj: any, ...aliases: string[]): number => {
  if (!ratingsObj) return 0;
  const r = typeof ratingsObj === 'string' ? parseRatingJsonObj(ratingsObj) : ratingsObj;
  if (!r || typeof r !== 'object') return 0;
  for (const a of aliases) {
    if (r[a] !== undefined && r[a] !== null && r[a] !== '') {
      const num = Number(r[a]);
      if (!isNaN(num)) return num;
    }
  }
  const normAliases = aliases.map((a) => a.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const [key, val] of Object.entries(r)) {
    const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normAliases.includes(cleanKey)) {
      const num = Number(val);
      if (!isNaN(num)) return num;
    }
  }
  return 0;
};

const toDraftScaleLevel = (val: any): number => {
  const n = Number(val);
  if (isNaN(n) || n <= 0) return 0;
  if (n <= 6) return Math.round(n);
  if (n < 29) return 0;
  if (n <= 38) return 1;
  if (n <= 47) return 2;
  if (n <= 62) return 3;
  if (n <= 80) return 4;
  if (n <= 98) return 5;
  return 6;
};

const toDraftStickHandlingLevel = (val: any): number => {
  const n = Number(val);
  if (isNaN(n) || n <= 0) return 0;
  if (n <= 2) return 1;
  if (n <= 5) return 2;
  if (n <= 8) return 3;
  if (n <= 11) return 4;
  if (n <= 14) return 5;
  if (n <= 15) return 6;
  return toDraftScaleLevel(n);
};

const getDraftHeatmapBadgeStyle = (level: number): { bg: string; text: string; border: string } => {
  switch (level) {
    case 6: return { bg: '#15803d', text: '#ffffff', border: '#14532d' }; // Highest: Deep Green
    case 5: return { bg: '#22c55e', text: '#ffffff', border: '#15803d' }; // High: Bright Green
    case 4: return { bg: '#f59e0b', text: '#000000', border: '#b45309' }; // Middle-High: Amber-Orange
    case 3: return { bg: '#ea580c', text: '#ffffff', border: '#9a3412' }; // Middle: Orange
    case 2: return { bg: '#ef4444', text: '#ffffff', border: '#991b1b' }; // Low: Red
    case 1: return { bg: '#b91c1c', text: '#ffffff', border: '#7f1d1d' }; // Lowest (1): Dark Red
    default: return { bg: '#fecaca', text: '#991b1b', border: '#ef4444' }; // 0 / '-': Soft Red
  }
};

const getDraftOvrBadgeStyle = (ovrVal: any): { bg: string; text: string; border: string } => {
  const n = Number(ovrVal);
  if (isNaN(n) || n <= 0) return { bg: '#fecaca', text: '#991b1b', border: '#ef4444' };
  if (n >= 85) return { bg: '#15803d', text: '#ffffff', border: '#14532d' };
  if (n >= 75) return { bg: '#22c55e', text: '#ffffff', border: '#15803d' };
  if (n >= 65) return { bg: '#f59e0b', text: '#000000', border: '#b45309' };
  if (n >= 55) return { bg: '#ea580c', text: '#ffffff', border: '#9a3412' };
  if (n >= 45) return { bg: '#ef4444', text: '#ffffff', border: '#991b1b' };
  return { bg: '#b91c1c', text: '#ffffff', border: '#7f1d1d' };
};

const extractDraftPlayerRatings = (ratingsRaw: any, playerInfoRaw: any, posRaw: string | null | undefined, fallbackOvr?: number | null) => {
  const r = parseRatingJsonObj(ratingsRaw);
  const info = parseRatingJsonObj(playerInfoRaw);
  const combined = { ...info, ...r };
  const cleanPos = String(posRaw || info?.pos || 'F').trim().toUpperCase();
  const isG = cleanPos === 'G' || cleanPos.includes('GOAL') || cleanPos.includes('GK');
  const ovr = parsePlayerOvr(r) || parsePlayerOvr(info) || fallbackOvr || 0;

  // Weight
  const rawWgt = getDraftRatingVal(combined, 'Weight', 'Wgt', 'wgt', 'WGT', 'weight', 'wt');
  let weightLbs: string | number = '-';
  if (rawWgt > 0) {
    if (rawWgt > 50) {
      weightLbs = Math.round(rawWgt);
    } else {
      const idx = Math.max(0, Math.min(DRAFT_WEIGHT_LOOKUP.length - 1, Math.round(rawWgt)));
      weightLbs = DRAFT_WEIGHT_LOOKUP[idx];
    }
  }

  // Handedness
  let hand = isG ? 'R' : 'L';
  for (const [k, v] of Object.entries(combined)) {
    if (v === undefined || v === null || v === '') continue;
    const ck = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (['hand', 'shoots', 'handedness', 'catch', 'catches', 'shoot', 'shot', 'h'].includes(ck)) {
      const sv = String(v).trim().toUpperCase();
      if (sv === '0' || sv.startsWith('L')) { hand = 'L'; break; }
      if (sv === '1' || sv.startsWith('R')) { hand = 'R'; break; }
    }
  }

  if (isG) {
    const attrs = [
      { short: 'AGI', label: 'Agility', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Agility', 'Agl', 'Agi', 'agl', 'agi', 'AGL', 'AGI')) },
      { short: 'SPD', label: 'Speed', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Speed', 'Spd', 'spd', 'SPD')) },
      { short: 'OFA', label: 'Off Aware', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Off Aware', 'ofA', 'OfA', 'off_aware', 'OFA', 'off')) },
      { short: 'DFA', label: 'Def Aware', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Def Aware', 'dfA', 'DfA', 'def_aware', 'DFA', 'def')) },
      { short: 'PKC', label: 'Puck Control', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Puck Control', 'pkc', 'PkC', 'PKC', 'puck_control', 'control')) },
      { short: 'STR', label: 'Stick Right', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Stick Right', 'stR', 'StR', 'str', 'STR', 'stick_right')) },
      { short: 'STL', label: 'Stick Left', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Stick Left', 'stL', 'StL', 'stl', 'STL', 'stick_left')) },
      { short: 'GVR', label: 'Glove Right', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Glove Right', 'gvR', 'GvR', 'gvr', 'GVR', 'glove_right')) },
      { short: 'GVL', label: 'Glove Left', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Glove Left', 'gvL', 'GvL', 'gvl', 'GVL', 'glove_left')) }
    ];
    return { isG: true, pos: 'G', ovr, weightLbs, hand, attrs };
  }

  const sthRaw = Math.round(
    getDraftRatingVal(
      combined,
      'Stick Handling', 'stH', 'StH', 'sth', 'STH', 'st_h', 'ST_H', 'stick_handling',
      'Puck Control', 'puck_control', 'pkc', 'PkC', 'PKC', 'stick', 'sh', 'st'
    )
  );
  const attrs = [
    { short: 'AGI', label: 'Agility', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Agility', 'Agl', 'Agi', 'agl', 'agi', 'AGL', 'AGI')) },
    { short: 'SPD', label: 'Speed', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Speed', 'Spd', 'spd', 'SPD')) },
    { short: 'OFA', label: 'Off Aware', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Off Aware', 'ofA', 'OfA', 'off_aware', 'OFA', 'offense', 'off')) },
    { short: 'DFA', label: 'Def Aware', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Def Aware', 'dfA', 'DfA', 'def_aware', 'DFA', 'Defense', 'def')) },
    { short: 'SHP', label: 'Shot Power', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Shot Power', 'shPW', 'ShPW', 'shP', 'ShP', 'shp', 'SHP', 'Power', 'pwr')) },
    { short: 'SHA', label: 'Shot Accuracy', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Shot Accuracy', 'shA', 'ShA', 'sha', 'SHA', 'Accuracy', 'acc')) },
    { short: 'STH', label: 'Stick Handling', level: toDraftStickHandlingLevel(sthRaw), raw: sthRaw },
    { short: 'PAS', label: 'Passing', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Passing', 'Pas', 'pas', 'PAS', 'pass')) },
    { short: 'CHK', label: 'Checking', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Checking', 'ChK', 'chk', 'CHK', 'check')) },
    { short: 'AGR', label: 'Aggression', level: toDraftScaleLevel(getDraftRatingVal(combined, 'Aggression', 'Agr', 'agr', 'AGR', 'agg', 'Roughness', 'rgh')) }
  ];
  return { isG: false, pos: cleanPos || 'F', ovr, weightLbs, hand, attrs };
};

// Player Portrait Component
const PlayerPortrait = ({ name, className = "w-20 h-20" }: { name: string; className?: string }) => {
  const filename = (name || '').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
  const [imgSrc, setImgSrc] = useState(`${SUPABASE_URL}/storage/v1/object/public/${PORTRAIT_BUCKET}/${filename}.png`);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!name || name === 'N/A') {
      setHasError(true);
      return;
    }
    setHasError(false);
    setImgSrc(`${SUPABASE_URL}/storage/v1/object/public/${PORTRAIT_BUCKET}/${filename}.png`);
  }, [name, filename]);

  if (hasError || !name || name === 'N/A') {
    return (
      <div className={`${className} bg-neutral-900 border border-neutral-700 flex flex-col items-center justify-center text-neutral-400 shrink-0 font-sans shadow-inner`}>
        <UserCheck className="w-10 h-10 opacity-40 text-neutral-400" />
        <span className="text-[8px] uppercase font-bold tracking-wider mt-1 opacity-70">No Portrait</span>
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={name}
      className={`${className} object-cover bg-neutral-900 shrink-0`}
      onError={() => {
        if (imgSrc.endsWith('.png')) {
          setImgSrc(`${SUPABASE_URL}/storage/v1/object/public/${PORTRAIT_BUCKET}/${filename}.jpg`);
        } else {
          setHasError(true);
        }
      }}
    />
  );
};

// =========================================================================
// HOCKEY CARD SPOTLIGHT COMPONENT
// =========================================================================
function HockeyCardSpotlight({ draftItem, title = "OFFICIAL DRAFT CARD" }: { draftItem: DraftData | null; title?: string }) {
  if (!draftItem) {
    return (
      <div className="w-full max-w-[340px] mx-auto bg-gradient-to-b from-[#1c1f26] to-[#121418] text-white p-3.5 border-[3px] border-black rounded-xl shadow-[8px_8px_0px_rgba(0,0,0,1)] ring-1 ring-amber-400/30 text-center font-sans">
        <div className="border-2 border-dashed border-neutral-600/80 rounded-lg p-6 flex flex-col items-center justify-center min-h-[360px]">
          <Star className="w-10 h-10 text-amber-400/50 mb-3 animate-pulse" />
          <div className="text-xs font-black uppercase tracking-wider text-neutral-200 font-mono">
            ★ SPOTLIGHT CARD DECK ★
          </div>
          <p className="text-[11px] text-neutral-400 mt-1.5 italic max-w-[200px]">
            Click any pick on the draft floor to view their official hockey trading card!
          </p>
        </div>
      </div>
    );
  }

  const ratings = draftItem.ratings || {};
  const ovr = draftItem.ovr || 75;

  return (
    <div className="w-full max-w-[340px] mx-auto relative group">
      {/* 3D Trading Card Frame */}
      <div className="relative bg-gradient-to-b from-[#181a20] via-[#222630] to-[#0f1116] text-white p-3 sm:p-3.5 border-[3px] border-black rounded-xl shadow-[8px_8px_0px_rgba(0,0,0,1)] ring-1 ring-amber-400/60 overflow-hidden transition-all duration-200 hover:shadow-[10px_10px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5">
        
        {/* Holographic Header Foil Bar */}
        <div className="flex items-center justify-between border-b border-amber-400/40 pb-1.5 mb-2 font-mono text-[9px] uppercase tracking-wider">
          <div className="flex items-center gap-1.5 text-amber-300 font-black truncate">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{draftItem.seasonBadge}</span>
          </div>
          <span className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-black font-black px-2 py-0.5 rounded-xs font-sans tracking-tight text-[8px] shrink-0 border border-black/40 shadow-xs">
            {title}
          </span>
        </div>

        {/* Main Framed Photo Box */}
        <div className="relative bg-gradient-to-t from-black via-neutral-900 to-neutral-800 border-2 border-amber-400/70 rounded-md p-1 mb-2.5 overflow-hidden shadow-inner">
          
          {/* Top Left Foil Badge: Draft Round & Overall Pick */}
          <div className="absolute top-2 left-2 z-20 bg-black/85 backdrop-blur-xs border border-amber-400/90 px-2 py-0.5 rounded-xs text-[9px] font-mono font-black uppercase text-amber-300 shadow-md flex items-center gap-1">
            <span>RD {draftItem.rd}</span>
            <span className="text-white/40">&bull;</span>
            <span className="text-white">PK #{draftItem.pk}</span>
          </div>

          {/* Top Right Gold Foil OVR Star Badge */}
          {draftItem.ovr && (
            <div className="absolute top-2 right-2 z-20 bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 text-black border-2 border-black rounded-md px-2 py-0.5 text-center shadow-lg font-mono">
              <div className="text-[7px] font-black uppercase tracking-tighter leading-none text-black/80">OVR</div>
              <div className="text-base font-black leading-none">{draftItem.ovr}</div>
            </div>
          )}

          {/* Player Portrait */}
          <div className="relative w-full h-44 sm:h-48 flex items-center justify-center overflow-hidden rounded bg-neutral-950">
            <PlayerPortrait name={draftItem.player} className="w-full h-full object-cover" />
            
            {/* Vignette Shadow Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/25 pointer-events-none" />

            {/* Bottom Left Team Logo Foil Coin */}
            {draftItem.logo && (
              <div className="absolute bottom-2 left-2 z-20 w-10 h-10 bg-white/95 border-2 border-black rounded-full p-1 shadow-lg flex items-center justify-center ring-1 ring-amber-400">
                <img src={draftItem.logo} alt={draftItem.team} className="max-h-full max-w-full object-contain" />
              </div>
            )}

            {/* Position Ribbon on Photo */}
            {draftItem.pos && (
              <div className="absolute bottom-2 right-2 z-20 bg-black/90 border border-amber-400/80 text-amber-300 font-mono font-black text-[10px] px-2 py-0.5 rounded uppercase tracking-wider shadow-sm">
                POS: {draftItem.pos}
              </div>
            )}
          </div>
        </div>

        {/* Card Nameplate & Team Plate */}
        <div className="bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-900 border-2 border-amber-400/60 rounded p-2.5 mb-2 shadow-xs">
          <div className="text-[9px] font-mono uppercase font-bold text-amber-400 truncate tracking-wider">
            {draftItem.team}
          </div>
          <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white leading-tight truncate">
            {draftItem.player}
          </h2>
          <div className="text-[10px] font-sans text-neutral-300 truncate mt-0.5">
            <span className="text-neutral-400 font-bold">Pick Note:</span> {draftItem.transaction || 'Original Selection'}
          </div>
        </div>

        {/* Card Reverse / Scouting Attributes Matrix */}
        <div className="bg-black/70 border border-neutral-700/80 rounded p-2 mb-2 font-mono">
          <div className="flex justify-between items-center text-[8px] uppercase tracking-widest text-neutral-400 border-b border-neutral-800 pb-1 mb-1.5">
            <span className="flex items-center gap-1">
              <Star className="w-2.5 h-2.5 text-amber-400" />
              Scouting Ratings
            </span>
            <span className="text-amber-400 font-bold">1 - 6 Scale</span>
          </div>

          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
            <CardAttribute label="AGI" value={ratings.Agility || Math.round(ovr / 16)} />
            <CardAttribute label="SPD" value={ratings.Speed || Math.round(ovr / 16)} />
            <CardAttribute label="PWR" value={ratings['Shot Power'] || ratings.Power || Math.round(ovr / 17)} />
            <CardAttribute label="ACC" value={ratings['Shot Accuracy'] || ratings.Accuracy || Math.round(ovr / 17)} />
            <CardAttribute label="PAS" value={ratings.Passing || Math.round(ovr / 16)} />
            <CardAttribute label="DEF" value={ratings.Defense || Math.round(ovr / 17)} />
          </div>
        </div>

        {/* Card Quick Action Links */}
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-sans font-bold pt-0.5">
          <Link
            href={
              draftItem.player && draftItem.player !== 'N/A'
                ? `/players?q=${encodeURIComponent(draftItem.player)}${draftItem.playerId ? `&id=${encodeURIComponent(String(draftItem.playerId))}` : ''}`
                : '/players'
            }
            className="flex-1 bg-gradient-to-r from-amber-400 to-yellow-300 text-black py-1.5 px-2 text-center uppercase font-black hover:brightness-110 border border-black rounded-xs shadow-2xs flex items-center justify-center gap-1"
          >
            <Search className="w-3 h-3" />
            Player Profile
          </Link>
          <Link
            href={draftItem.teamId ? `/team/${draftItem.teamId}` : `/team`}
            className="flex-1 bg-neutral-800 text-white py-1.5 px-2 text-center uppercase font-bold hover:bg-neutral-700 border border-neutral-600 rounded-xs flex items-center justify-center gap-1"
          >
            <Shield className="w-3 h-3" />
            Team File
          </Link>
        </div>

      </div>
    </div>
  );
}

function CardAttribute({ label, value }: { label: string; value: any }) {
  const max = 6;
  const num = Math.max(1, Math.min(6, Math.round(Number(value) || 3)));
  const getColor = (v: number) => (v <= 2 ? "#ef4444" : v <= 4 ? "#f59e0b" : "#22c55e");

  return (
    <div className="flex items-center justify-between text-[9px] gap-1">
      <span className="text-neutral-400 font-bold w-7">{label}</span>
      <div className="flex gap-0.5 flex-1 max-w-[55px] bg-neutral-900 border border-neutral-700 p-0.5 rounded-2xs">
        {[...Array(max)].map((_, i) => (
          <div
            key={i}
            className="h-1.5 flex-1 rounded-3xs"
            style={{ backgroundColor: i < num ? getColor(num) : '#333333' }}
          />
        ))}
      </div>
      <span className="font-bold text-white w-3 text-right">{num}</span>
    </div>
  );
}

// =========================================================================
// MAIN DRAFT PAGE (Dynamic Discovery, Date Lock & Coach Turn Engine)
// =========================================================================
export default function DraftPage() {
  const { isLoggedIn, currentCoach, openLoginModal } = useCoachAuth();
  
  // Top-Level Mode: 'floor' (Draft Central), 'past' (Past Drafts Archive), 'capital' (Draft Capital), 'waivers' (Post-Draft Waivers), 'futures' (Active Rosters & Futures)
  const [activeTab, setActiveTab] = useState<'floor' | 'past' | 'capital' | 'prospects' | 'waivers' | 'futures'>('floor');

  // Core Data
  const [data, setData] = useState<DraftData[]>([]);
  const [seasons, setSeasons] = useState<SeasonOption[]>([]);
  const [teamsMap, setTeamsMap] = useState<Map<number, TeamInfo>>(new Map());
  const [coachHandlesMap, setCoachHandlesMap] = useState<Map<number, string>>(new Map());
  const [standingsRows, setStandingsRows] = useState<any[]>([]);
  // Prospect pool for the active draft (Rookies + Free Agents not on a team from the previous season)
  const [rookiePool, setRookiePool] = useState<DatabasePlayer[]>([]);
  const [rookiePoolLoading, setRookiePoolLoading] = useState(false);
  const [rookieYearOverride, setRookieYearOverride] = useState<number | null>(null);
  const [prospectSearch, setProspectSearch] = useState('');
  const [prospectPos, setProspectPos] = useState<string>('ALL');
  const [prospectStatus, setProspectStatus] = useState<'ALL' | 'AVAILABLE' | 'DRAFTED'>('ALL');
  const [prospectTypeFilter, setProspectTypeFilter] = useState<'ALL' | 'ROOKIE' | 'FREE_AGENT' | 'DROPPED_FA'>('ALL');
  // Expandable career rows for prospects (future seasons from league_player_database, loaded on demand)
  type ProspectCareerSeason = {
    year: number;
    ovr: number;
    weightLbs: string | number;
    hand: string;
    attrs: Array<{ short: string; label: string; level: number; raw?: number }>;
  };
  const [expandedProspectIds, setExpandedProspectIds] = useState<Set<string>>(new Set());
  const [prospectCareerById, setProspectCareerById] = useState<Record<string, ProspectCareerSeason[] | 'loading'>>({});
  const [topAvailSortCol, setTopAvailSortCol] = useState<string>('OVR');
  const [topAvailSortDir, setTopAvailSortDir] = useState<'desc' | 'asc'>('desc');
  const handleToggleTopAvailSort = (col: string) => {
    if (topAvailSortCol === col) {
      setTopAvailSortDir(prev => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setTopAvailSortCol(col);
      setTopAvailSortDir(col === 'PLAYER' || col === 'POS' || col === 'SH' || col === 'TYPE' ? 'asc' : 'desc');
    }
  };
  const sortDraftProspectList = (list: DatabasePlayer[]) => {
    const mult = topAvailSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const rA = extractDraftPlayerRatings(a.ratings, a.player_info, a.pos, a.ovr);
      const rB = extractDraftPlayerRatings(b.ratings, b.player_info, b.pos, b.ovr);
      const ovrA = Number(a.ovr ?? rA.ovr) || 0;
      const ovrB = Number(b.ovr ?? rB.ovr) || 0;

      if (topAvailSortCol === 'PLAYER') {
        return mult * (a.player_name || '').localeCompare(b.player_name || '');
      }
      if (topAvailSortCol === 'TYPE') {
        const rank = (p: DatabasePlayer) => (p.isDroppedFa ? 0 : p.isFreeAgent ? 1 : 2);
        const cmp = rank(a) - rank(b);
        if (cmp !== 0) return mult * cmp;
        return ovrB - ovrA;
      }
      if (topAvailSortCol === 'POS') {
        const cmp = (a.pos || '').localeCompare(b.pos || '');
        if (cmp !== 0) return mult * cmp;
        return ovrB - ovrA;
      }
      if (topAvailSortCol === 'SH') {
        const cmp = (rA.hand || '').localeCompare(rB.hand || '');
        if (cmp !== 0) return mult * cmp;
        return ovrB - ovrA;
      }
      if (topAvailSortCol === 'WGT') {
        const wA = Number(rA.weightLbs) || 0;
        const wB = Number(rB.weightLbs) || 0;
        if (wA !== wB) return mult * (wA - wB);
        return ovrB - ovrA;
      }
      if (topAvailSortCol === 'OVR') {
        if (ovrA !== ovrB) return mult * (ovrA - ovrB);
        return (a.player_name || '').localeCompare(b.player_name || '');
      }
      // Attribute column (AGI, SPD, OFA, DFA, SHP, SHA, STH, PAS, CHK, AGR, PKC, STR, STL, GVR, GVL)
      const attrA = rA.attrs.find(x => x.short === topAvailSortCol)?.level || 0;
      const attrB = rB.attrs.find(x => x.short === topAvailSortCol)?.level || 0;
      if (attrA !== attrB) return mult * (attrA - attrB);
      if (ovrA !== ovrB) return ovrB - ovrA;
      return (a.player_name || '').localeCompare(b.player_name || '');
    });
  };

  // Active Team Roster & Player Ratings lookup state
  const [allYearPlayersByNorm, setAllYearPlayersByNorm] = useState<Record<string, DatabasePlayer>>({});
  const [prevSeasonDbRosters, setPrevSeasonDbRosters] = useState<Array<{ team_id: number; player_id?: any; player_name: string }>>([]);
  const [leaguesRulesById, setLeaguesRulesById] = useState<Record<number, any>>({});
  const [rosterTeamOverrideId, setRosterTeamOverrideId] = useState<number | null>(null);
  const [rosterPosFilter, setRosterPosFilter] = useState<'ALL' | 'SKATERS' | 'GOALIES'>('ALL');
  const [showRosterCareerSeasons, setShowRosterCareerSeasons] = useState<boolean>(false);
  const [expandedRosterPlayerKeys, setExpandedRosterPlayerKeys] = useState<Set<string>>(new Set());
  const toggleRosterPlayerExpand = (playerKey: string) => {
    setExpandedRosterPlayerKeys(prev => {
      const next = new Set(prev);
      if (next.has(playerKey)) {
        next.delete(playerKey);
      } else {
        next.add(playerKey);
      }
      return next;
    });
  };
  const [rosterCareerByNorm, setRosterCareerByNorm] = useState<
    Record<
      string,
      Array<{
        year: number;
        nhlTeam: string;
        pos: string;
        ovr: number;
        weightLbs: string | number;
        hand: string;
        attrs: Array<{ short: string; label: string; level: number; raw?: number }>;
      }>
    >
  >({});

  // Draft order generator (draft rounds worst -> best; waivers moved to dedicated Waivers tab)
  const [draftRoundsInput, setDraftRoundsInput] = useState(2);
  const [waiverRoundsInput, setWaiverRoundsInput] = useState(0);
  const [waiverOrderMode, setWaiverOrderMode] = useState<'BEST_FIRST' | 'WORST_FIRST'>('BEST_FIRST');
  const [waiverPriorityOffset, setWaiverPriorityOffset] = useState<number>(0);
  const [claimingWaiverPlayerId, setClaimingWaiverPlayerId] = useState<string | null>(null);
  const [waiverSearch, setWaiverSearch] = useState<string>('');
  const [waiverPosFilter, setWaiverPosFilter] = useState<string>('ALL');
  const [waiverTypeFilter, setWaiverTypeFilter] = useState<'ALL' | 'DROPPED_FA' | 'FREE_AGENT' | 'ROOKIE'>('ALL');
  const [waiverSortCol, setWaiverSortCol] = useState<string>('OVR');
  const [waiverSortDir, setWaiverSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedWaiverTeamId, setSelectedWaiverTeamId] = useState<number | null>(null);
  const [isGeneratingOrder, setIsGeneratingOrder] = useState(false);
  const [tradesRows, setTradesRows] = useState<any[]>([]);
  const [pickOwnerOverrides, setPickOwnerOverrides] = useState<Record<string, number>>({});
  const [capitalLeagueId, setCapitalLeagueId] = useState<string>('41');
  const [isUploadingCapital, setIsUploadingCapital] = useState(false);
  const [loading, setLoading] = useState(true);

  // Single Draft Selection State
  const [floorLeague, setFloorLeague] = useState<string>('W');
  const [floorLeagueId, setFloorLeagueId] = useState<string>('41'); // Defaults to upcoming W19 (2014) draft
  const [showCapital, setShowCapital] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoundFilter, setSelectedRoundFilter] = useState<'ALL' | '1' | '2' | '3' | '4+'>('ALL');
  const [podium, setPodium] = useState<DraftData | null>(null);

  // Past Single Draft Selection State
  const [pastLeagueType, setPastLeagueType] = useState<string>('W');
  const [pastLeagueId, setPastLeagueId] = useState<string>('1');
  const [pastSearchQuery, setPastSearchQuery] = useState<string>('');

  // Coach Submission Desk State
  const [coachSearch, setCoachSearch] = useState('');
  const [coachSelectedPlayer, setCoachSelectedPlayer] = useState<DatabasePlayer | null>(null);
  const [coachTransactionNote, setCoachTransactionNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const [overridePickSlot, setOverridePickSlot] = useState<DraftData | null>(null);

  // Countdown timer clock state for draft lock & per-pick clock window (Rd 1 = 10m, Rd 2+ = 5m)
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [pickClockStartMs, setPickClockStartMs] = useState<number>(Date.now());
  const [isPickClockPaused, setIsPickClockPaused] = useState<boolean>(false);
  const [pausedRemainingMs, setPausedRemainingMs] = useState<number | null>(null);

  // Interval ticker for live countdown
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. Dynamic Load of Drafts, New League IDs (41+, O02), Teams, Coaches, and Player DB
  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        // Fetch all relevant tables in parallel (paginate league_drafts past Supabase's 1000-row default limit)
        const [
          draftsPage1Res,
          draftsPage2Res,
          draftsPage3Res,
          teamsRes,
          coachesRes,
          leaguesRes,
          seasonsRes,
          standingsRes,
          tradesRes,
          statsRes,
          schedRes
        ] = await Promise.all([
          supabase
            .from('league_drafts')
            .select('*, league_player_database (*), league_teams (*)')
            .order('draft_id', { ascending: true })
            .range(0, 999),
          supabase
            .from('league_drafts')
            .select('*, league_player_database (*), league_teams (*)')
            .order('draft_id', { ascending: true })
            .range(1000, 1999),
          supabase
            .from('league_drafts')
            .select('*, league_player_database (*), league_teams (*)')
            .order('draft_id', { ascending: true })
            .range(2000, 2999),
          supabase.from('league_teams').select('*'),
          supabase.from('league_coaches').select('*'),
          supabase.from('leagues').select('*'),
          supabase.from('league_seasons').select('*'),
          supabase.from('league_standings').select('season_id, team_id, pts, w, gd, gf'),
          supabase.from('league_trades').select('*'),
          supabase.from('league_gamestats').select('game_id, home_score, away_score, game_meta, league_id, home_team_id, away_team_id, home_stats, away_stats'),
          supabase.from('league_schedule').select('game_id, home_score, away_score, game_meta, league_id, home_team_id, away_team_id, played')
        ]);

        const rawDrafts = [
          ...(draftsPage1Res.data || []),
          ...(draftsPage2Res.data || []),
          ...(draftsPage3Res.data || [])
        ];
        const rawTeams = teamsRes.data || [];
        const rawCoaches = coachesRes.data || [];
        const rawLeagues = leaguesRes.data || [];
        const rawSeasons = seasonsRes.data || [];
        const rawStandings = standingsRes.data || [];
        const rawStats = statsRes.data || [];
        const rawSched = schedRes.data || [];
        setTradesRows(tradesRes.data || []);
        const rulesMap: Record<number, any> = {};
        rawLeagues.forEach((l: any) => {
          const lid = Number(l.league_id);
          if (!lid || !l.rules_json) return;
          try {
            rulesMap[lid] =
              typeof l.rules_json === 'string' ? JSON.parse(l.rules_json) : l.rules_json;
          } catch {}
        });
        setLeaguesRulesById(rulesMap);

        // Compute live standings from league_gamestats & league_schedule (same formula as /standings), falling back to league_standings
        const liveBySeasonTeam = new Map<string, { season_id: number; team_id: number; gp: number; w: number; pts: number; gf: number; ga: number; gd: number }>();
        const ensureRec = (sId: number, tId: number) => {
          const key = `${sId}-${tId}`;
          let r = liveBySeasonTeam.get(key);
          if (!r) {
            r = { season_id: sId, team_id: tId, gp: 0, w: 0, pts: 0, gf: 0, ga: 0, gd: 0 };
            liveBySeasonTeam.set(key, r);
          }
          return r;
        };
        const resolveSeasonTeam = (rawId: any, sId: number): number | null => {
          const num = Number(rawId);
          if (!num || num === 999 || num === 0 || num === 68) return null;
          const direct = rawTeams.find((t: any) => Number(t.team_id) === num && Number(t.league_id) === sId);
          if (direct) return Number(direct.team_id);
          const matchTeam = rawTeams.find((t: any) => Number(t.team_id) === num || Number(t.coach_id) === num);
          if (matchTeam) {
            const seasonMatch = rawTeams.find((t: any) =>
              Number(t.league_id) === sId &&
              (
                (t.abbreviation && t.abbreviation.trim().toUpperCase() === (matchTeam.abbreviation || '').trim().toUpperCase()) ||
                (t.team_name && t.team_name.trim().toUpperCase() === (matchTeam.team_name || '').trim().toUpperCase()) ||
                (Number(t.coach_id) > 0 && Number(t.coach_id) === Number(matchTeam.coach_id))
              )
            );
            if (seasonMatch) return Number(seasonMatch.team_id);
          }
          return num;
        };
        const applyGameToStandings = (sId: number, rawHId: any, rawAId: any, homeScore: number, awayScore: number, gameMeta: any, statsObj?: any) => {
          if (!sId) return;
          const hId = resolveSeasonTeam(rawHId, sId);
          const aId = resolveSeasonTeam(rawAId, sId);
          if (!hId || !aId || hId === aId) return;
          let isOT = false;
          let isTie = false;
          if (gameMeta) {
            try {
              const meta = typeof gameMeta === 'string' ? JSON.parse(gameMeta) : gameMeta;
              isOT = meta.is_ot === true || meta.is_ot === 'true' || meta.is_ot === 1 || meta.is_ot === '1' || meta.isOT === true || meta.isOT === 'true' || meta.isOT === 1;
              isTie = meta.is_tie === true || meta.is_tie === 'true' || meta.is_tie === 1 || meta.is_tie === '1';
            } catch {
              const lowStr = String(gameMeta || '').toLowerCase();
              isOT = lowStr.includes('"is_ot":true') || lowStr.includes('"is_ot":"true"') || lowStr.includes('"is_ot":1') || lowStr.includes('"isot":true') || lowStr.includes('"isot":"true"');
              isTie = lowStr.includes('"is_tie":true') || lowStr.includes('"is_tie":"true"') || lowStr.includes('"is_tie":1');
            }
          }
          if (!isOT && statsObj) {
            try {
              const hStats = typeof statsObj.home_stats === 'string' ? JSON.parse(statsObj.home_stats) : statsObj.home_stats;
              const aStats = typeof statsObj.away_stats === 'string' ? JSON.parse(statsObj.away_stats) : statsObj.away_stats;
              if (Number(hStats?.home_ot_goals) > 0 || Number(aStats?.away_ot_goals) > 0 || Number(hStats?.home_ot_shots) > 0 || Number(aStats?.away_ot_shots) > 0) {
                isOT = true;
              }
            } catch {}
          }
          if (homeScore === awayScore && !isOT) isTie = true;
          const hRec = ensureRec(sId, hId);
          const aRec = ensureRec(sId, aId);
          hRec.gp += 1;
          aRec.gp += 1;
          hRec.gf += homeScore;
          hRec.ga += awayScore;
          hRec.gd = hRec.gf - hRec.ga;
          aRec.gf += awayScore;
          aRec.ga += homeScore;
          aRec.gd = aRec.gf - aRec.ga;
          if (isTie) {
            hRec.pts += 1;
            aRec.pts += 1;
          } else if (homeScore > awayScore) {
            hRec.w += 1;
            hRec.pts += 2;
            if (isOT) aRec.pts += 1;
          } else if (awayScore > homeScore) {
            aRec.w += 1;
            aRec.pts += 2;
            if (isOT) hRec.pts += 1;
          }
        };
        const seenGameIds = new Set<string>();
        rawStats.forEach((st: any) => {
          seenGameIds.add(`${st.league_id}-${String(st.game_id).trim()}`);
          applyGameToStandings(Number(st.league_id), st.home_team_id, st.away_team_id, Number(st.home_score) || 0, Number(st.away_score) || 0, st.game_meta, st);
        });
        rawSched.forEach((gm: any) => {
          const gKey = `${gm.league_id}-${String(gm.game_id).trim()}`;
          const rawPlayed = String(gm.played || '').trim().toLowerCase();
          const isPlayed = rawPlayed === 'true' || rawPlayed === '1' || rawPlayed === 'y';
          if (isPlayed && !seenGameIds.has(gKey) && gm.game_meta) {
            applyGameToStandings(Number(gm.league_id), gm.home_team_id, gm.away_team_id, Number(gm.home_score) || 0, Number(gm.away_score) || 0, gm.game_meta, gm);
          }
        });
        const seasonsWithLive = new Set<number>();
        liveBySeasonTeam.forEach(r => {
          if (r.gp > 0) seasonsWithLive.add(r.season_id);
        });
        const mergedStandings = [
          ...rawStandings.filter((s: any) => !seasonsWithLive.has(Number(s.season_id))),
          ...Array.from(liveBySeasonTeam.values())
        ];
        setStandingsRows(mergedStandings);

        // Build coaches map (ID -> Name & Discord Handle/ID)
        const coachMap = new Map<number, string>();
        const handlesMap = new Map<number, string>();
        rawCoaches.forEach((c: any) => {
          const id = Number(c.coach_id ?? c.id);
          const name = String(c.coach_name ?? c.name ?? `Coach #${id}`).trim();
          coachMap.set(id, name);
          const dHandle = String(c.discord_id ?? c.discord_handle ?? '').trim();
          if (dHandle) handlesMap.set(id, dHandle);
        });
        setCoachHandlesMap(handlesMap);

        // Build teams map with coach linkage
        const compiledTeamsMap = new Map<number, TeamInfo>();
        rawTeams.forEach((t: any) => {
          const tId = Number(t.team_id);
          const cId = t.coach_id ? Number(t.coach_id) : null;
          const cName = t.coach_name || (cId && coachMap.get(cId)) || null;

          compiledTeamsMap.set(tId, {
            team_id: tId,
            team_name: t.team_name || `Team #${tId}`,
            abbreviation: t.abbreviation || 'TM',
            logo_url: t.logo_url || null,
            league_id: Number(t.league_id) || 1,
            coach_id: cId,
            coach_name: cName
          });
        });
        setTeamsMap(compiledTeamsMap);

        const combinedSeasonMap = new Map<string, SeasonOption>();

        // 1. Populate Known League Seasons
        Object.entries(KNOWN_LEAGUE_SEASON_MAP).forEach(([lId, meta]) => {
          combinedSeasonMap.set(String(lId), {
            leagueId: String(lId),
            seasonBadge: meta.badge,
            seasonName: meta.name,
            leagueType: meta.prefix,
            year: meta.year
          });
        });

        // 2. Process leagues table from database (includes draft dates / rules_json / league_level)
        rawLeagues.forEach((l: any) => {
          const lId = String(l.league_id !== undefined ? l.league_id : (l.id || l.season_id));
          let draftDate = l.draft_date || l.draft_datetime || l.start_date || null;
          let draftStarted = false;
          if (l.rules_json) {
            try {
              const r = typeof l.rules_json === 'string' ? JSON.parse(l.rules_json) : l.rules_json;
              draftDate = draftDate || r.draft_date || r.draft_datetime || r.draft_time;
              draftStarted = r.draft_started === true || String(r.draft_started).toLowerCase() === 'true';
            } catch {}
          }

          const rawName = l.league_level || l.league_name || l.name;
          const rawYr = l.nhl_year || l.year;
          const resolved = resolveSeasonInfo(lId, rawName, rawYr);

          // If a DB row defines O02/O03/O04 under a custom league_id, remove the placeholder ID (54/55/56) to avoid duplicates
          for (const [k, v] of combinedSeasonMap.entries()) {
            if (k !== lId && v.seasonBadge === resolved.badge) {
              combinedSeasonMap.delete(k);
            }
          }

          combinedSeasonMap.set(lId, {
            leagueId: lId,
            seasonBadge: resolved.badge,
            seasonName: resolved.name,
            leagueType: resolved.prefix,
            year: resolved.year,
            draftDate,
            status: l.status || null,
            draftStarted
          });
        });

        // 3. Process league_seasons table from database
        rawSeasons.forEach((s: any) => {
          const sId = String(s.league_id !== undefined ? s.league_id : s.id);
          let draftDate = s.draft_date || s.draft_datetime || s.start_date || null;
          const resolved = resolveSeasonInfo(sId, s.season_name, s.year);
          if (!combinedSeasonMap.has(sId) || draftDate) {
            combinedSeasonMap.set(sId, {
              leagueId: sId,
              seasonBadge: resolved.badge,
              seasonName: resolved.name,
              leagueType: resolved.prefix,
              year: resolved.year,
              draftDate: draftDate || combinedSeasonMap.get(sId)?.draftDate
            });
          }
        });

        // 4. AUTO-DISCOVER ANY NEW LEAGUE_ID BEYOND 40 DIRECTLY FROM LEAGUE_DRAFTS (e.g. 41 for W19, O02, etc.)
        rawDrafts.forEach((d: any) => {
          if (d.league_id) {
            const lId = String(d.league_id);
            if (!combinedSeasonMap.has(lId)) {
              const resolved = resolveSeasonInfo(lId, "", Number(d.year));
              combinedSeasonMap.set(lId, {
                leagueId: lId,
                seasonBadge: resolved.badge,
                seasonName: resolved.name,
                leagueType: resolved.prefix,
                year: resolved.year,
                draftDate: d.draft_date || d.draft_datetime || null
              });
            }
          }
        });

        // Sort seasons by year / leagueId descending (highest/newest first)
        const seasonList = Array.from(combinedSeasonMap.values()).sort((a, b) => {
          if (b.year !== a.year) return b.year - a.year;
          return Number(b.leagueId) - Number(a.leagueId);
        });
        setSeasons(seasonList);

        // Auto-select upcoming W19 (41) draft by default, or newest available draft
        if (seasonList.length > 0) {
          const w19 = seasonList.find(s => s.leagueId === '41') || seasonList[0];
          setFloorLeague(w19.leagueType);
          setFloorLeagueId(w19.leagueId);
        }

        const w01 = seasonList.find(s => s.leagueId === '1') || seasonList[seasonList.length - 1];
        if (w01) {
          setPastLeagueType(w01.leagueType);
          setPastLeagueId(w01.leagueId);
        }

        // Parse Draft Records
        if (rawDrafts.length > 0) {
          const parsedDrafts: DraftData[] = rawDrafts.map((d: any, index: number) => {
            const p = d.league_player_database;
            const t = d.league_teams;
            const ovr = parsePlayerOvr(p?.ratings);

            const pName = p?.player_name || "";
            const isFilled = pName && pName !== "N/A" && pName !== "-";
            const rawYear = Number(d.year) || 1995;

            let resolvedLeagueId = String(d.league_id || t?.league_id || "");
            if (!resolvedLeagueId || resolvedLeagueId === "0" || !combinedSeasonMap.has(resolvedLeagueId)) {
              const teamAbbr = String(t?.abbreviation || "").toUpperCase();
              const isO6 = ['BOS', 'CHI', 'DET', 'DTC', 'MTL', 'NYR', 'TOR'].includes(teamAbbr) || rawYear === 1927;
              
              if (isO6 || rawYear === 1927) resolvedLeagueId = "39";
              else if (rawYear === 1917) resolvedLeagueId = "20";
              else if (rawYear === 1980) resolvedLeagueId = "16";
              else if (rawYear === 2013) resolvedLeagueId = "40";
              else {
                const match = seasonList.find(s => s.year === rawYear);
                resolvedLeagueId = match ? match.leagueId : "1";
              }
            }

            const seasonMeta: any = combinedSeasonMap.get(resolvedLeagueId) || resolveSeasonInfo(resolvedLeagueId, "", rawYear);
            const rawTeamId = d.team_id ?? t?.team_id;
            const teamIdNum = rawTeamId !== undefined && rawTeamId !== null ? Number(rawTeamId) : undefined;
            const teamDetails = teamIdNum ? compiledTeamsMap.get(teamIdNum) : undefined;

            return {
              id: d.id || `draft-${resolvedLeagueId}-${d.round}-${d.pick_number}-${index}`,
              draftId: d.draft_id !== undefined && d.draft_id !== null ? Number(d.draft_id) : undefined,
              team: teamDetails?.team_name || t?.team_name || "Unknown Team",
              teamId: teamIdNum,
              coachId: teamDetails?.coach_id || t?.coach_id || null,
              coachName: teamDetails?.coach_name || t?.coach_name || null,
              rd: Number(d.round) || 1,
              pk: Number(d.pick_number) || (index + 1),
              player: isFilled ? pName : "N/A",
              playerId: p?.player_id,
              pos: p?.pos || (isFilled ? "F" : null),
              ovr: ovr,
              transaction: d.transaction_type || (isFilled ? "Original Selection" : "Open Capital Slot"),
              logo: teamDetails?.logo_url || t?.logo_url || "",
              year: seasonMeta.year,
              leagueId: resolvedLeagueId,
              seasonBadge: seasonMeta.seasonBadge || seasonMeta.badge,
              seasonName: seasonMeta.seasonName || seasonMeta.name,
              leagueType: seasonMeta.leagueType || seasonMeta.prefix,
              ratings: p?.ratings || null,
              playerInfo: p?.player_info || null
            };
          });

          // Deduplicate any duplicate (leagueId, pk) slots (preferring rows with a selected player)
          const dedupedDraftsMap = new Map<string, DraftData>();
          parsedDrafts.forEach(item => {
            const slotKey = `${item.leagueId}-${item.pk}`;
            const existing = dedupedDraftsMap.get(slotKey);
            const itemHasPlayer = Boolean(item.player && item.player !== 'N/A' && item.player.trim() !== '');
            const existingHasPlayer = Boolean(existing?.player && existing.player !== 'N/A' && existing.player.trim() !== '');
            if (!existing || (itemHasPlayer && !existingHasPlayer)) {
              dedupedDraftsMap.set(slotKey, item);
            }
          });
          const uniqueParsedDrafts = Array.from(dedupedDraftsMap.values());

          // Sort drafts by league_id descending, then round, then pick
          uniqueParsedDrafts.sort((a, b) => {
            if (b.year !== a.year) return b.year - a.year;
            if (Number(b.leagueId) !== Number(a.leagueId)) return Number(b.leagueId) - Number(a.leagueId);
            if (a.rd !== b.rd) return a.rd - b.rd;
            return a.pk - b.pk;
          });

          setData(uniqueParsedDrafts);

          // Spotlight default: Pick #1
          const activeDraftPicks = uniqueParsedDrafts.filter(d => d.leagueId === seasonList[0]?.leagueId && d.player && d.player !== "N/A");
          if (activeDraftPicks.length > 0) {
            setPodium(activeDraftPicks[0]);
          } else {
            const firstValid = uniqueParsedDrafts.find(d => d.player && d.player !== "N/A");
            if (firstValid) setPodium(firstValid);
          }
        }

      } catch (err) {
        console.error("Failed to load draft floor:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  // Track which leagues have draft rows and which still have open pick slots
  const { completedDraftLeagues, openDraftLeagues } = useMemo(() => {
    const totalRowsByLeague = new Map<string, number>();
    const filledRowsByLeague = new Map<string, number>();
    const open = new Set<string>();

    data.forEach(d => {
      totalRowsByLeague.set(d.leagueId, (totalRowsByLeague.get(d.leagueId) || 0) + 1);
      const isPassed = /^passed\b/i.test(String(d.transaction || '').trim());
      const isEmpty = !isPassed && (!d.player || d.player === 'N/A' || d.player.trim() === '');
      if (isEmpty) {
        open.add(d.leagueId);
      } else {
        filledRowsByLeague.set(d.leagueId, (filledRowsByLeague.get(d.leagueId) || 0) + 1);
      }
    });

    const completed = new Set<string>();
    seasons.forEach(s => {
      const st = String(s.status || '').toLowerCase();
      if (st === 'completed' || st === 'complete') {
        completed.add(s.leagueId);
      }
    });

    totalRowsByLeague.forEach((totalCount, lId) => {
      const numId = Number(lId);
      const filledCount = filledRowsByLeague.get(lId) || 0;
      const sMeta = seasons.find(s => s.leagueId === lId);
      const lType = sMeta?.leagueType || (numId === 39 || numId >= 54 ? 'O' : 'W');
      const isHistoricalArchiveSeason =
        (lType === 'W' && numId <= 40) ||
        (lType === 'O' && numId === 39) ||
        (lType === 'Q' && numId < 36) ||
        numId === 16 ||
        numId === 20;

      if (isHistoricalArchiveSeason && filledCount > 0) {
        completed.add(lId);
        return;
      }

      // For modern drafts (41+), require all generated slots (or at least 2 full rounds) to be filled with 0 open slots
      const minExpectedSlots = lType === 'O' ? 12 : 50;
      if (!open.has(lId) && filledCount >= minExpectedSlots && totalCount >= minExpectedSlots) {
        completed.add(lId);
      }
    });

    return { completedDraftLeagues: completed, openDraftLeagues: open };
  }, [data, seasons]);

  // Parse traded future draft picks from league_trades (chronological by 'trade id')
  // Key: `${year}-${round}-${ORIG_TEAM_ABBR}` -> Value: `${CURRENT_OWNER_ABBR}`
  const tradedPickOwnersByAbbr = useMemo(() => buildTradedPickOwnersMap(tradesRows), [tradesRows]);

  // Active Drafts: Only show current active drafts whose preceding season is completed, and remove any draft once it is completed.
  // Future drafts (e.g. W20 2015, W21 2016, O03 1929) are excluded until their preceding season is completed.
  const activeDrafts = useMemo(() => {
    return seasons
      .filter(s => {
        if (completedDraftLeagues.has(s.leagueId)) return false;
        const numId = Number(s.leagueId);
        // Historical archive seasons belong in Past Drafts
        if (s.leagueType === 'W' && numId <= 40) return false;
        if (s.leagueType === 'O' && numId === 39) return false;
        if (s.leagueType === 'Q' && numId < 36) return false;
        if (numId === 16 || numId === 20) return false;

        // If Commissioner explicitly started this draft, it is active
        if (s.draftStarted) return true;

        // Current active drafts for W19 (2014) and O02 (1928)
        const isW19 = s.leagueId === '41' || s.seasonBadge.startsWith('W19');
        const isO02 = s.leagueId === '54' || s.seasonBadge.startsWith('O02');
        if (isW19 || isO02) return true;

        // For any future draft (e.g. W20 = 42, W21 = 43, O03 = 55), only show if its preceding season is completed
        const prevSeason = seasons
          .filter(ps => ps.leagueType === s.leagueType && Number(ps.leagueId) < numId)
          .sort((a, b) => Number(b.leagueId) - Number(a.leagueId))[0];
        if (!prevSeason) return false;

        const prevStatus = String(prevSeason.status || '').toLowerCase();
        const prevGamesPlayed = standingsRows
          .filter(r => Number(r.season_id) === Number(prevSeason.leagueId))
          .reduce((maxGp, r) => Math.max(maxGp, Number(r.gp) || 0), 0);
        const minCompletedGp = s.leagueType === 'O' ? 20 : 40;

        return (
          (prevStatus === 'completed' || prevStatus === 'complete') &&
          prevGamesPlayed >= minCompletedGp &&
          completedDraftLeagues.has(prevSeason.leagueId)
        );
      })
      .sort((a, b) => Number(a.leagueId) - Number(b.leagueId));
  }, [seasons, completedDraftLeagues, standingsRows]);

  // Filtered Season Options for Draft Floor & Past
  const availableFloorSeasons = useMemo(() => {
    const activeFiltered = activeDrafts.filter(
      s => floorLeague === 'ALL' || s.leagueType === floorLeague
    );
    if (activeFiltered.length > 0) return activeFiltered;
    return activeDrafts.length > 0
      ? activeDrafts
      : seasons.filter(s => floorLeague === 'ALL' || s.leagueType === floorLeague);
  }, [activeDrafts, seasons, floorLeague]);

  const availablePastSeasons = useMemo(() => {
    return seasons.filter(s => pastLeagueType === 'ALL' || s.leagueType === pastLeagueType);
  }, [seasons, pastLeagueType]);

  useEffect(() => {
    if (completedDraftLeagues.has(floorLeagueId) && activeDrafts.length > 0) {
      setFloorLeague(activeDrafts[0].leagueType);
      setFloorLeagueId(activeDrafts[0].leagueId);
    }
    if (!completedDraftLeagues.has(pastLeagueId) && completedDraftLeagues.size > 0) {
      const newestCompleted = seasons.find(s => completedDraftLeagues.has(s.leagueId));
      if (newestCompleted) {
        setPastLeagueType(newestCompleted.leagueType);
        setPastLeagueId(newestCompleted.leagueId);
      }
    }
  }, [completedDraftLeagues, activeDrafts, floorLeagueId, pastLeagueId, seasons]);

  const switchToDraft = (s: SeasonOption) => {
    setFloorLeague(s.leagueType);
    setFloorLeagueId(s.leagueId);
    setOverridePickSlot(null);
    setCoachSelectedPlayer(null);
    setCoachSearch('');
    setActiveTab(prev => (prev === 'past' ? 'floor' : prev));
  };

  const activeFloorSeasonMeta = useMemo(() => {
    return seasons.find(s => s.leagueId === floorLeagueId) || seasons[0];
  }, [seasons, floorLeagueId]);

  const activePastSeasonMeta = useMemo(() => {
    return seasons.find(s => s.leagueId === pastLeagueId) || seasons[0];
  }, [seasons, pastLeagueId]);

  // =========================================================================
  // ROOKIE & FREE AGENT PROSPECT POOL
  // Includes:
  //   1. All Rookies (rookie = true) from rookieClassYear
  //   2. All Players in rookieClassYear who are NOT on a team from the previous season, pegged as Free Agents
  // =========================================================================
  const rookieClassYear = rookieYearOverride ?? (activeFloorSeasonMeta?.year || 2014);

  useEffect(() => {
    setRookieYearOverride(null);
  }, [floorLeagueId]);

  useEffect(() => {
    let cancelled = false;

    const normalizeProspectName = (name: string) =>
      String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const normalizeWithFirstNameAlias = (name: string) => {
      const cleaned = String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[.'’-]/g, ' ')
        .replace(/\s+/g, ' ');
      const parts = cleaned.split(' ').filter(Boolean);
      if (parts.length < 2) return normalizeProspectName(name);
      const firstMap: Record<string, string> = {
        alexander: 'alex',
        michael: 'mike',
        matthew: 'matt',
        christopher: 'chris',
        nicholas: 'nick',
        niklas: 'nicklas',
        daniel: 'dan',
        steven: 'steve',
        stephen: 'steve',
        anthony: 'tony',
        thomas: 'tom',
        william: 'bill',
        robert: 'bob',
        edward: 'ed',
        joseph: 'joe',
        zachary: 'zach',
        bradley: 'brad',
        patrick: 'pat',
        samuel: 'sam',
        benjamin: 'ben',
        jonathan: 'jon',
        evgeny: 'evgeni'
      };
      const first = firstMap[parts[0]] || parts[0];
      return `${first}${parts.slice(1).join('')}`.replace(/[^a-z0-9]/g, '');
    };

    // Resolve the previous season's league_id for this draft class year
    const resolvePrevLeagueIdForYear = (yr: number): number => {
      const targetPrefix =
        yr >= 1920 && yr <= 1945
          ? 'O'
          : yr < 1920
            ? 'V'
            : rookieYearOverride === null && activeFloorSeasonMeta?.leagueType
              ? activeFloorSeasonMeta.leagueType
              : 'W';

      let bestLeagueId = targetPrefix === 'O' ? 39 : 40;
      let bestYear = -1;

      Object.entries(KNOWN_LEAGUE_SEASON_MAP).forEach(([idStr, meta]) => {
        const lid = Number(idStr);
        if (meta.prefix === targetPrefix && meta.year < yr) {
          if (meta.year > bestYear || (meta.year === bestYear && lid > bestLeagueId)) {
            bestYear = meta.year;
            bestLeagueId = lid;
          }
        }
      });

      seasons.forEach(s => {
        const lid = Number(s.leagueId);
        if (!isNaN(lid) && s.leagueType === targetPrefix && s.year < yr) {
          if (s.year > bestYear || (s.year === bestYear && lid > bestLeagueId)) {
            bestYear = s.year;
            bestLeagueId = lid;
          }
        }
      });

      return bestLeagueId;
    };

    async function loadRookies() {
      setRookiePoolLoading(true);
      const prevLeagueId = resolvePrevLeagueIdForYear(Number(rookieClassYear));
      const prevClassYear = Number(rookieClassYear) - 1;

      const [page1Res, page2Res, prevYrPage1Res, prevYrPage2Res, prevRostersRes, prevStatsRes, prevDraftsRes, leaguesRulesRes, dbFreeAgentsRes] = await Promise.all([
        supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .filter('player_info->>source_year', 'eq', String(rookieClassYear))
          .range(0, 999),
        supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .filter('player_info->>source_year', 'eq', String(rookieClassYear))
          .range(1000, 1999),
        supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .filter('player_info->>source_year', 'eq', String(prevClassYear))
          .range(0, 999)
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .filter('player_info->>source_year', 'eq', String(prevClassYear))
          .range(1000, 1999)
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('league_rosters')
          .select('player_id, player_name, team_id')
          .eq('league_id', prevLeagueId)
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('api_stats_with_names')
          .select('player_id, player_name')
          .eq('league_id', prevLeagueId)
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('league_drafts')
          .select('player_id, league_player_database(player_name)')
          .eq('league_id', prevLeagueId)
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('leagues')
          .select('league_id, rules_json')
          .in('league_id', [Number(prevLeagueId), Number(floorLeagueId)].filter(n => !isNaN(n) && n > 0))
          .then(r => r, () => ({ data: null, error: null })),
        supabase
          .from('league_free_agents')
          .select('player_id, player_name, pos, dropped_from_abbr')
          .eq('status', 'available')
          .then(r => r, () => ({ data: null, error: null }))
      ]);

      if (cancelled) return;
      if (page1Res.error) {
        console.error('Failed to load prospect pool:', page1Res.error.message);
      }

      const rawRows = [...(page1Res.data || []), ...(page2Res.data || [])];
      const prevYearRows = [...(prevYrPage1Res?.data || []), ...(prevYrPage2Res?.data || [])];

      // Build complete player lookup map (previous year first, then current draft year overrides so ratings reflect active ROM year)
      const fullLookup: Record<string, DatabasePlayer> = {};
      const registerInLookup = (p: any, preferOverwrite: boolean) => {
        const pName = String(p?.player_name || '').trim();
        if (!pName || pName.toUpperCase() === 'N/A') return;
        const ovr = parsePlayerOvr(p.ratings) || 0;
        const dbObj: DatabasePlayer = {
          player_id: p.player_id,
          player_name: pName,
          pos: p.pos || 'F',
          team_default: p.team_default || '',
          orig_nhl_team: p.player_info?.source_team || p.team_default || '',
          rookie: p.rookie === true || String(p.rookie).toLowerCase() === 'true',
          ratings: p.ratings,
          player_info: p.player_info,
          star_rating: p.star_rating,
          ovr
        };
        const norm = normalizeProspectName(pName);
        const alias = normalizeWithFirstNameAlias(pName);
        const idKey = `id:${p.player_id}`;
        if (preferOverwrite || !fullLookup[idKey]) fullLookup[idKey] = dbObj;
        if (norm && (preferOverwrite || !fullLookup[norm] || dbObj.ovr >= (fullLookup[norm]?.ovr || 0))) {
          fullLookup[norm] = dbObj;
        }
        if (alias && (preferOverwrite || !fullLookup[alias] || dbObj.ovr >= (fullLookup[alias]?.ovr || 0))) {
          fullLookup[alias] = dbObj;
        }
      };
      prevYearRows.forEach(p => registerInLookup(p, false));
      rawRows.forEach(p => registerInLookup(p, true));
      setAllYearPlayersByNorm(fullLookup);
      setPrevSeasonDbRosters(prevRostersRes.data || []);

      // Build lookup sets of players who were on a team in the previous season
      const prevRosterNamesSet = new Set<string>();
      const prevRosterAliasSet = new Set<string>();
      const prevRosterIdsSet = new Set<string>();

      const addRosteredPlayer = (name?: string | null, id?: string | number | null) => {
        if (id !== undefined && id !== null && String(id) !== '0' && String(id) !== '1') {
          prevRosterIdsSet.add(String(id));
        }
        const trimmed = String(name || '').trim();
        if (!trimmed || trimmed === '--' || trimmed.toUpperCase() === 'N/A') return;
        const norm = normalizeProspectName(trimmed);
        if (norm) prevRosterNamesSet.add(norm);
        const alias = normalizeWithFirstNameAlias(trimmed);
        if (alias) prevRosterAliasSet.add(alias);
      };

      // 1. Static season rosters for W18 (Season 40) / W17 (Season 38) and O01 (Season 39)
      if (prevLeagueId === 40 || prevLeagueId === 38) {
        Object.values(W_LEAGUE_GOALIES || {}).forEach(list => (list || []).forEach(n => addRosteredPlayer(n)));
        Object.values(W_LEAGUE_SKATERS || {}).forEach(list => (list || []).forEach(n => addRosteredPlayer(n)));
      } else if (prevLeagueId === 39) {
        Object.values(O_LEAGUE_GOALIES || {}).forEach(list => (list || []).forEach(n => addRosteredPlayer(n)));
        Object.values(O_LEAGUE_SKATERS || {}).forEach(list => (list || []).forEach(n => addRosteredPlayer(n)));
      }

      // 2. Database league_rosters for the previous season
      (prevRostersRes.data || []).forEach((r: any) => {
        if (Number(r.team_id) > 0) {
          addRosteredPlayer(r.player_name, r.player_id);
        }
      });

      // 3. Database api_stats_with_names & league_drafts for the previous season
      (prevStatsRes.data || []).forEach((s: any) => {
        addRosteredPlayer(s.player_name, s.player_id);
      });
      (prevDraftsRes.data || []).forEach((d: any) => {
        const dName = Array.isArray(d.league_player_database)
          ? d.league_player_database[0]?.player_name
          : d.league_player_database?.player_name;
        addRosteredPlayer(dName, d.player_id);
      });

      // Include any players explicitly dropped to Free Agency from League Rosters
      const droppedFreeAgentsNormSet = new Set<string>();
      const droppedFromByNorm = new Map<string, string>();
      const droppedFreeAgentsList: Array<{ playerName: string; pos: string; norm: string; droppedFrom?: string }> = [];
      (leaguesRulesRes?.data || []).forEach((lr: any) => {
        try {
          const parsed = typeof lr.rules_json === 'string' ? JSON.parse(lr.rules_json) : lr.rules_json;
          if (Array.isArray(parsed?.free_agents)) {
            parsed.free_agents.forEach((fa: any) => {
              const pName = String(fa?.playerName || '').trim();
              const fn = normalizeProspectName(pName);
              const fromTeam = String(fa?.droppedFrom || '').trim().toUpperCase();
              if (fn) {
                droppedFreeAgentsNormSet.add(fn);
                if (fromTeam) droppedFromByNorm.set(fn, fromTeam);
                if (!droppedFreeAgentsList.some((x) => x.norm === fn)) {
                  droppedFreeAgentsList.push({
                    playerName: pName,
                    pos: String(fa?.pos || 'F'),
                    norm: fn,
                    droppedFrom: fromTeam || undefined,
                  });
                }
              }
            });
          }
        } catch {}
      });

      (dbFreeAgentsRes?.data || []).forEach((fa: any) => {
        const pName = String(fa?.player_name || '').trim();
        const fn = normalizeProspectName(pName);
        const fromTeam = String(fa?.dropped_from_abbr || '').trim().toUpperCase();
        if (fn) {
          droppedFreeAgentsNormSet.add(fn);
          if (fromTeam) droppedFromByNorm.set(fn, fromTeam);
          if (!droppedFreeAgentsList.some((x) => x.norm === fn)) {
            droppedFreeAgentsList.push({
              playerName: pName,
              pos: String(fa?.pos || 'F'),
              norm: fn,
              droppedFrom: fromTeam || undefined,
            });
          }
        }
      });

      // Filter & classify players in rookieClassYear:
      // - Exclude players already on a team from the previous season (unless explicitly dropped to Free Agency)
      // - Keep Rookies (rookie === true) as ROOKIE
      // - Keep unrostered veterans (rookie !== true and not on a previous-season team) and peg them as FREE AGENT
      const dedupedByNormName = new Map<string, DatabasePlayer>();

      rawRows.forEach((p: any) => {
        const pName = String(p.player_name || '').trim();
        if (!pName || pName.toUpperCase() === 'N/A') return;

        const norm = normalizeProspectName(pName);
        const alias = normalizeWithFirstNameAlias(pName);
        const pIdStr = String(p.player_id);

        const isDroppedToFa = droppedFreeAgentsNormSet.has(norm) || droppedFreeAgentsNormSet.has(alias);
        const droppedFrom = droppedFromByNorm.get(norm) || droppedFromByNorm.get(alias);
        const isOnPrevSeasonTeam =
          prevRosterIdsSet.has(pIdStr) ||
          prevRosterNamesSet.has(norm) ||
          prevRosterAliasSet.has(alias);

        // Exclude anyone who was on a team in the previous season unless dropped to Free Agency
        if (isOnPrevSeasonTeam && !isDroppedToFa) return;

        const isRookie = !isDroppedToFa && (p.rookie === true || String(p.rookie).toLowerCase() === 'true');
        const isFreeAgent = !isRookie;
        const origTeam = p.player_info?.source_team || p.team_default || '';
        const ovr = parsePlayerOvr(p.ratings) || 0;
        if (ovr <= 0) return;

        const candidate: DatabasePlayer = {
          player_id: p.player_id,
          player_name: pName,
          pos: p.pos || 'F',
          team_default: isFreeAgent ? (droppedFrom ? `FA (ex-${droppedFrom})` : 'Free Agent') : (origTeam || 'Rookie'),
          orig_nhl_team: origTeam,
          rookie: isRookie,
          isFreeAgent,
          isDroppedFa: isDroppedToFa,
          droppedFromTeam: droppedFrom,
          prospectType: isFreeAgent ? 'FREE AGENT' : 'ROOKIE',
          ratings: p.ratings,
          player_info: p.player_info,
          star_rating: p.star_rating,
          ovr
        };

        const existing = dedupedByNormName.get(norm);
        if (!existing || candidate.ovr > existing.ovr || (candidate.rookie && !existing.rookie)) {
          dedupedByNormName.set(norm, candidate);
        }
      });

      // Guarantee every dropped free agent appears in the pool even if source_year had > 2000 rows or used prevClassYear
      const missingFa = droppedFreeAgentsList.filter((fa) => !dedupedByNormName.has(fa.norm));
      if (missingFa.length > 0) {
        const { data: extraFaRows } = await supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .in('player_name', missingFa.map((m) => m.playerName));

        (extraFaRows || []).forEach((p: any) => {
          const pName = String(p.player_name || '').trim();
          const norm = normalizeProspectName(pName);
          if (!norm) return;
          const srcYr = Number(p.player_info?.source_year || 0);
          // Only include released players who still have active ratings (>= rookieClassYear); otherwise retire & remove
          if (!srcYr || srcYr < Number(rookieClassYear)) return;
          const ovr = parsePlayerOvr(p.ratings) || 0;
          if (ovr <= 0) return;
          const droppedFrom = droppedFromByNorm.get(norm);
          const candidate: DatabasePlayer = {
            player_id: p.player_id,
            player_name: pName,
            pos: p.pos || 'F',
            team_default: droppedFrom ? `FA (ex-${droppedFrom})` : 'Free Agent',
            orig_nhl_team: p.player_info?.source_team || p.team_default || '',
            rookie: false,
            isFreeAgent: true,
            isDroppedFa: true,
            droppedFromTeam: droppedFrom,
            prospectType: 'FREE AGENT',
            ratings: p.ratings,
            player_info: p.player_info,
            star_rating: p.star_rating,
            ovr,
          };
          const existing = dedupedByNormName.get(norm);
          if (!existing || srcYr === Number(rookieClassYear) || candidate.ovr > existing.ovr) {
            dedupedByNormName.set(norm, candidate);
          }
        });

        // Retire any released free agents that have no ratings left for rookieClassYear+
        const retiredFaNames = missingFa
          .filter((m) => !dedupedByNormName.has(m.norm))
          .map((m) => m.playerName);
        if (retiredFaNames.length > 0) {
          try {
            await supabase
              .from('league_free_agents')
              .update({ status: 'retired' })
              .in('player_name', retiredFaNames)
              .eq('status', 'available');
          } catch {}
        }
      }

      const pool = Array.from(dedupedByNormName.values());
      pool.sort((a, b) => b.ovr - a.ovr || a.player_name.localeCompare(b.player_name));
      setRookiePool(pool);
      setRookiePoolLoading(false);
    }
    loadRookies();
    return () => { cancelled = true; };
  }, [rookieClassYear, activeFloorSeasonMeta?.leagueType, rookieYearOverride, seasons, activeTab, floorLeagueId]);

  // Rookies & Free Agents already selected in the active draft (player_id -> pick, plus normalized name match)
  const draftedPlayerMap = useMemo(() => {
    const map = new Map<string, DraftData>();
    const byNormName = new Map<string, DraftData>();
    const norm = (s: string) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    data.forEach(d => {
      if (d.leagueId !== floorLeagueId) return;
      if (!d.player || d.player === 'N/A' || d.player.trim() === '') return;
      if (d.playerId !== undefined && d.playerId !== null) {
        map.set(String(d.playerId), d);
      }
      const n = norm(d.player);
      if (n) byNormName.set(n, d);
    });

    // Also map any rookiePool entry whose normalized name matches a drafted player
    rookiePool.forEach(p => {
      const idKey = String(p.player_id);
      if (!map.has(idKey)) {
        const match = byNormName.get(norm(p.player_name));
        if (match) map.set(idKey, match);
      }
    });

    return map;
  }, [data, floorLeagueId, rookiePool]);

  const availableRookies = useMemo(
    () => rookiePool.filter(p => !draftedPlayerMap.has(String(p.player_id))),
    [rookiePool, draftedPlayerMap]
  );

  const rookieCountInPool = useMemo(
    () => rookiePool.filter(p => !p.isFreeAgent).length,
    [rookiePool]
  );

  const freeAgentCountInPool = useMemo(
    () => rookiePool.filter(p => p.isFreeAgent).length,
    [rookiePool]
  );

  const prospectPositions = useMemo(
    () => ['ALL', ...Array.from(new Set(rookiePool.map(p => p.pos))).sort()],
    [rookiePool]
  );

  const prospectRows = useMemo(() => {
    const q = prospectSearch.toLowerCase().trim();
    return rookiePool.filter(p => {
      const drafted = draftedPlayerMap.has(String(p.player_id));
      if (prospectStatus === 'AVAILABLE' && drafted) return false;
      if (prospectStatus === 'DRAFTED' && !drafted) return false;
      if (prospectTypeFilter === 'ROOKIE' && p.isFreeAgent) return false;
      if (prospectTypeFilter === 'FREE_AGENT' && !p.isFreeAgent) return false;
      if (prospectTypeFilter === 'DROPPED_FA' && !p.isDroppedFa) return false;
      if (prospectPos !== 'ALL' && p.pos !== prospectPos) return false;
      if (q) {
        const hay = `${p.player_name} ${p.pos} ${p.team_default} ${p.orig_nhl_team || ''} ${p.prospectType || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rookiePool, draftedPlayerMap, prospectSearch, prospectPos, prospectStatus, prospectTypeFilter]);

  // =========================================================================
  // DRAFT START BUTTON LOCK & COUNTDOWN LOGIC
  // A draft only starts when UltraMagnus clicks the Start Draft button for that specific leagueId.
  // =========================================================================
  // Exclusive check for Coach UltraMagnus's profile ONLY (allows starting/stopping drafts & making proxy selections)
  const isUltraMagnusAdmin = useMemo(() => {
    if (!isLoggedIn || !currentCoach) return false;
    const normName = String(currentCoach.coach_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const normEmail = String(currentCoach.email || '').toLowerCase().trim();
    return (
      Number(currentCoach.coach_id) === 15 ||
      normName === 'ultramagnus' ||
      normEmail === 'wn95hl@gmail.com'
    );
  }, [isLoggedIn, currentCoach]);

  const [isTogglingDraftStatus, setIsTogglingDraftStatus] = useState(false);

  // =========================================================================
  // LIVE DRAFT WAR ROOM PRESENCE (ONLINE COACHES COUNT) & REALTIME CHAT
  // =========================================================================
  const [myDraftPeerId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage.getItem('nhl95_draft_peer_id');
      if (saved) return saved;
      const generated = `draft_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('nhl95_draft_peer_id', generated);
      return generated;
    }
    return `draft_${Math.random().toString(36).slice(2, 10)}`;
  });

  const [onlineDraftPresence, setOnlineDraftPresence] = useState<
    Array<{
      peerId: string;
      coachId?: number | null;
      coachName: string;
      isLoggedIn: boolean;
      activeDraft?: string;
      updatedAt: number;
    }>
  >([]);

  const [draftChatMessages, setDraftChatMessages] = useState<
    Array<{
      id: string;
      sender: string;
      text: string;
      draftBadge?: string;
      isSystem?: boolean;
      sentAt: number;
    }>
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('nhl95_draft_war_room_chat_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed.slice(-60);
        }
      } catch {}
    }
    return [];
  });
  const [draftChatInput, setDraftChatInput] = useState('');
  const draftChannelRef = useRef<any>(null);
  const draftChatEndRef = useRef<HTMLDivElement | null>(null);

  const myDraftPresencePayload = useMemo(() => {
    return {
      peerId: myDraftPeerId,
      coachId: currentCoach?.coach_id ?? null,
      coachName: isLoggedIn && currentCoach?.coach_name ? currentCoach.coach_name : 'Guest Scout',
      isLoggedIn: Boolean(isLoggedIn && currentCoach),
      activeDraft: activeFloorSeasonMeta?.seasonBadge || 'O02 (1928)',
      updatedAt: Date.now()
    };
  }, [myDraftPeerId, currentCoach, isLoggedIn, activeFloorSeasonMeta?.seasonBadge]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('nhl95_draft_war_room_chat_v1', JSON.stringify(draftChatMessages.slice(-60)));
      } catch {}
    }
  }, [draftChatMessages]);

  useEffect(() => {
    const channel = supabase.channel('nhl95-draft-war-room', {
      config: {
        presence: { key: myDraftPeerId },
        broadcast: { self: false, ack: false }
      }
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const list: Array<{
          peerId: string;
          coachId?: number | null;
          coachName: string;
          isLoggedIn: boolean;
          activeDraft?: string;
          updatedAt: number;
        }> = [];
        Object.values(state).forEach((entries: any) => {
          if (Array.isArray(entries) && entries.length > 0) {
            list.push(entries[0]);
          }
        });
        // Deduplicate logged-in coaches by coachName (keeping self first)
        const seenCoaches = new Set<string>();
        const deduped = list.filter(entry => {
          if (entry.isLoggedIn && entry.coachName) {
            const key = entry.coachName.trim().toLowerCase();
            if (seenCoaches.has(key)) return false;
            seenCoaches.add(key);
          }
          return true;
        });
        deduped.sort((a, b) => {
          if (a.peerId === myDraftPeerId) return -1;
          if (b.peerId === myDraftPeerId) return 1;
          if (a.isLoggedIn && !b.isLoggedIn) return -1;
          if (!a.isLoggedIn && b.isLoggedIn) return 1;
          return a.coachName.localeCompare(b.coachName);
        });
        setOnlineDraftPresence(deduped);
      })
      .on('broadcast', { event: 'draft-chat' }, ({ payload }) => {
        if (!payload) return;
        setDraftChatMessages(prev => {
          if (prev.some(m => m.id === payload.id)) return prev;
          return [...prev.slice(-59), payload];
        });
      })
      .on('broadcast', { event: 'draft-pick-made' }, ({ payload }) => {
        if (!payload || !payload.newDraftRow) return;
        const incoming: DraftData = payload.newDraftRow;
        setData(prev => {
          const exists = prev.some(
            d => String(d.leagueId) === String(incoming.leagueId) && Number(d.pk) === Number(incoming.pk)
          );
          if (exists) {
            return prev.map(d =>
              String(d.leagueId) === String(incoming.leagueId) && Number(d.pk) === Number(incoming.pk)
                ? incoming
                : d
            );
          }
          return [incoming, ...prev];
        });
      })
      .subscribe(async status => {
        if (status === 'SUBSCRIBED') {
          await channel.track(myDraftPresencePayload);
        }
      });

    draftChannelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      draftChannelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myDraftPeerId]);

  useEffect(() => {
    if (draftChannelRef.current) {
      draftChannelRef.current.track(myDraftPresencePayload).catch(() => {});
    }
  }, [myDraftPresencePayload]);

  const loggedInDraftCoaches = useMemo(() => {
    const list = onlineDraftPresence.filter(p => p.isLoggedIn);
    if (isLoggedIn && currentCoach?.coach_name) {
      const hasSelf = list.some(
        p => p.coachName.trim().toLowerCase() === currentCoach.coach_name.trim().toLowerCase()
      );
      if (!hasSelf) {
        return [
          {
            peerId: myDraftPeerId,
            coachId: currentCoach.coach_id,
            coachName: currentCoach.coach_name,
            isLoggedIn: true,
            activeDraft: activeFloorSeasonMeta?.seasonBadge || 'O02 (1928)',
            updatedAt: Date.now()
          },
          ...list
        ];
      }
    }
    return list;
  }, [onlineDraftPresence, isLoggedIn, currentCoach, myDraftPeerId, activeFloorSeasonMeta?.seasonBadge]);

  const handleSendDraftChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftChatInput.trim();
    if (!trimmed) return;
    const senderName = isLoggedIn && currentCoach?.coach_name ? currentCoach.coach_name : 'Guest Scout';
    const msg = {
      id: `dchat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sender: senderName,
      text: trimmed,
      draftBadge: activeFloorSeasonMeta?.seasonBadge || 'Draft',
      isSystem: false,
      sentAt: Date.now()
    };
    setDraftChatMessages(prev => [...prev.slice(-59), msg]);
    setDraftChatInput('');
    draftChannelRef.current?.send({
      type: 'broadcast',
      event: 'draft-chat',
      payload: msg
    });
  };

  const activeDiscordChannelLabel = useMemo(() => {
    const badgeUpper = (activeFloorSeasonMeta?.seasonBadge || '').toUpperCase();
    const isO6 =
      (activeFloorSeasonMeta?.leagueType || '').toUpperCase() === 'O' ||
      badgeUpper.startsWith('O') ||
      Number(floorLeagueId) === 39 ||
      (Number(floorLeagueId) >= 54 && Number(floorLeagueId) <= 70);
    return isO6 ? 'Original 6 - Draft (#draft)' : 'The W - Draft (#draft-official)';
  }, [activeFloorSeasonMeta, floorLeagueId]);

  const [isPushingDiscordPick, setIsPushingDiscordPick] = useState(false);

  const handlePushPickToDiscord = async (pick: DraftData) => {
    if (!pick || !pick.player || pick.player === 'N/A') return;
    setIsPushingDiscordPick(true);
    try {
      const nextSlotAfterPick = projectedFloorRows.find(
        r =>
          (r.rd > pick.rd || (r.rd === pick.rd && r.pk > pick.pk)) &&
          (!r.player || r.player === 'N/A')
      );
      const discordNotification = {
        playerName: pick.player,
        pos: pick.pos,
        ovr: pick.ovr,
        teamName: pick.team,
        coachName: pick.coachName || null,
        logoUrl: pick.logo || null,
        round: pick.rd,
        pickNumber: pick.pk,
        seasonBadge: pick.seasonBadge || activeFloorSeasonMeta?.seasonBadge,
        leagueType: pick.leagueType || activeFloorSeasonMeta?.leagueType || floorLeague,
        leagueId: Number(pick.leagueId || floorLeagueId),
        transactionType: pick.transaction || 'Drafted',
        nextOnClock: nextSlotAfterPick
          ? {
              team: nextSlotAfterPick.team,
              teamId: nextSlotAfterPick.teamId,
              coachId: nextSlotAfterPick.coachId || null,
              coachName: nextSlotAfterPick.coachName || null,
              discordHandle:
                nextSlotAfterPick.coachId && coachHandlesMap.get(Number(nextSlotAfterPick.coachId))
                  ? coachHandlesMap.get(Number(nextSlotAfterPick.coachId))
                  : null,
              rd: nextSlotAfterPick.rd,
              pk: nextSlotAfterPick.pk,
              clockWindowMinutes: Number(nextSlotAfterPick.rd) === 1 ? 10 : 5
            }
          : null
      };

      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'announce_pick',
          discordNotification
        })
      });
      const json = await res.json();
      const dRes = json?.discordResult;
      if (dRes?.posted) {
        setSubmitSuccessMessage(`📢 Pushed Pick #${pick.pk} (${pick.player} → ${pick.team}) to Discord: ${dRes.channelLabel}!`);
        setTimeout(() => setSubmitSuccessMessage(null), 5000);
      } else {
        setSubmitSuccessMessage(
          `📢 Pick #${pick.pk} (${pick.player}) queued for ${dRes?.channelLabel || activeDiscordChannelLabel} (Note: ensure DigitalHockeyOnline bot has the 'BOTS' role in Original 6 - Golden Era -> #draft).`
        );
        setTimeout(() => setSubmitSuccessMessage(null), 8000);
      }
    } catch (err: any) {
      alert(`Could not push pick to Discord: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsPushingDiscordPick(false);
    }
  };

  const handleToggleDraftStart = async (targetLeagueId: string, startNow: boolean) => {
    if (!isUltraMagnusAdmin) return;
    setIsTogglingDraftStatus(true);
    try {
      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_draft_status',
          leagueId: Number(targetLeagueId),
          draftStarted: startNow
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update draft status');

      setSeasons(prev =>
        prev.map(s => (s.leagueId === String(targetLeagueId) ? { ...s, draftStarted: startNow } : s))
      );

      if (startNow) {
        setPickClockStartMs(Date.now());
        setIsPickClockPaused(false);
        setPausedRemainingMs(null);
      }
    } catch (err: any) {
      alert(`Could not update draft status: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsTogglingDraftStatus(false);
    }
  };

  const draftLockStatus = useMemo(() => {
    const isStarted = Boolean(activeFloorSeasonMeta?.draftStarted);

    if (isStarted) {
      return { isLocked: false, reason: 'STARTED' as const, timeRemaining: null, targetDate: null };
    }

    if (activeFloorSeasonMeta?.draftDate) {
      const targetDate = new Date(activeFloorSeasonMeta.draftDate);
      const targetMs = targetDate.getTime();
      if (!isNaN(targetMs)) {
        const diff = targetMs - currentTime;
        if (diff > 0) {
          const days = Math.floor(diff / (1000 * 60 * 60 * 24));
          const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
          const minutes = Math.floor((diff / (1000 * 60)) % 60);
          const seconds = Math.floor((diff / 1000) % 60);
          return {
            isLocked: true,
            reason: 'NOT_STARTED' as const,
            timeRemaining: { days, hours, minutes, seconds, totalMs: diff },
            targetDate
          };
        }
      }
    }

    // Even without a scheduled date, the draft stays locked until UltraMagnus clicks Start Draft
    return {
      isLocked: true,
      reason: 'NOT_STARTED' as const,
      timeRemaining: null,
      targetDate: null
    };
  }, [activeFloorSeasonMeta, currentTime]);

  // Handle switching League tier on Draft Floor
  const handleFloorLeagueChange = (newLeagueType: string) => {
    setFloorLeague(newLeagueType);
    if (newLeagueType === 'W' || newLeagueType === 'ALL') {
      const w19 = seasons.find(s => s.leagueId === '41');
      if (w19) {
        setFloorLeagueId(w19.leagueId);
        return;
      }
    }
    if (newLeagueType === 'O') {
      const o02 = seasons.find(s => s.seasonBadge.startsWith('O02') || s.leagueId === '54');
      if (o02) {
        setFloorLeagueId(o02.leagueId);
        return;
      }
    }
    const matches = seasons
      .filter(s => newLeagueType === 'ALL' || s.leagueType === newLeagueType)
      .sort((a, b) => Number(a.leagueId) - Number(b.leagueId));
    if (matches.length > 0) {
      setFloorLeagueId(matches[0].leagueId);
    }
  };

  const handlePastLeagueChange = (newLeagueType: string) => {
    setPastLeagueType(newLeagueType);
    const matches = seasons.filter(s => newLeagueType === 'ALL' || s.leagueType === newLeagueType);
    if (matches.length > 0) {
      setPastLeagueId(matches[0].leagueId);
    }
  };

  // Sync Podium Spotlight when switching Single Drafts
  useEffect(() => {
    if (data.length === 0) return;

    if (activeTab === 'floor') {
      const currentDraftPicks = data.filter(d => d.leagueId === floorLeagueId && d.player && d.player !== 'N/A');
      if (currentDraftPicks.length > 0) {
        if (!podium || podium.leagueId !== floorLeagueId) {
          setPodium(currentDraftPicks[0]);
        }
      }
    } else if (activeTab === 'past') {
      const currentPastPicks = data.filter(d => d.leagueId === pastLeagueId && d.player && d.player !== 'N/A');
      if (currentPastPicks.length > 0) {
        if (!podium || podium.leagueId !== pastLeagueId) {
          setPodium(currentPastPicks[0]);
        }
      }
    }
  }, [floorLeagueId, pastLeagueId, activeTab, data]);

  // Helper to compute projected draft/capital slots (including traded picks from league_trades & manual overrides) for any leagueId
  const buildDraftSlotsForLeague = React.useCallback((targetLeagueId: string): Array<DraftData & { origTeamId?: number; origTeamAbbr?: string; origTeamName?: string }> => {
    if (teamsMap.size === 0) return [];
    const leagueIdNum = Number(targetLeagueId);
    const meta: any = seasons.find(s => s.leagueId === targetLeagueId) || resolveSeasonInfo(targetLeagueId);
    const targetType = meta?.leagueType || meta?.prefix || 'W';

    let sourceLeagueId = leagueIdNum;
    let teamIds = Array.from(teamsMap.values())
      .filter(t => t.league_id === sourceLeagueId)
      .map(t => t.team_id);

    if (teamIds.length === 0) {
      const prevSeasons = seasons
        .filter(s => s.leagueType === targetType && Number(s.leagueId) < leagueIdNum)
        .sort((a, b) => Number(b.leagueId) - Number(a.leagueId));
      for (const ps of prevSeasons) {
        const candidateIds = Array.from(teamsMap.values())
          .filter(t => t.league_id === Number(ps.leagueId))
          .map(t => t.team_id);
        if (candidateIds.length > 0) {
          sourceLeagueId = Number(ps.leagueId);
          teamIds = candidateIds;
          break;
        }
      }
    }

    if (teamIds.length === 0 && targetType === 'O') {
      const o6Abbrs = new Set(['BOS', 'CHI', 'DET', 'DTC', 'MTL', 'NYR', 'TOR']);
      const o6Teams = Array.from(teamsMap.values()).filter(
        t => t.league_id === 39 || o6Abbrs.has((t.abbreviation || '').trim().toUpperCase())
      );
      if (o6Teams.length > 0) {
        sourceLeagueId = 39;
        teamIds = o6Teams.map(t => t.team_id);
      }
    }

    if (teamIds.length === 0) return [];

    const activeLeagueTeams = teamIds.map(id => teamsMap.get(id)).filter(Boolean) as TeamInfo[];
    const teamByAbbr = new Map<string, TeamInfo>();
    activeLeagueTeams.forEach(t => {
      if (t.abbreviation) teamByAbbr.set(t.abbreviation.trim().toUpperCase(), t);
    });

    const hasPlayedGames = (rows: any[]) =>
      rows.some(s => (Number(s.pts) || 0) > 0 || (Number(s.w) || 0) > 0);

    let seasonStandings = standingsRows.filter(s => Number(s.season_id) === leagueIdNum);
    if (!hasPlayedGames(seasonStandings) && sourceLeagueId !== leagueIdNum) {
      const srcRows = standingsRows.filter(s => Number(s.season_id) === sourceLeagueId);
      if (hasPlayedGames(srcRows)) seasonStandings = srcRows;
    }
    if (!hasPlayedGames(seasonStandings)) {
      const candidateSeasons = seasons
        .filter(s => s.leagueType === targetType && Number(s.leagueId) <= leagueIdNum)
        .sort((a, b) => Number(b.leagueId) - Number(a.leagueId));
      for (const cs of candidateSeasons) {
        const rows = standingsRows.filter(s => Number(s.season_id) === Number(cs.leagueId));
        if (hasPlayedGames(rows)) {
          seasonStandings = rows;
          break;
        }
      }
    }
    const standingByTeam = new Map<number, any>(seasonStandings.map((s: any) => [Number(s.team_id), s]));

    let bestFirst = sortTeamsBestFirst(teamIds, standingByTeam);
    let worstFirst = [...bestFirst].reverse();

    // If this draft already has saved slots in league_drafts (`data`), preserve its exact Round 1 draft order
    const savedRd1 = data
      .filter(d => d.leagueId === targetLeagueId && d.rd === 1 && d.pk > 0)
      .sort((a, b) => a.pk - b.pk);
    if (savedRd1.length >= teamIds.length) {
      const seenSaved = new Set<number>();
      const savedOrder: number[] = [];
      savedRd1.forEach(row => {
        const txMatch = String(row.transaction || '').match(/(?:traded from|via)\s+([a-z0-9]+)/i);
        const origFromTx = txMatch ? teamByAbbr.get(txMatch[1].toUpperCase())?.team_id : undefined;
        const resolvedOrigId = Number(origFromTx ?? row.teamId);
        if (resolvedOrigId && teamIds.includes(resolvedOrigId) && !seenSaved.has(resolvedOrigId)) {
          seenSaved.add(resolvedOrigId);
          savedOrder.push(resolvedOrigId);
        }
      });
      teamIds.forEach(id => {
        if (!seenSaved.has(id)) savedOrder.push(id);
      });
      if (savedOrder.length === teamIds.length) {
        worstFirst = savedOrder;
        bestFirst = [...worstFirst].reverse();
      }
    }

    const draftRounds = Math.max(1, Math.floor(Number(draftRoundsInput)) || 2);
    const waiverRounds = Math.max(0, Math.floor(Number(waiverRoundsInput)) || 0);
    const slotYear = meta?.year || 2014;
    const sBadge = (meta as any)?.seasonBadge || (meta as any)?.badge || `Season ${targetLeagueId}`;
    const sName = (meta as any)?.seasonName || (meta as any)?.name || `Season ${targetLeagueId}`;

    const out: Array<DraftData & { origTeamId?: number; origTeamAbbr?: string; origTeamName?: string }> = [];
    let pk = 1;
    for (let rd = 1; rd <= draftRounds + waiverRounds; rd++) {
      const isWaiver = rd > draftRounds;
      (isWaiver ? bestFirst : worstFirst).forEach(origId => {
        const origTeam = teamsMap.get(origId);
        const origAbbr = (origTeam?.abbreviation || '').trim().toUpperCase();
        let ownerTeam = origTeam;
        let txNote = isWaiver ? 'Waiver Slot' : 'Draft Slot';

        if (!isWaiver) {
          const overrideKey = `${slotYear}-${rd}-${origId}`;
          if (pickOwnerOverrides[overrideKey]) {
            const overTeam = teamsMap.get(pickOwnerOverrides[overrideKey]);
            if (overTeam) {
              ownerTeam = overTeam;
              if (overTeam.team_id !== origId) {
                txNote = `Traded from ${origAbbr || origTeam?.team_name}`;
              }
            }
          } else if (origAbbr) {
            const tradeMatch = tradedPickOwnersByAbbr.get(`${slotYear}-${rd}-${origAbbr}`);
            if (tradeMatch && tradeMatch.currentOwnerAbbr !== origAbbr) {
              const matchedOwner = teamByAbbr.get(tradeMatch.currentOwnerAbbr);
              if (matchedOwner) {
                ownerTeam = matchedOwner;
                txNote = `Traded from ${origAbbr}`;
              }
            }
          }
        }

        out.push({
          id: `proj-${targetLeagueId}-${rd}-${pk}`,
          team: ownerTeam?.team_name || `Team #${origId}`,
          teamId: ownerTeam?.team_id ?? origId,
          coachId: ownerTeam?.coach_id || null,
          coachName: ownerTeam?.coach_name || null,
          origTeamId: origId,
          origTeamAbbr: origAbbr,
          origTeamName: origTeam?.team_name,
          rd,
          pk: pk++,
          player: 'N/A',
          pos: null,
          ovr: null,
          transaction: txNote,
          logo: ownerTeam?.logo_url || '',
          year: slotYear,
          leagueId: targetLeagueId,
          seasonBadge: sBadge,
          seasonName: sName,
          leagueType: targetType
        });
      });
    }
    return out;
  }, [teamsMap, seasons, standingsRows, data, draftRoundsInput, waiverRoundsInput, pickOwnerOverrides, tradedPickOwnersByAbbr]);

  // Auto-computed draft order (from standings & teams of the active/previous season) merged with any persisted DB rows for this draft (excluding waiver rows)
  const projectedFloorRows = useMemo<DraftData[]>(() => {
    const draftRounds = Math.max(1, Math.floor(Number(draftRoundsInput)) || 2);
    const isWaiverRow = (row: DraftData) =>
      /^waiver/i.test(String(row.transaction || '').trim()) ||
      (row.rd > draftRounds && (!row.player || row.player === 'N/A' || row.player.trim() === ''));

    const rawExisting = data.filter(d => d.leagueId === floorLeagueId && !isWaiverRow(d));
    // Deduplicate by pick_number (pk), preferring any row with a selected player
    const byPk = new Map<number, DraftData>();
    rawExisting.forEach(row => {
      const prev = byPk.get(row.pk);
      const rowHasPlayer = Boolean(row.player && row.player !== 'N/A' && row.player.trim() !== '');
      const prevHasPlayer = Boolean(prev?.player && prev.player !== 'N/A' && prev.player.trim() !== '');
      if (!prev || (rowHasPlayer && !prevHasPlayer)) {
        byPk.set(row.pk, row);
      }
    });
    const existingForLeague = Array.from(byPk.values()).sort((a, b) => a.pk - b.pk);
    const builtSlots = buildDraftSlotsForLeague(floorLeagueId);
    if (existingForLeague.length === 0) return builtSlots;
    if (existingForLeague.length >= builtSlots.length) return existingForLeague;
    const merged = builtSlots.map(slot => byPk.get(slot.pk) || slot);
    existingForLeague.forEach(row => {
      if (!builtSlots.some(s => s.pk === row.pk)) {
        merged.push(row);
      }
    });
    return merged.sort((a, b) => a.pk - b.pk);
  }, [data, floorLeagueId, buildDraftSlotsForLeague, draftRoundsInput]);

  // Selected picks already made in the active draft on the floor
  const selectedPicksForFloor = useMemo<DraftData[]>(() => {
    return projectedFloorRows.filter(d => d.player && d.player !== 'N/A' && d.player.trim() !== '');
  }, [projectedFloorRows]);

  // Filtered Draft Floor Data (1 Draft at a time)
  // Always keeps selected picks visible alongside open slots by default (or filters to Selected Picks Only when toggled)
  const filteredData = useMemo(() => {
    return projectedFloorRows.filter(d => {
      const isCapitalRow = !d.player || d.player === "N/A" || d.player.trim() === "";
      if (showCapital && isCapitalRow) return false;
      
      if (searchQuery.trim()) {
        const search = searchQuery.toLowerCase().trim();
        const matchSearch = 
          d.team.toLowerCase().includes(search) || 
          d.player.toLowerCase().includes(search) ||
          (d.coachName && d.coachName.toLowerCase().includes(search)) ||
          (d.pos && d.pos.toLowerCase().includes(search)) ||
          d.pk.toString().includes(search);
        if (!matchSearch) return false;
      }

      if (selectedRoundFilter === '1') return d.rd === 1;
      if (selectedRoundFilter === '2') return d.rd === 2;
      if (selectedRoundFilter === '3') return d.rd === 3;
      if (selectedRoundFilter === '4+') return d.rd >= 4;

      return true;
    });
  }, [projectedFloorRows, showCapital, searchQuery, selectedRoundFilter]);

  // =========================================================================
  // 1ST OVERALL PICK & ON-THE-CLOCK SELECTION LINKED BY TEAM_ID & COACH_ID
  // =========================================================================

  // Round 1 Pick 1 (First Overall Selection)
  const firstOverallPick = useMemo(() => {
    return projectedFloorRows.find(d => d.rd === 1 && d.pk === 1) || null;
  }, [projectedFloorRows]);

  const isSlotPassed = (tx?: string | null) => /^passed\b/i.test(String(tx || '').trim());

  // Identify Current "On The Clock" Pick Slot
  const nextEmptyPickSlot = useMemo(() => {
    if (overridePickSlot && overridePickSlot.leagueId === floorLeagueId) return overridePickSlot;
    
    const emptySlot = projectedFloorRows.find(
      d => !isSlotPassed(d.transaction) && (!d.player || d.player === "N/A" || d.player.trim() === "")
    );
    if (emptySlot) return emptySlot;
    const singleDraftRows = projectedFloorRows;

    const currentMeta = activeFloorSeasonMeta;
    const maxPick = singleDraftRows.reduce((max, d) => Math.max(max, d.pk), 0);
    const roundNumber = Math.floor(maxPick / 16) + 1;

    return {
      team: "Team On Clock",
      rd: roundNumber,
      pk: maxPick + 1,
      player: "N/A",
      pos: null,
      ovr: null,
      transaction: "Upcoming Selection",
      logo: "",
      year: currentMeta?.year || 2013,
      leagueId: floorLeagueId,
      seasonBadge: currentMeta?.seasonBadge || `Season ${floorLeagueId}`,
      seasonName: currentMeta?.seasonName || `Season ${floorLeagueId}`,
      leagueType: currentMeta?.leagueType || 'W'
    } as DraftData;
  }, [projectedFloorRows, floorLeagueId, overridePickSlot, activeFloorSeasonMeta]);

  // Reset manual roster team override whenever switching drafts so it defaults to the active On-The-Clock team
  useEffect(() => {
    setRosterTeamOverrideId(null);
  }, [floorLeagueId]);

  // All franchises participating in the active draft
  const draftTeamsList = useMemo<TeamInfo[]>(() => {
    const seen = new Set<number>();
    const list: TeamInfo[] = [];
    projectedFloorRows.forEach(r => {
      const tid = Number(r.teamId);
      if (tid > 0 && !seen.has(tid)) {
        seen.add(tid);
        const t = teamsMap.get(tid);
        if (t) {
          list.push(t);
        } else {
          list.push({
            team_id: tid,
            team_name: r.team,
            abbreviation: r.team.slice(0, 3).toUpperCase(),
            logo_url: r.logo || null,
            league_id: Number(floorLeagueId) || 41,
            coach_id: r.coachId ? Number(r.coachId) : null,
            coach_name: r.coachName || null
          });
        }
      }
    });
    return list;
  }, [projectedFloorRows, teamsMap, floorLeagueId]);

  // Logged-in coach's own team in the active draft (if any)
  const myCoachTeamInDraft = useMemo<TeamInfo | null>(() => {
    if (!isLoggedIn || !currentCoach) return null;
    return (
      draftTeamsList.find(
        t =>
          (t.coach_id && Number(t.coach_id) === Number(currentCoach.coach_id)) ||
          (t.coach_name && t.coach_name.trim().toLowerCase() === currentCoach.coach_name.trim().toLowerCase())
      ) || null
    );
  }, [isLoggedIn, currentCoach, draftTeamsList]);

  // Effective team whose roster & ratings are displayed (defaults to the Active Team On The Clock)
  const activeRosterTeam = useMemo<TeamInfo | null>(() => {
    const targetId =
      rosterTeamOverrideId ??
      (nextEmptyPickSlot?.teamId ? Number(nextEmptyPickSlot.teamId) : draftTeamsList[0]?.team_id ?? null);
    if (!targetId) return null;
    return (
      draftTeamsList.find(t => Number(t.team_id) === Number(targetId)) ||
      teamsMap.get(Number(targetId)) ||
      null
    );
  }, [rosterTeamOverrideId, nextEmptyPickSlot, draftTeamsList, teamsMap]);

  // Resolve full Roster + NHL95 1-6 Ratings for activeRosterTeam
  const activeTeamRosterData = useMemo(() => {
    if (!activeRosterTeam) {
      return {
        skaters: [],
        goalies: [],
        draftedCount: 0,
        avgOvr: 0,
        totalCount: 0,
        posStatus: {
          G: { count: 0, max: 2 },
          F: { count: 0, max: 5 },
          D: { count: 0, max: 3 },
        },
      };
    }

    const normName = (name: string) =>
      String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const normAlias = (name: string) => {
      const cleaned = String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[.'’-]/g, ' ')
        .replace(/\s+/g, ' ');
      const parts = cleaned.split(' ').filter(Boolean);
      if (parts.length < 2) return normName(name);
      const firstMap: Record<string, string> = {
        alexander: 'alex', michael: 'mike', matthew: 'matt', christopher: 'chris',
        nicholas: 'nick', niklas: 'nicklas', daniel: 'dan', steven: 'steve',
        stephen: 'steve', anthony: 'tony', thomas: 'tom', william: 'bill',
        robert: 'bob', edward: 'ed', joseph: 'joe', zachary: 'zach',
        bradley: 'brad', patrick: 'pat', samuel: 'sam', benjamin: 'ben',
        jonathan: 'jon', evgeny: 'evgeni'
      };
      const first = firstMap[parts[0]] || parts[0];
      return `${first}${parts.slice(1).join('')}`.replace(/[^a-z0-9]/g, '');
    };

    const lookupDbPlayer = (name: string, playerId?: string | number | null): DatabasePlayer | undefined => {
      if (playerId !== undefined && playerId !== null && allYearPlayersByNorm[`id:${playerId}`]) {
        return allYearPlayersByNorm[`id:${playerId}`];
      }
      const n = normName(name);
      if (n && allYearPlayersByNorm[n]) return allYearPlayersByNorm[n];
      const a = normAlias(name);
      if (a && allYearPlayersByNorm[a]) return allYearPlayersByNorm[a];
      return undefined;
    };

    const isODraft =
      activeFloorSeasonMeta?.leagueType === 'O' ||
      Number(floorLeagueId) === 39 ||
      Number(floorLeagueId) >= 54;

    const upperAbbr = (activeRosterTeam.abbreviation || '').trim().toUpperCase();
    const upperName = (activeRosterTeam.team_name || '').trim().toUpperCase();

    let configCode = '';
    if (isODraft) {
      if (upperAbbr === 'DET' || upperAbbr === 'DTC' || upperName.includes('DETROIT') || upperName.includes('COUGAR')) configCode = 'DTC';
      else if (upperAbbr === 'BOS' || upperName.includes('BOSTON') || upperName.includes('BRUIN')) configCode = 'BOS';
      else if (upperAbbr === 'CHI' || upperName.includes('CHICAGO') || upperName.includes('BLACKHAWK')) configCode = 'CHI';
      else if (upperAbbr === 'MTL' || upperName.includes('MONTREAL') || upperName.includes('CANADIEN')) configCode = 'MTL';
      else if (upperAbbr === 'NYR' || upperAbbr === 'NY' || upperName.includes('RANGER') || upperName.includes('NEW YORK')) configCode = 'NYR';
      else if (upperAbbr === 'TOR' || upperName.includes('TORONTO') || upperName.includes('MAPLE') || upperName.includes('PAT')) configCode = 'TOR';
    } else {
      const wCodes = Object.keys(W_LEAGUE_SKATERS || {});
      for (const code of wCodes) {
        if (code === upperAbbr) {
          configCode = code;
          break;
        }
        const matched = matchTeamFromList(code, draftTeamsList);
        if (matched && Number(matched.team_id) === Number(activeRosterTeam.team_id)) {
          configCode = code;
          break;
        }
      }
      if (!configCode) {
        for (const code of wCodes) {
          const alias = (TEAM_CITY_ALIASES[code] || code).toUpperCase();
          if (upperName.includes(alias)) {
            configCode = code;
            break;
          }
        }
      }
    }

    const baseSkaters = configCode
      ? ((isODraft ? O_LEAGUE_SKATERS[configCode] : W_LEAGUE_SKATERS[configCode]) || [])
      : [];
    const baseGoalies = configCode
      ? ((isODraft ? O_LEAGUE_GOALIES[configCode] : W_LEAGUE_GOALIES[configCode]) || [])
      : [];
    const posCounts = configCode
      ? ((isODraft ? O_LEAGUE_POSITION_COUNTS[configCode] : W_LEAGUE_POSITION_COUNTS[configCode]) || {
          goalies: 2,
          forwards: 5,
          defensemen: 3
        })
      : { goalies: 2, forwards: 5, defensemen: 3 };

    // Sync with confirmed League Rosters (rules_json.confirmed_rosters / free_agents) & league_trades
    const prevIdForTeam = isODraft ? 39 : 40;
    const candidateRules = [
      leaguesRulesById[Number(floorLeagueId)],
      leaguesRulesById[prevIdForTeam],
    ].filter(Boolean);

    let confirmedTeamPlayers: Array<{ playerName: string; pos: 'G' | 'F' | 'D' }> | null = null;
    const droppedFaNorms = new Set<string>();
    candidateRules.forEach((rObj: any) => {
      if (!confirmedTeamPlayers && rObj?.confirmed_rosters?.[upperAbbr]?.players) {
        confirmedTeamPlayers = rObj.confirmed_rosters[upperAbbr].players;
      }
      if (Array.isArray(rObj?.free_agents)) {
        rObj.free_agents.forEach((fa: any) => {
          const fn = normName(String(fa?.playerName || ''));
          if (fn) droppedFaNorms.add(fn);
        });
      }
    });

    let skatersNames: string[] = [];
    let goaliesNames: string[] = [];

    if (confirmedTeamPlayers) {
      (confirmedTeamPlayers as Array<{ playerName: string; pos: 'G' | 'F' | 'D' }>).forEach((cp) => {
        if (cp.pos === 'G') goaliesNames.push(cp.playerName);
        else skatersNames.push(cp.playerName);
      });
    } else {
      const workingSkaters = [...baseSkaters].filter((n) => !droppedFaNorms.has(normName(n)));
      const workingGoalies = [...baseGoalies].filter((n) => !droppedFaNorms.has(normName(n)));

      const parseTradeSide = (tradeStr: string): Array<{ pos: 'G' | 'F' | 'D'; name: string }> => {
        if (!tradeStr) return [];
        return tradeStr
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p && !/rdpk|pick|round|\b\d{4}\b/i.test(p))
          .map((p) => {
            const m = p.match(/^(F|D|G|LW|RW|C|LD|RD)\s+(.+)$/i);
            if (m) {
              const pRaw = m[1].toUpperCase();
              const pos: 'G' | 'F' | 'D' = pRaw === 'G' ? 'G' : pRaw.includes('D') ? 'D' : 'F';
              return { pos, name: m[2].trim() };
            }
            return { pos: 'F', name: p };
          });
      };

      const sortedTrades = [...tradesRows].sort(
        (a, b) => Number(a['trade id'] || 0) - Number(b['trade id'] || 0)
      );
      sortedTrades.forEach((tr: any) => {
        const lg = String(tr.lg || '').trim().toUpperCase();
        if (isODraft ? !/^O0?[12345]/i.test(lg) : !/^W(?:1[89]|2\d)/i.test(lg)) return;
        const tA = String(tr.team || '').trim().toUpperCase();
        const tB = String(tr.team_1 || '').trim().toUpperCase();
        if (tA !== upperAbbr && tB !== upperAbbr) return;

        const sentStr = tA === upperAbbr ? tr.trade : tr.trade_1;
        const recStr = tA === upperAbbr ? tr.trade_1 : tr.trade;

        parseTradeSide(sentStr).forEach((sp) => {
          const tn = normName(sp.name);
          const sIdx = workingSkaters.findIndex((x) => normName(x) === tn);
          if (sIdx !== -1) workingSkaters.splice(sIdx, 1);
          const gIdx = workingGoalies.findIndex((x) => normName(x) === tn);
          if (gIdx !== -1) workingGoalies.splice(gIdx, 1);
        });

        parseTradeSide(recStr).forEach((rp) => {
          const tn = normName(rp.name);
          if (droppedFaNorms.has(tn)) return;
          if (rp.pos === 'G') {
            if (!workingGoalies.some((x) => normName(x) === tn)) workingGoalies.push(rp.name);
          } else {
            if (!workingSkaters.some((x) => normName(x) === tn)) workingSkaters.push(rp.name);
          }
        });
      });

      skatersNames = workingSkaters;
      goaliesNames = workingGoalies;
    }

    interface RosterCareerSeason {
      year: number;
      nhlTeam: string;
      pos: string;
      ovr: number;
      weightLbs: string | number;
      hand: string;
      attrs: Array<{ short: string; label: string; level: number; raw?: number }>;
    }

    interface RosterPlayerRow {
      key: string;
      normKey: string;
      playerId?: string | number;
      name: string;
      rolePos: string;
      isGoalie: boolean;
      isDraftedNow: boolean;
      draftBadgeText?: string;
      ovr: number;
      weightLbs: string | number;
      hand: string;
      attrs: Array<{ short: string; label: string; level: number; raw?: number }>;
      careerSeasons: RosterCareerSeason[];
      rawRatings?: any;
      rawPlayerInfo?: any;
    }

    const resolvePlayerCareerSeasons = (
      pName: string,
      rolePos: string,
      fallbackOvr: number,
      fallbackWgt: string | number,
      fallbackHand: string,
      fallbackAttrs: Array<{ short: string; label: string; level: number; raw?: number }>,
      rawInfo?: any
    ): RosterCareerSeason[] => {
      const n = normName(pName);
      const a = normAlias(pName);
      const fromMap = (n && rosterCareerByNorm[n]) || (a && rosterCareerByNorm[a]) || [];
      if (fromMap.length > 0) return fromMap;
      const curYr = Number(rookieClassYear) || 2014;
      const infoObj = parseRatingJsonObj(rawInfo);
      return [
        {
          year: curYr,
          nhlTeam: infoObj?.source_team || '',
          pos: rolePos,
          ovr: fallbackOvr,
          weightLbs: fallbackWgt,
          hand: fallbackHand,
          attrs: fallbackAttrs
        }
      ];
    };

    const seenNorm = new Set<string>();
    const allRows: RosterPlayerRow[] = [];

    // 1. Players drafted by this team in the current draft
    const teamDraftedPicks = selectedPicksForFloor.filter(
      p =>
        Number(p.teamId) === Number(activeRosterTeam.team_id) ||
        p.team.trim().toLowerCase() === activeRosterTeam.team_name.trim().toLowerCase()
    );

    teamDraftedPicks.forEach(pick => {
      const pName = String(pick.player || '').trim();
      if (!pName || pName === 'N/A') return;
      const n = normName(pName);
      if (n) seenNorm.add(n);
      const dbP = lookupDbPlayer(pName, pick.playerId);
      const parsed = extractDraftPlayerRatings(
        dbP?.ratings || pick.ratings,
        dbP?.player_info || pick.playerInfo,
        dbP?.pos || pick.pos || 'F',
        dbP?.ovr || pick.ovr
      );
      const rolePos = parsed.isG ? 'G' : (dbP?.pos || pick.pos || 'F');
      allRows.push({
        key: `drafted-${pick.pk}-${pName}`,
        normKey: n,
        playerId: dbP?.player_id ?? pick.playerId,
        name: pName,
        rolePos,
        isGoalie: parsed.isG,
        isDraftedNow: true,
        draftBadgeText: `NEW PICK • Rd ${pick.rd}, #${pick.pk}`,
        ovr: parsed.ovr,
        weightLbs: parsed.weightLbs,
        hand: parsed.hand,
        attrs: parsed.attrs,
        careerSeasons: resolvePlayerCareerSeasons(
          pName,
          rolePos,
          parsed.ovr,
          parsed.weightLbs,
          parsed.hand,
          parsed.attrs,
          dbP?.player_info || pick.playerInfo
        ),
        rawRatings: dbP?.ratings || pick.ratings,
        rawPlayerInfo: dbP?.player_info || pick.playerInfo
      });
    });

    // 2. Returning Skaters from static config
    skatersNames.forEach((rawName, idx) => {
      const pName = String(rawName || '').trim();
      if (!pName || pName === '--' || pName.toUpperCase() === 'N/A') return;
      const n = normName(pName);
      if (n && seenNorm.has(n)) return;
      if (n) seenNorm.add(n);

      const defaultSlotPos = idx < (posCounts.forwards || 5) ? 'F' : 'D';
      const dbP = lookupDbPlayer(pName);
      const resolvedPos = dbP?.pos && dbP.pos !== 'G' ? dbP.pos : defaultSlotPos;
      const rolePos = defaultSlotPos === 'D' && resolvedPos === 'F' ? 'D' : resolvedPos;
      const parsed = extractDraftPlayerRatings(dbP?.ratings, dbP?.player_info, resolvedPos, dbP?.ovr);

      allRows.push({
        key: `skater-${idx}-${pName}`,
        normKey: n,
        playerId: dbP?.player_id,
        name: pName,
        rolePos,
        isGoalie: false,
        isDraftedNow: false,
        ovr: parsed.ovr,
        weightLbs: parsed.weightLbs,
        hand: parsed.hand,
        attrs: parsed.attrs,
        careerSeasons: resolvePlayerCareerSeasons(
          pName,
          rolePos,
          parsed.ovr,
          parsed.weightLbs,
          parsed.hand,
          parsed.attrs,
          dbP?.player_info
        ),
        rawRatings: dbP?.ratings,
        rawPlayerInfo: dbP?.player_info
      });
    });

    // 3. Returning Goalies from static config
    goaliesNames.forEach((rawName, idx) => {
      const pName = String(rawName || '').trim();
      if (!pName || pName === '--' || pName.toUpperCase() === 'N/A') return;
      const n = normName(pName);
      if (n && seenNorm.has(n)) return;
      if (n) seenNorm.add(n);

      const dbP = lookupDbPlayer(pName);
      const parsed = extractDraftPlayerRatings(dbP?.ratings, dbP?.player_info, 'G', dbP?.ovr);

      allRows.push({
        key: `goalie-${idx}-${pName}`,
        normKey: n,
        playerId: dbP?.player_id,
        name: pName,
        rolePos: 'G',
        isGoalie: true,
        isDraftedNow: false,
        ovr: parsed.ovr,
        weightLbs: parsed.weightLbs,
        hand: parsed.hand,
        attrs: parsed.attrs,
        careerSeasons: resolvePlayerCareerSeasons(
          pName,
          'G',
          parsed.ovr,
          parsed.weightLbs,
          parsed.hand,
          parsed.attrs,
          dbP?.player_info
        ),
        rawRatings: dbP?.ratings,
        rawPlayerInfo: dbP?.player_info
      });
    });

    // 4. Any additional players in league_rosters for this team_id
    prevSeasonDbRosters
      .filter(r => Number(r.team_id) === Number(activeRosterTeam.team_id))
      .forEach((r, idx) => {
        const pName = String(r.player_name || '').trim();
        if (!pName || pName === '--' || pName.toUpperCase() === 'N/A') return;
        const n = normName(pName);
        if (n && seenNorm.has(n)) return;
        if (n) seenNorm.add(n);

        const dbP = lookupDbPlayer(pName, r.player_id);
        const parsed = extractDraftPlayerRatings(dbP?.ratings, dbP?.player_info, dbP?.pos || 'F', dbP?.ovr);
        const rolePos = parsed.isG ? 'G' : (dbP?.pos || 'F');

        allRows.push({
          key: `dbroster-${idx}-${pName}`,
          normKey: n,
          playerId: dbP?.player_id ?? r.player_id,
          name: pName,
          rolePos,
          isGoalie: parsed.isG,
          isDraftedNow: false,
          ovr: parsed.ovr,
          weightLbs: parsed.weightLbs,
          hand: parsed.hand,
          attrs: parsed.attrs,
          careerSeasons: resolvePlayerCareerSeasons(
            pName,
            rolePos,
            parsed.ovr,
            parsed.weightLbs,
            parsed.hand,
            parsed.attrs,
            dbP?.player_info
          ),
          rawRatings: dbP?.ratings,
          rawPlayerInfo: dbP?.player_info
        });
      });

    const skaters = allRows.filter(r => !r.isGoalie);
    const goalies = allRows.filter(r => r.isGoalie);
    const withOvr = allRows.filter(r => r.ovr > 0);
    const avgOvr = withOvr.length > 0 ? Math.round(withOvr.reduce((s, r) => s + r.ovr, 0) / withOvr.length) : 0;

    const fCount = skaters.filter(s => String(s.rolePos || '').toUpperCase() !== 'D').length;
    const dCount = skaters.filter(s => String(s.rolePos || '').toUpperCase() === 'D').length;
    const gCount = goalies.length;

    return {
      skaters,
      goalies,
      draftedCount: teamDraftedPicks.length,
      avgOvr,
      totalCount: allRows.length,
      posStatus: {
        G: { count: gCount, max: posCounts.goalies ?? 2 },
        F: { count: fCount, max: posCounts.forwards ?? 5 },
        D: { count: dCount, max: posCounts.defensemen ?? 3 },
      },
    };
  }, [activeRosterTeam, activeFloorSeasonMeta, floorLeagueId, draftTeamsList, selectedPicksForFloor, allYearPlayersByNorm, prevSeasonDbRosters, rosterCareerByNorm, rookieClassYear, leaguesRulesById, tradesRows]);

  const [droppingPlayerKey, setDroppingPlayerKey] = useState<string | null>(null);

  const handleDropPlayerFromDraftCentral = async (
    playerName: string,
    rolePos: string,
    playerKey: string
  ) => {
    if (!activeRosterTeam) return;
    if (!isLoggedIn || !currentCoach) {
      openLoginModal('Drop Player to Free Agency');
      return;
    }
    const isTeamCoach =
      (activeRosterTeam.coach_id && Number(currentCoach.coach_id) === Number(activeRosterTeam.coach_id)) ||
      (activeRosterTeam.coach_name &&
        currentCoach.coach_name &&
        activeRosterTeam.coach_name.trim().toLowerCase() === currentCoach.coach_name.trim().toLowerCase());

    if (!isTeamCoach && !isUltraMagnusAdmin) {
      alert(
        `Only ${activeRosterTeam.coach_name || activeRosterTeam.team_name}'s coach (or UltraMagnus) can drop players from this roster.`
      );
      return;
    }

    const mappedPos: 'G' | 'F' | 'D' =
      String(rolePos).toUpperCase() === 'G'
        ? 'G'
        : String(rolePos).toUpperCase().includes('D')
          ? 'D'
          : 'F';

    if (
      !window.confirm(
        `Drop ${playerName} (${mappedPos}) from ${activeRosterTeam.team_name} to Free Agency?`
      )
    ) {
      return;
    }

    const isODraft =
      activeFloorSeasonMeta?.leagueType === 'O' ||
      Number(floorLeagueId) === 39 ||
      Number(floorLeagueId) >= 54;
    const targetLeagueId = Number(floorLeagueId) || (isODraft ? 39 : 40);
    const upperAbbr = String(activeRosterTeam.abbreviation || '').trim().toUpperCase();
    const normDrop = playerName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

    const remainingPlayers = [
      ...activeTeamRosterData.skaters.map((s) => ({
        playerName: s.name,
        pos: (String(s.rolePos).toUpperCase().includes('D') ? 'D' : 'F') as 'G' | 'F' | 'D',
      })),
      ...activeTeamRosterData.goalies.map((g) => ({
        playerName: g.name,
        pos: 'G' as const,
      })),
    ].filter((p) => p.playerName.trim().toLowerCase().replace(/[^a-z0-9]/g, '') !== normDrop);

    setDroppingPlayerKey(playerKey);
    try {
      const res = await fetch('/api/roster-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leagueId: targetLeagueId,
          teamId: Number(activeRosterTeam.team_id),
          teamAbbr: upperAbbr,
          coachName: currentCoach.coach_name,
          players: remainingPlayers,
          droppedPlayers: [{ playerName, pos: mappedPos }],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to drop player');

      setLeaguesRulesById((prev) => {
        const cur = prev[targetLeagueId] || {};
        return {
          ...prev,
          [targetLeagueId]: {
            ...cur,
            confirmed_rosters: {
              ...(cur.confirmed_rosters || {}),
              [upperAbbr]: {
                team_id: Number(activeRosterTeam.team_id),
                team_abbr: upperAbbr,
                coach_name: currentCoach.coach_name,
                updated_at: new Date().toISOString(),
                players: remainingPlayers,
              },
            },
            free_agents: Array.isArray(json.freeAgents) ? json.freeAgents : cur.free_agents,
          },
        };
      });

      // Immediately make dropped player available in the Draft Central Free Agents pool
      const dbMatch =
        allYearPlayersByNorm[normDrop] ||
        Object.values(allYearPlayersByNorm).find(
          (p) => p.player_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === normDrop
        );
      if (dbMatch) {
        setRookiePool((prev) => {
          const exists = prev.some(
            (p) => p.player_name.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === normDrop
          );
          if (exists) return prev;
          return [
            {
              ...dbMatch,
              team_default: 'Free Agent',
              rookie: false,
              isFreeAgent: true,
              prospectType: 'FREE AGENT' as const,
            },
            ...prev,
          ].sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || a.player_name.localeCompare(b.player_name));
        });
      }

      setSubmitSuccessMessage(
        `✅ Dropped ${playerName} (${mappedPos}) from ${upperAbbr} — now available in Free Agency!`
      );
      setTimeout(() => setSubmitSuccessMessage(null), 5000);
    } catch (err: any) {
      alert(`Could not drop player: ${err?.message || 'unknown error'}`);
    } finally {
      setDroppingPlayerKey(null);
    }
  };

  // Dedicated Waivers Tab: Waiver Priority Order + Available Players Remaining After Draft
  const waiverPriorityTeams = useMemo(() => {
    const targetLeagueId = Number(floorLeagueId) || (floorLeague === 'O' ? 39 : 40);
    const targetType = floorLeague === 'O' ? 'O' : 'W';
    const teamIds = draftTeamsList.map((t) => Number(t.team_id)).filter(Boolean);
    if (teamIds.length === 0) return [];

    const hasPlayedGames = (rows: any[]) =>
      rows.some((r: any) => Number(r.gp || 0) > 0 || Number(r.wins || 0) > 0 || Number(r.losses || 0) > 0);

    let seasonStandings = standingsRows.filter((s: any) => Number(s.season_id) === targetLeagueId);
    if (!hasPlayedGames(seasonStandings)) {
      const candidateSeasons = seasons
        .filter((s) => s.leagueType === targetType && Number(s.leagueId) <= targetLeagueId)
        .sort((a, b) => Number(b.leagueId) - Number(a.leagueId));
      for (const cs of candidateSeasons) {
        const rows = standingsRows.filter((s: any) => Number(s.season_id) === Number(cs.leagueId));
        if (hasPlayedGames(rows)) {
          seasonStandings = rows;
          break;
        }
      }
    }

    const standingByTeam = new Map<number, any>(seasonStandings.map((s: any) => [Number(s.team_id), s]));
    const baseIds = sortTeamsBestFirst(teamIds, standingByTeam);
    const orderedIds = waiverOrderMode === 'WORST_FIRST' ? [...baseIds].reverse() : baseIds;

    const offset = orderedIds.length > 0 ? ((waiverPriorityOffset % orderedIds.length) + orderedIds.length) % orderedIds.length : 0;
    const rotatedIds = [...orderedIds.slice(offset), ...orderedIds.slice(0, offset)];

    const teamById = new Map<number, TeamInfo>(draftTeamsList.map((t) => [Number(t.team_id), t]));
    const isODraft = targetType === 'O';
    const curConfirmedMap = leaguesRulesById[targetLeagueId]?.confirmed_rosters || {};
    const prevSeasonForTeam = seasons
      .filter((s) => s.leagueType === targetType && Number(s.leagueId) < targetLeagueId)
      .sort((a, b) => Number(b.leagueId) - Number(a.leagueId))[0];
    const prevIdForTeam = prevSeasonForTeam ? Number(prevSeasonForTeam.leagueId) : isODraft ? 39 : 40;
    const prevConfirmedMap = leaguesRulesById[prevIdForTeam]?.confirmed_rosters || {};

    return rotatedIds
      .map((tid, idx) => {
        const team = teamById.get(tid);
        if (!team) return null;
        const abbr = String(team.abbreviation || '').toUpperCase();
        const confirmedPlayers =
          curConfirmedMap?.[abbr]?.players || prevConfirmedMap?.[abbr]?.players || null;

        let gCount = 0;
        let fCount = 0;
        let dCount = 0;
        const seenNorms = new Set<string>();
        const normP = (n: string) =>
          String(n || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');

        if (Array.isArray(confirmedPlayers) && confirmedPlayers.length > 0) {
          confirmedPlayers.forEach((cp: any) => {
            const np = normP(cp?.playerName || cp?.name || '');
            if (!np || seenNorms.has(np)) return;
            seenNorms.add(np);
            const p = String(cp?.pos || 'F').toUpperCase();
            if (p === 'G') gCount += 1;
            else if (p === 'D') dCount += 1;
            else fCount += 1;
          });
        } else {
          const goalies = ((isODraft ? O_LEAGUE_GOALIES[abbr] : W_LEAGUE_GOALIES[abbr]) || []) as string[];
          const skaters = ((isODraft ? O_LEAGUE_SKATERS[abbr] : W_LEAGUE_SKATERS[abbr]) || []) as string[];
          goalies.forEach((n) => {
            const np = normP(n);
            if (!np || seenNorms.has(np)) return;
            seenNorms.add(np);
            gCount += 1;
          });
          skaters.forEach((n) => {
            const np = normP(n);
            if (!np || seenNorms.has(np)) return;
            seenNorms.add(np);
            const posFromDb = String(allYearPlayersByNorm[np]?.pos || 'F').toUpperCase();
            if (posFromDb === 'G') gCount += 1;
            else if (posFromDb === 'D') dCount += 1;
            else fCount += 1;
          });
        }

        // Include drafted picks already made on this floor
        selectedPicksForFloor
          .filter((p) => Number(p.teamId) === tid && p.player && p.player !== '--')
          .forEach((p) => {
            const np = normP(p.player);
            if (!np || seenNorms.has(np)) return;
            seenNorms.add(np);
            const posFromDb = String(allYearPlayersByNorm[np]?.pos || 'F').toUpperCase();
            if (posFromDb === 'G') gCount += 1;
            else if (posFromDb === 'D') dCount += 1;
            else fCount += 1;
          });

        const totalCount = gCount + fCount + dCount;
        const openG = Math.max(0, 2 - gCount);
        const openF = Math.max(0, 5 - fCount);
        const openD = Math.max(0, 3 - dCount);
        const openTotal = Math.max(0, 10 - totalCount);
        const standing = standingByTeam.get(tid);

        return {
          priorityRank: idx + 1,
          team,
          gCount,
          fCount,
          dCount,
          totalCount,
          openG,
          openF,
          openD,
          openTotal,
          standing,
        };
      })
      .filter(Boolean) as Array<{
      priorityRank: number;
      team: TeamInfo;
      gCount: number;
      fCount: number;
      dCount: number;
      totalCount: number;
      openG: number;
      openF: number;
      openD: number;
      openTotal: number;
      standing: any;
    }>;
  }, [
    floorLeagueId,
    floorLeague,
    draftTeamsList,
    standingsRows,
    seasons,
    waiverOrderMode,
    waiverPriorityOffset,
    leaguesRulesById,
    selectedPicksForFloor,
    allYearPlayersByNorm,
  ]);

  const waiverClaimTeam = useMemo(() => {
    if (waiverPriorityTeams.length === 0) return null;
    if (selectedWaiverTeamId) {
      const found = waiverPriorityTeams.find((w) => Number(w.team.team_id) === Number(selectedWaiverTeamId));
      if (found) return found;
    }
    return waiverPriorityTeams[0];
  }, [waiverPriorityTeams, selectedWaiverTeamId]);

  const waiverAvailableRows = useMemo(() => {
    const q = waiverSearch.toLowerCase().trim();
    const filtered = availableRookies.filter((p) => {
      if (waiverTypeFilter === 'DROPPED_FA' && !p.isDroppedFa) return false;
      if (waiverTypeFilter === 'FREE_AGENT' && !p.isFreeAgent) return false;
      if (waiverTypeFilter === 'ROOKIE' && p.isFreeAgent) return false;
      if (waiverPosFilter !== 'ALL' && p.pos !== waiverPosFilter) return false;
      if (q) {
        const hay = `${p.player_name} ${p.pos} ${p.team_default} ${p.orig_nhl_team || ''} ${p.prospectType || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      const dir = waiverSortDir === 'asc' ? 1 : -1;
      if (waiverSortCol === 'PLAYER') return a.player_name.localeCompare(b.player_name) * dir;
      if (waiverSortCol === 'TYPE') {
        const ta = a.isDroppedFa ? 'Dropped FA' : a.isFreeAgent ? 'Free Agent' : 'Rookie';
        const tb = b.isDroppedFa ? 'Dropped FA' : b.isFreeAgent ? 'Free Agent' : 'Rookie';
        return ta.localeCompare(tb) * dir || (b.ovr || 0) - (a.ovr || 0);
      }
      if (waiverSortCol === 'POS') return a.pos.localeCompare(b.pos) * dir || (b.ovr || 0) - (a.ovr || 0);
      if (waiverSortCol === 'SH') {
        const sa = String(a.player_info?.SH || a.ratings?.SH || '');
        const sb = String(b.player_info?.SH || b.ratings?.SH || '');
        return sa.localeCompare(sb) * dir || (b.ovr || 0) - (a.ovr || 0);
      }
      return ((a.ovr || 0) - (b.ovr || 0)) * dir || a.player_name.localeCompare(b.player_name);
    });
  }, [availableRookies, waiverSearch, waiverPosFilter, waiverTypeFilter, waiverSortCol, waiverSortDir]);

  const handleToggleWaiverSort = (col: string) => {
    if (waiverSortCol === col) {
      setWaiverSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setWaiverSortCol(col);
      setWaiverSortDir(col === 'PLAYER' || col === 'TYPE' || col === 'POS' || col === 'SH' ? 'asc' : 'desc');
    }
  };

  const handlePassWaiverPriority = () => {
    if (waiverPriorityTeams.length === 0) return;
    setWaiverPriorityOffset((prev) => (prev + 1) % waiverPriorityTeams.length);
    setSelectedWaiverTeamId(null);
  };

  const handleWaiverClaim = async (player: DatabasePlayer) => {
    if (!waiverClaimTeam) return;
    if (!isLoggedIn || !currentCoach) {
      alert('Please log in as a coach before claiming a player off waivers.');
      return;
    }

    const targetTeam = waiverClaimTeam.team;
    const upperAbbr = String(targetTeam.abbreviation || '').toUpperCase();
    const targetLeagueId = Number(floorLeagueId) || (floorLeague === 'O' ? 39 : 40);
    const mappedPos: 'G' | 'F' | 'D' =
      player.pos === 'G' ? 'G' : player.pos === 'D' ? 'D' : 'F';

    const confirmMsg = `Claim ${player.player_name} (${mappedPos}, OVR ${player.ovr}) off waivers for ${upperAbbr} (#${waiverClaimTeam.priorityRank} Waiver Priority) and permanently add to League Rosters?`;
    if (!window.confirm(confirmMsg)) return;

    const normP = (n: string) =>
      String(n || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const targetNorm = normP(player.player_name);
    const isODraft = floorLeague === 'O';
    const curConfirmedMap = leaguesRulesById[targetLeagueId]?.confirmed_rosters || {};
    const prevSeason = seasons
      .filter((s) => s.leagueType === (isODraft ? 'O' : 'W') && Number(s.leagueId) < targetLeagueId)
      .sort((a, b) => Number(b.leagueId) - Number(a.leagueId))[0];
    const prevId = prevSeason ? Number(prevSeason.leagueId) : isODraft ? 39 : 40;
    const baseConfirmed = curConfirmedMap?.[upperAbbr]?.players || leaguesRulesById[prevId]?.confirmed_rosters?.[upperAbbr]?.players;

    const existingList: Array<{ playerName: string; pos: 'G' | 'F' | 'D' }> = [];
    const seen = new Set<string>();
    const pushIfNew = (name: string, pos: 'G' | 'F' | 'D') => {
      const k = normP(name);
      if (!k || seen.has(k)) return;
      seen.add(k);
      existingList.push({ playerName: name, pos });
    };

    if (Array.isArray(baseConfirmed) && baseConfirmed.length > 0) {
      baseConfirmed.forEach((cp: any) => {
        const p = String(cp?.pos || 'F').toUpperCase();
        pushIfNew(String(cp?.playerName || cp?.name || ''), p === 'G' ? 'G' : p === 'D' ? 'D' : 'F');
      });
    } else {
      const goalies = ((isODraft ? O_LEAGUE_GOALIES[upperAbbr] : W_LEAGUE_GOALIES[upperAbbr]) || []) as string[];
      const skaters = ((isODraft ? O_LEAGUE_SKATERS[upperAbbr] : W_LEAGUE_SKATERS[upperAbbr]) || []) as string[];
      goalies.forEach((n) => pushIfNew(n, 'G'));
      skaters.forEach((n) => {
        const dbPos = String(allYearPlayersByNorm[normP(n)]?.pos || 'F').toUpperCase();
        pushIfNew(n, dbPos === 'G' ? 'G' : dbPos === 'D' ? 'D' : 'F');
      });
    }

    if (seen.has(targetNorm)) {
      alert(`${player.player_name} is already on ${upperAbbr}'s roster.`);
      return;
    }

    const updatedPlayers = [...existingList, { playerName: player.player_name, pos: mappedPos }];
    const coachForTeam = targetTeam.coach_name || currentCoach.coach_name;

    setClaimingWaiverPlayerId(String(player.player_id));
    try {
      const res = await fetch('/api/roster-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leagueId: targetLeagueId,
          teamId: Number(targetTeam.team_id),
          teamAbbr: upperAbbr,
          coachName: coachForTeam,
          players: updatedPlayers,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to claim player off waivers');

      setLeaguesRulesById((prev) => {
        const cur = prev[targetLeagueId] || {};
        return {
          ...prev,
          [targetLeagueId]: {
            ...cur,
            confirmed_rosters: {
              ...(cur.confirmed_rosters || {}),
              [upperAbbr]: {
                team_id: Number(targetTeam.team_id),
                team_abbr: upperAbbr,
                coach_name: coachForTeam,
                updated_at: new Date().toISOString(),
                players: updatedPlayers,
              },
            },
            free_agents: Array.isArray(json.freeAgents)
              ? json.freeAgents
              : (cur.free_agents || []).filter((fa: any) => normP(fa?.playerName || fa?.player_name || '') !== targetNorm),
          },
        };
      });

      // Remove claimed player from local available rookie/FA pool
      setRookiePool((prev) =>
        prev.filter((rp) => normP(rp.player_name) !== targetNorm)
      );

      // Advance waiver priority if the #1 team made the claim
      if (waiverClaimTeam.priorityRank === 1 && waiverPriorityTeams.length > 0) {
        setWaiverPriorityOffset((prev) => (prev + 1) % waiverPriorityTeams.length);
      }
      setSelectedWaiverTeamId(null);

      setSubmitSuccessMessage(
        `✅ Waiver Claim: ${upperAbbr} claimed ${player.player_name} (${mappedPos}) — permanently added to League Rosters!`
      );
      setTimeout(() => setSubmitSuccessMessage(null), 5000);
    } catch (err: any) {
      alert(`Could not claim player: ${err?.message || 'unknown error'}`);
    } finally {
      setClaimingWaiverPlayerId(null);
    }
  };

  // Compute automated Team Needs & Career Longevity analysis for activeRosterTeam
  const activeTeamNeeds = useMemo(() => {
    const needs: Array<{
      id: string;
      pos: 'G' | 'D' | 'F';
      priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
      label: string;
      reason: string;
    }> = [];

    if (!activeRosterTeam || activeTeamRosterData.totalCount === 0) return needs;

    const enrichPlayer = (p: any) => {
      const seasons =
        p.careerSeasons && p.careerSeasons.length > 0
          ? p.careerSeasons
          : [{ year: Number(rookieClassYear) || 2014, ovr: p.ovr }];
      const curOvr = Number(seasons[0]?.ovr || p.ovr || 0);
      const extraYears = Math.max(0, seasons.length - 1);
      const futureOvrs = seasons.slice(1).map((s: any) => Number(s.ovr || 0));
      const lastOvr = futureOvrs.length > 0 ? futureOvrs[futureOvrs.length - 1] : curOvr;
      const maxFutureOvr = futureOvrs.length > 0 ? Math.max(...futureOvrs) : curOvr;
      const avgFutureOvr =
        futureOvrs.length > 0
          ? Math.round(futureOvrs.reduce((a: number, b: number) => a + b, 0) / futureOvrs.length)
          : curOvr;
      const isDeclining =
        extraYears === 0 ||
        (futureOvrs.length > 0 && (avgFutureOvr < curOvr - 3 || lastOvr < curOvr - 5 || maxFutureOvr < 65));
      return {
        ...p,
        curOvr,
        extraYears,
        lastOvr,
        maxFutureOvr,
        avgFutureOvr,
        isDeclining
      };
    };

    const gSorted = activeTeamRosterData.goalies.map(enrichPlayer).sort((a, b) => b.curOvr - a.curOvr);
    const dSorted = activeTeamRosterData.skaters
      .filter(s => s.rolePos === 'D')
      .map(enrichPlayer)
      .sort((a, b) => b.curOvr - a.curOvr);
    const fSorted = activeTeamRosterData.skaters
      .filter(s => s.rolePos !== 'D')
      .map(enrichPlayer)
      .sort((a, b) => b.curOvr - a.curOvr);

    // 1. Goalie Needs
    const g1 = gSorted[0];
    const g2 = gSorted[1];
    const hasLongTermFranchiseG = gSorted.some(
      g => g.extraYears >= 4 && (g.curOvr >= 75 || g.maxFutureOvr >= 78)
    );

    if (!g1) {
      needs.push({
        id: 'need-g-none',
        pos: 'G',
        priority: 'CRITICAL',
        label: 'Franchise Starting Goalie',
        reason: 'No goaltender currently rostered'
      });
    } else if (g1.extraYears <= 2 && !hasLongTermFranchiseG) {
      const yrsText = g1.extraYears === 0 ? 'Final yr' : `+${g1.extraYears} yr${g1.extraYears === 1 ? '' : 's'} left`;
      const trendText = g1.isDeclining || g1.extraYears <= 2 ? ' & declining' : '';
      const backupNote = g2
        ? ` • Backup ${g2.name} (${g2.curOvr} OVR, ${g2.extraYears === 0 ? 'Final yr' : `+${g2.extraYears} yr${g2.extraYears === 1 ? '' : 's'}`})`
        : '';
      needs.push({
        id: 'need-g-longterm',
        pos: 'G',
        priority: 'CRITICAL',
        label: 'Long-Term / Franchise Goalie',
        reason: `${g1.name} (${g1.curOvr} OVR, ${yrsText}${trendText})${backupNote}`
      });
    } else if (g1.curOvr < 73 && g1.maxFutureOvr < 78) {
      needs.push({
        id: 'need-g-starter',
        pos: 'G',
        priority: 'HIGH',
        label: 'Franchise #1 Goalie Upgrade',
        reason: `Starter ${g1.name} is ${g1.curOvr} OVR (+${g1.extraYears} yrs) — needs elite #1 netminder`
      });
    } else if (!g2 || g2.curOvr < 55 || g2.extraYears <= 1) {
      needs.push({
        id: 'need-g-backup',
        pos: 'G',
        priority: 'MEDIUM',
        label: 'Long-Term Backup / #2 Goalie',
        reason: g2
          ? `${g2.name} (${g2.curOvr} OVR, ${g2.extraYears === 0 ? 'Final yr' : `+${g2.extraYears} yr${g2.extraYears === 1 ? '' : 's'} left`})`
          : 'Only 1 goalie on roster'
      });
    }

    // 2. Defensemen Needs
    const dTop = dSorted[0];
    const dWeak = dSorted[dSorted.length - 1];
    const dAgingCore = dSorted.filter(d => d.extraYears <= 2 && d.curOvr >= 68);

    if (dSorted.length < 3) {
      needs.push({
        id: 'need-d-count',
        pos: 'D',
        priority: 'HIGH',
        label: 'Starting Defenseman',
        reason: `Only ${dSorted.length} defensemen on roster`
      });
    } else if (!dTop || dTop.curOvr < 75) {
      needs.push({
        id: 'need-d-no1',
        pos: 'D',
        priority: 'HIGH',
        label: '#1 Franchise Defenseman',
        reason: `Top D ${dTop?.name || 'N/A'} is ${dTop?.curOvr || 0} OVR — lacks elite top-pair anchor`
      });
    } else if (dAgingCore.length > 0) {
      const d0 = dAgingCore[0];
      const yrsText = d0.extraYears === 0 ? 'Final yr' : `+${d0.extraYears} yr${d0.extraYears === 1 ? '' : 's'} left`;
      needs.push({
        id: 'need-d-longterm',
        pos: 'D',
        priority: 'HIGH',
        label: 'Long-Term Top-4 Defenseman',
        reason: `${d0.name} (${d0.curOvr} OVR, ${yrsText}${d0.isDeclining ? ' & declining' : ''})`
      });
    } else if (dWeak && dWeak.curOvr < 65) {
      const dSecondWeak = dSorted.length >= 2 ? dSorted[dSorted.length - 2] : null;
      needs.push({
        id: 'need-d-depth',
        pos: 'D',
        priority: dWeak.curOvr < 55 ? 'HIGH' : 'MEDIUM',
        label: dWeak.curOvr < 55 ? 'Top-4 Defenseman Upgrade' : 'Depth Defenseman Upgrade',
        reason:
          dSecondWeak && dSecondWeak.curOvr < 65
            ? `${dWeak.name} (${dWeak.curOvr} OVR) & ${dSecondWeak.name} (${dSecondWeak.curOvr} OVR)`
            : `Upgrade over ${dWeak.name} (${dWeak.curOvr} OVR, +${dWeak.extraYears} yrs)`
      });
    }

    // 3. Forwards Needs
    const fTop = fSorted[0];
    const fWeak = fSorted[fSorted.length - 1];
    const fAgingCore = fSorted.filter(f => f.extraYears <= 2 && f.curOvr >= 72);

    if (fSorted.length < 5) {
      needs.push({
        id: 'need-f-count',
        pos: 'F',
        priority: 'HIGH',
        label: 'Starting Forward',
        reason: `Only ${fSorted.length} forwards on roster`
      });
    } else if (!fTop || fTop.curOvr < 80) {
      needs.push({
        id: 'need-f-no1',
        pos: 'F',
        priority: 'HIGH',
        label: 'Franchise 1st-Line Scorer',
        reason: `Top F ${fTop?.name || 'N/A'} is ${fTop?.curOvr || 0} OVR — needs primary offensive weapon`
      });
    } else if (fAgingCore.length > 0) {
      const f0 = fAgingCore[0];
      const yrsText = f0.extraYears === 0 ? 'Final yr' : `+${f0.extraYears} yr${f0.extraYears === 1 ? '' : 's'} left`;
      needs.push({
        id: 'need-f-longterm',
        pos: 'F',
        priority: 'HIGH',
        label: 'Long-Term Top-6 Forward',
        reason: `${f0.name} (${f0.curOvr} OVR, ${yrsText}${f0.isDeclining ? ' & declining' : ''})`
      });
    } else if (fWeak && fWeak.curOvr < 68) {
      const fSecondWeak = fSorted.length >= 2 ? fSorted[fSorted.length - 2] : null;
      needs.push({
        id: 'need-f-depth',
        pos: 'F',
        priority: fWeak.curOvr < 58 ? 'HIGH' : 'MEDIUM',
        label: 'Scoring Winger / Forward Upgrade',
        reason:
          fSecondWeak && fSecondWeak.curOvr < 68
            ? `${fWeak.name} (${fWeak.curOvr} OVR) & ${fSecondWeak.name} (${fSecondWeak.curOvr} OVR)`
            : `Upgrade over ${fWeak.name} (${fWeak.curOvr} OVR, +${fWeak.extraYears} yrs)`
      });
    }

    const pOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
    return needs.sort((a, b) => pOrder[a.priority] - pOrder[b.priority]);
  }, [activeRosterTeam, activeTeamRosterData, rookieClassYear]);

  // Load remaining career seasons (from current draft season onward) for all players on activeRosterTeam
  useEffect(() => {
    const allRosterPlayers = [...activeTeamRosterData.skaters, ...activeTeamRosterData.goalies];
    if (allRosterPlayers.length === 0) return;

    const minYear = Number(rookieClassYear) || 2014;
    const normName = (name: string) =>
      String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const normAlias = (name: string) => {
      const cleaned = String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[.'’-]/g, ' ')
        .replace(/\s+/g, ' ');
      const parts = cleaned.split(' ').filter(Boolean);
      if (parts.length < 2) return normName(name);
      const firstMap: Record<string, string> = {
        alexander: 'alex', michael: 'mike', matthew: 'matt', christopher: 'chris',
        nicholas: 'nick', niklas: 'nicklas', daniel: 'dan', steven: 'steve',
        stephen: 'steve', anthony: 'tony', thomas: 'tom', william: 'bill',
        robert: 'bob', edward: 'ed', joseph: 'joe', zachary: 'zach',
        bradley: 'brad', patrick: 'pat', samuel: 'sam', benjamin: 'ben',
        jonathan: 'jon', evgeny: 'evgeni'
      };
      const first = firstMap[parts[0]] || parts[0];
      return `${first}${parts.slice(1).join('')}`.replace(/[^a-z0-9]/g, '');
    };

    const lastNames = Array.from(
      new Set(
        allRosterPlayers
          .map(p => {
            const parts = p.name.replace(/[^a-zA-Z\s-]/g, ' ').trim().split(/\s+/);
            return parts[parts.length - 1] || '';
          })
          .filter(ln => ln.length >= 2)
      )
    );
    if (lastNames.length === 0) return;

    let cancelled = false;
    async function loadRosterCareerRemaining() {
      try {
        const orFilter = lastNames.map(ln => `player_name.ilike.%${ln}%`).join(',');
        const { data: careerRows, error } = await supabase
          .from('league_player_database')
          .select('player_id, player_name, pos, team_default, rookie, star_rating, ratings, player_info')
          .or(orFilter)
          .limit(1000);

        if (cancelled || error || !careerRows) return;

        const targetNorms = new Set<string>();
        const rolePosByNorm: Record<string, string> = {};
        allRosterPlayers.forEach(rp => {
          const n = normName(rp.name);
          const a = normAlias(rp.name);
          if (n) {
            targetNorms.add(n);
            rolePosByNorm[n] = rp.rolePos;
          }
          if (a) {
            targetNorms.add(a);
            rolePosByNorm[a] = rp.rolePos;
          }
        });

        const groupedByKey: Record<
          string,
          Map<
            number,
            {
              year: number;
              nhlTeam: string;
              pos: string;
              ovr: number;
              weightLbs: string | number;
              hand: string;
              attrs: Array<{ short: string; label: string; level: number; raw?: number }>;
            }
          >
        > = {};

        careerRows.forEach((row: any) => {
          const pName = String(row?.player_name || '').trim();
          if (!pName) return;
          const n = normName(pName);
          const a = normAlias(pName);
          if (!targetNorms.has(n) && !targetNorms.has(a)) return;

          const info = parseRatingJsonObj(row.player_info);
          const yr = Number(info?.source_year || 0);
          if (!yr || yr < minYear) return;

          const posToUse = rolePosByNorm[n] || rolePosByNorm[a] || row.pos || 'F';
          const parsed = extractDraftPlayerRatings(row.ratings, row.player_info, posToUse, parsePlayerOvr(row.ratings));
          const seasonEntry = {
            year: yr,
            nhlTeam: String(info?.source_team || row.team_default || '').trim(),
            pos: posToUse,
            ovr: parsed.ovr,
            weightLbs: parsed.weightLbs,
            hand: parsed.hand,
            attrs: parsed.attrs
          };

          [n, a].forEach(key => {
            if (!key) return;
            if (!groupedByKey[key]) groupedByKey[key] = new Map();
            const existing = groupedByKey[key].get(yr);
            if (!existing || seasonEntry.ovr >= existing.ovr) {
              groupedByKey[key].set(yr, seasonEntry);
            }
          });
        });

        const nextMap: typeof rosterCareerByNorm = {};
        Object.entries(groupedByKey).forEach(([key, yrMap]) => {
          nextMap[key] = Array.from(yrMap.values()).sort((x, y) => x.year - y.year);
        });

        setRosterCareerByNorm(nextMap);
      } catch (err) {
        console.error('Failed to load roster career progression:', err);
      }
    }

    loadRosterCareerRemaining();
    return () => {
      cancelled = true;
    };
  }, [
    activeRosterTeam?.team_id,
    rookieClassYear,
    activeTeamRosterData.totalCount,
    selectedPicksForFloor.length
  ]);

  // Keep Spotlight Card synced to active draft class (either first pick made, or #1 available prospect for the team on the clock)
  useEffect(() => {
    if (activeTab !== 'floor') return;
    const currentDraftPicks = data.filter(d => d.leagueId === floorLeagueId && d.player && d.player !== 'N/A');
    if (currentDraftPicks.length > 0) {
      if (!podium || podium.leagueId !== floorLeagueId) {
        setPodium(currentDraftPicks[0]);
      }
      return;
    }
    if (availableRookies.length > 0 && (!podium || podium.leagueId !== floorLeagueId || podium.player === 'N/A')) {
      const topProspect = availableRookies[0];
      setPodium({
        team: nextEmptyPickSlot.team,
        teamId: nextEmptyPickSlot.teamId,
        coachId: nextEmptyPickSlot.coachId,
        coachName: nextEmptyPickSlot.coachName,
        rd: nextEmptyPickSlot.rd,
        pk: nextEmptyPickSlot.pk,
        player: topProspect.player_name,
        playerId: topProspect.player_id,
        pos: topProspect.pos,
        ovr: topProspect.ovr,
        transaction: 'Top Available Prospect',
        logo: nextEmptyPickSlot.logo,
        year: nextEmptyPickSlot.year,
        leagueId: floorLeagueId,
        seasonBadge: nextEmptyPickSlot.seasonBadge,
        seasonName: nextEmptyPickSlot.seasonName,
        leagueType: nextEmptyPickSlot.leagueType,
        ratings: topProspect.ratings,
        playerInfo: topProspect.player_info
      });
    }
  }, [activeTab, floorLeagueId, data, availableRookies, nextEmptyPickSlot, podium]);

  // =========================================================================
  // PICK CLOCK WINDOW ENGINE (Round 1 = 10 Min Window, Round 2+ = 5 Min Window)
  // =========================================================================
  const pickWindowMinutes = useMemo(() => {
    return Number(nextEmptyPickSlot?.rd) === 1 ? 10 : 5;
  }, [nextEmptyPickSlot?.rd]);

  const pickWindowTotalMs = pickWindowMinutes * 60 * 1000;
  const pickClockStorageKey = `nhl95_draft_clock_${floorLeagueId}_${nextEmptyPickSlot?.rd || 1}_${nextEmptyPickSlot?.pk || 1}`;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(pickClockStorageKey);
    if (saved) {
      const parsed = Number(saved);
      if (!isNaN(parsed) && parsed > 0) {
        setPickClockStartMs(parsed);
        setIsPickClockPaused(false);
        setPausedRemainingMs(null);
        return;
      }
    }
    const now = Date.now();
    window.localStorage.setItem(pickClockStorageKey, String(now));
    setPickClockStartMs(now);
    setIsPickClockPaused(false);
    setPausedRemainingMs(null);
  }, [pickClockStorageKey]);

  const pickClockRemainingMs = useMemo(() => {
    if (isPickClockPaused && pausedRemainingMs !== null) {
      return Math.max(0, pausedRemainingMs);
    }
    const elapsed = Math.max(0, currentTime - pickClockStartMs);
    return Math.max(0, pickWindowTotalMs - elapsed);
  }, [currentTime, pickClockStartMs, pickWindowTotalMs, isPickClockPaused, pausedRemainingMs]);

  const pickClockMinutesStr = String(Math.floor(pickClockRemainingMs / 60000)).padStart(2, '0');
  const pickClockSecondsStr = String(Math.floor((pickClockRemainingMs % 60000) / 1000)).padStart(2, '0');
  const pickClockPct = Math.max(0, Math.min(100, (pickClockRemainingMs / pickWindowTotalMs) * 100));
  const isPickClockExpired = pickClockRemainingMs <= 0;

  const resetPickClock = () => {
    const now = Date.now();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(pickClockStorageKey, String(now));
    }
    setPickClockStartMs(now);
    setIsPickClockPaused(false);
    setPausedRemainingMs(null);
  };

  const togglePickClockPause = () => {
    if (isPickClockPaused) {
      const remaining = pausedRemainingMs ?? pickWindowTotalMs;
      const newStart = Date.now() - (pickWindowTotalMs - remaining);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(pickClockStorageKey, String(newStart));
      }
      setPickClockStartMs(newStart);
      setIsPickClockPaused(false);
      setPausedRemainingMs(null);
    } else {
      const elapsed = Math.max(0, Date.now() - pickClockStartMs);
      setPausedRemainingMs(Math.max(0, pickWindowTotalMs - elapsed));
      setIsPickClockPaused(true);
    }
  };

  // Check if Currently Logged-in Coach is On The Clock
  const isCurrentCoachOnClock = useMemo(() => {
    if (!isLoggedIn || !currentCoach) return false;
    if (!nextEmptyPickSlot) return false;

    // Check by coach_id match
    if (nextEmptyPickSlot.coachId && Number(nextEmptyPickSlot.coachId) === Number(currentCoach.coach_id)) {
      return true;
    }
    // Check by coach_name match
    if (nextEmptyPickSlot.coachName && nextEmptyPickSlot.coachName.trim().toLowerCase() === currentCoach.coach_name.trim().toLowerCase()) {
      return true;
    }

    return false;
  }, [isLoggedIn, currentCoach, nextEmptyPickSlot]);

  // Past Drafts Filtered Records
  const pastDraftsData = useMemo(() => {
    return data.filter(d => {
      if (d.leagueId !== pastLeagueId) return false;
      if (!d.player || d.player === "N/A") return false;

      if (pastSearchQuery.trim()) {
        const q = pastSearchQuery.toLowerCase().trim();
        const matches = 
          d.player.toLowerCase().includes(q) ||
          d.team.toLowerCase().includes(q) ||
          (d.coachName && d.coachName.toLowerCase().includes(q)) ||
          (d.pos && d.pos.toLowerCase().includes(q)) ||
          d.pk.toString().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [data, pastLeagueId, pastSearchQuery]);

  const pastDraftStats = useMemo(() => {
    if (pastDraftsData.length === 0) {
      return { count: 0, avgOvr: 0, topPick: null, topPosition: 'N/A' };
    }
    const withOvr = pastDraftsData.filter(d => d.ovr !== null && d.ovr > 0);
    const avg = withOvr.length > 0 
      ? Math.round(withOvr.reduce((acc, d) => acc + (d.ovr || 0), 0) / withOvr.length) 
      : 0;

    const topPick = [...pastDraftsData].sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];

    const posCounts: Record<string, number> = {};
    pastDraftsData.forEach(d => {
      if (d.pos) posCounts[d.pos] = (posCounts[d.pos] || 0) + 1;
    });
    let topPos = 'F';
    let maxPosCount = 0;
    Object.entries(posCounts).forEach(([pos, cnt]) => {
      if (cnt > maxPosCount) {
        maxPosCount = cnt;
        topPos = pos;
      }
    });

    return {
      count: pastDraftsData.length,
      avgOvr: avg,
      topPick,
      topPosition: topPos
    };
  }, [pastDraftsData]);

  const filteredDbPlayers = useMemo(() => {
    if (!coachSearch.trim()) return availableRookies.slice(0, 10);
    const q = coachSearch.toLowerCase().trim();
    return availableRookies
      .filter(
        p =>
          p.player_name.toLowerCase().includes(q) ||
          p.pos.toLowerCase().includes(q) ||
          p.team_default.toLowerCase().includes(q) ||
          (p.orig_nhl_team || '').toLowerCase().includes(q) ||
          (p.prospectType || '').toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [availableRookies, coachSearch]);

  // Only the coach that owns the pick on the clock — OR Coach UltraMagnus (acting on behalf of a coach unable to pick) — may submit it.
  // (If the franchise has no linked coach, any signed-in coach may submit.)
  const slotHasCoach = !!(nextEmptyPickSlot.coachId || nextEmptyPickSlot.coachName);
  const coachMayPickNow = isLoggedIn && !!currentCoach && (!slotHasCoach || isCurrentCoachOnClock || isUltraMagnusAdmin);

  // Handle Coach Pick Submission: fills the pre-generated slot in league_drafts
  const handleSubmitPick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftLockStatus.isLocked) {
      alert(
        draftLockStatus.targetDate
          ? `The ${activeFloorSeasonMeta?.seasonBadge} draft is locked until ${draftLockStatus.targetDate.toLocaleString()} (or until started by the Commissioner).`
          : `The ${activeFloorSeasonMeta?.seasonBadge} draft is currently on standby and has not been started yet.`
      );
      return;
    }
    if (!isLoggedIn) {
      openLoginModal('Draft Submissions');
      return;
    }

    const targetSlot = nextEmptyPickSlot;
    if (!coachMayPickNow) {
      alert(`It is ${targetSlot.team}'s pick${targetSlot.coachName ? ` (Coach ${targetSlot.coachName})` : ''}. Only that coach can submit it.`);
      return;
    }
    if (!coachSelectedPlayer) {
      alert('Please select a rookie from the prospect pool.');
      return;
    }

    setIsSubmitting(true);
    try {
      const player = coachSelectedPlayer;

      // Make sure nobody else has already taken this rookie in this draft
      const { data: taken, error: takenErr } = await supabase
        .from('league_drafts')
        .select('draft_id')
        .eq('league_id', Number(targetSlot.leagueId))
        .eq('player_id', player.player_id)
        .limit(1);
      if (takenErr) throw takenErr;
      if (taken && taken.length > 0) {
        alert(`${player.player_name} has already been selected in this draft. Please choose another player.`);
        return;
      }

      const isWaiverPick = (targetSlot.transaction || '').toLowerCase().startsWith('waiver');
      const transaction = coachTransactionNote.trim() || (isWaiverPick ? 'Waiver' : 'Drafted');

      // Find the next empty slot on the clock after this pick
      const nextSlotAfterThis = projectedFloorRows.find(
        r =>
          (r.rd > targetSlot.rd || (r.rd === targetSlot.rd && r.pk > targetSlot.pk)) &&
          !isSlotPassed(r.transaction) &&
          (!r.player || r.player === 'N/A')
      );

      const discordNotification = {
        playerName: player.player_name,
        pos: player.pos,
        ovr: player.ovr,
        teamName: targetSlot.team,
        coachName: targetSlot.coachName || currentCoach?.coach_name || null,
        logoUrl: targetSlot.logo || null,
        round: targetSlot.rd,
        pickNumber: targetSlot.pk,
        seasonBadge: targetSlot.seasonBadge,
        leagueType: targetSlot.leagueType || floorLeague,
        leagueId: Number(targetSlot.leagueId || floorLeagueId),
        transactionType: transaction,
        nextOnClock: nextSlotAfterThis
          ? {
              team: nextSlotAfterThis.team,
              teamId: nextSlotAfterThis.teamId,
              coachId: nextSlotAfterThis.coachId || null,
              coachName: nextSlotAfterThis.coachName || null,
              discordHandle:
                nextSlotAfterThis.coachId && coachHandlesMap.get(Number(nextSlotAfterThis.coachId))
                  ? coachHandlesMap.get(Number(nextSlotAfterThis.coachId))
                  : null,
              rd: nextSlotAfterThis.rd,
              pk: nextSlotAfterThis.pk,
              clockWindowMinutes: Number(nextSlotAfterThis.rd) === 1 ? 10 : 5
            }
          : null
      };

      let savedDraftId = targetSlot.draftId;
      if (savedDraftId) {
        const res = await fetch('/api/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'submit_pick',
            draftId: savedDraftId,
            updatePayload: { player_id: player.player_id, transaction_type: transaction },
            discordNotification
          })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to update pick');
        const updated = json.data;
        if (!updated || updated.length === 0) {
          alert('This pick was already filled (or the database refused the update). Refresh the page and try again.');
          return;
        }
      } else {
        // Materialize the projected draft order in league_drafts with this pick filled
        const rowsToInsert = projectedFloorRows.map(slot => ({
          league_id: Number(slot.leagueId),
          team_id: slot.teamId,
          player_id: slot.rd === targetSlot.rd && slot.pk === targetSlot.pk ? player.player_id : null,
          round: slot.rd,
          pick_number: slot.pk,
          year: slot.year,
          transaction_type: slot.rd === targetSlot.rd && slot.pk === targetSlot.pk ? transaction : slot.transaction
        }));
        const res = await fetch('/api/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'submit_pick',
            rowsToInsert,
            discordNotification
          })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to insert draft order & pick');
        const insertedAll = json.data;
        const builtAll: DraftData[] = (insertedAll || []).map((d: any) => {
          const t = teamsMap.get(Number(d.team_id));
          const isThisPick = Number(d.round) === targetSlot.rd && Number(d.pick_number) === targetSlot.pk;
          return {
            id: `draft-${d.draft_id}`,
            draftId: Number(d.draft_id),
            team: t?.team_name || targetSlot.team,
            teamId: Number(d.team_id),
            coachId: t?.coach_id || null,
            coachName: t?.coach_name || null,
            rd: Number(d.round),
            pk: Number(d.pick_number),
            player: isThisPick ? player.player_name : 'N/A',
            playerId: isThisPick ? player.player_id : undefined,
            pos: isThisPick ? player.pos : null,
            ovr: isThisPick ? player.ovr : null,
            transaction: d.transaction_type,
            logo: t?.logo_url || '',
            year: Number(d.year),
            leagueId: floorLeagueId,
            seasonBadge: targetSlot.seasonBadge,
            seasonName: targetSlot.seasonName,
            leagueType: targetSlot.leagueType,
            ratings: isThisPick ? (player.ratings || undefined) : undefined,
            playerInfo: isThisPick ? (player.player_info || undefined) : undefined,
            isSubmitted: isThisPick
          };
        });
        builtAll.sort((a, b) => a.rd - b.rd || a.pk - b.pk);
        const chosenRow = builtAll.find(b => b.rd === targetSlot.rd && b.pk === targetSlot.pk);
        savedDraftId = chosenRow?.draftId;
        setData(prev => [...builtAll, ...prev.filter(d => d.leagueId !== floorLeagueId)]);
      }

      const newDraftData: DraftData = {
        ...targetSlot,
        draftId: savedDraftId,
        player: player.player_name,
        playerId: player.player_id,
        pos: player.pos,
        ovr: player.ovr,
        transaction,
        ratings: player.ratings || undefined,
        playerInfo: player.player_info || undefined,
        isSubmitted: true
      };

      if (targetSlot.draftId) {
        setData(prev => prev.map(d => (d.draftId === targetSlot.draftId ? newDraftData : d)));
      }

      // Broadcast live pick to all coaches in the Draft War Room & post system alert in Draft Chat
      const sysChatMsg = {
        id: `dchat_pick_${Date.now()}_${targetSlot.pk}`,
        sender: 'WAR ROOM WIRE',
        text: `🚨 PICK #${targetSlot.pk} (Rd ${targetSlot.rd}): ${targetSlot.team}${
          targetSlot.coachName ? ` (${targetSlot.coachName})` : ''
        } selects ${player.player_name} (${player.pos}, OVR ${player.ovr})!`,
        draftBadge: targetSlot.seasonBadge,
        isSystem: true,
        sentAt: Date.now()
      };
      setDraftChatMessages(prev => [...prev.slice(-59), sysChatMsg]);
      draftChannelRef.current?.send({
        type: 'broadcast',
        event: 'draft-chat',
        payload: sysChatMsg
      });
      draftChannelRef.current?.send({
        type: 'broadcast',
        event: 'draft-pick-made',
        payload: { newDraftRow: newDraftData }
      });

      setPodium(newDraftData);
      setSubmitSuccessMessage(
        `🎉 SELECTION SUBMITTED: ${targetSlot.team} selects ${player.player_name} with Pick #${targetSlot.pk} (Rd ${targetSlot.rd}) for ${targetSlot.seasonBadge} • Pushed to ${activeDiscordChannelLabel}!`
      );
      setTimeout(() => setSubmitSuccessMessage(null), 6000);

      // Reset form
      setCoachSearch('');
      setCoachSelectedPlayer(null);
      setCoachTransactionNote('');
      setOverridePickSlot(null);
    } catch (err: any) {
      console.error('Submission failed:', err);
      alert(`Could not save the pick: ${err?.message || 'unknown error'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Pass Pick: marks the slot as Passed (no player selected) and advances the clock
  const handlePassPick = async () => {
    if (draftLockStatus.isLocked) {
      alert(
        draftLockStatus.targetDate
          ? `The ${activeFloorSeasonMeta?.seasonBadge} draft is locked until ${draftLockStatus.targetDate.toLocaleString()} (or until started by the Commissioner).`
          : `The ${activeFloorSeasonMeta?.seasonBadge} draft is currently on standby and has not been started yet.`
      );
      return;
    }
    if (!isLoggedIn) {
      openLoginModal('Draft Submissions');
      return;
    }

    const targetSlot = nextEmptyPickSlot;
    if (!coachMayPickNow) {
      alert(`It is ${targetSlot.team}'s pick${targetSlot.coachName ? ` (Coach ${targetSlot.coachName})` : ''}. Only that coach can pass it.`);
      return;
    }
    if (
      !window.confirm(
        `Pass on Round ${targetSlot.rd}, Pick #${targetSlot.pk} for ${targetSlot.team}? No player will be selected.`
      )
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const nextSlotAfterThis = projectedFloorRows.find(
        r =>
          (r.rd > targetSlot.rd || (r.rd === targetSlot.rd && r.pk > targetSlot.pk)) &&
          !isSlotPassed(r.transaction) &&
          (!r.player || r.player === 'N/A')
      );

      const discordNotification = {
        playerName: 'PASSED (No Selection)',
        pos: '-',
        ovr: 0,
        teamName: targetSlot.team,
        coachName: targetSlot.coachName || currentCoach?.coach_name || null,
        logoUrl: targetSlot.logo || null,
        round: targetSlot.rd,
        pickNumber: targetSlot.pk,
        seasonBadge: targetSlot.seasonBadge,
        leagueType: targetSlot.leagueType || floorLeague,
        leagueId: Number(targetSlot.leagueId || floorLeagueId),
        transactionType: 'Passed',
        nextOnClock: nextSlotAfterThis
          ? {
              team: nextSlotAfterThis.team,
              teamId: nextSlotAfterThis.teamId,
              coachId: nextSlotAfterThis.coachId || null,
              coachName: nextSlotAfterThis.coachName || null,
              discordHandle:
                nextSlotAfterThis.coachId && coachHandlesMap.get(Number(nextSlotAfterThis.coachId))
                  ? coachHandlesMap.get(Number(nextSlotAfterThis.coachId))
                  : null,
              rd: nextSlotAfterThis.rd,
              pk: nextSlotAfterThis.pk,
              clockWindowMinutes: Number(nextSlotAfterThis.rd) === 1 ? 10 : 5
            }
          : null
      };

      let savedDraftId = targetSlot.draftId;
      if (savedDraftId) {
        const res = await fetch('/api/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'submit_pick',
            draftId: savedDraftId,
            updatePayload: { player_id: null, transaction_type: 'Passed' },
            discordNotification
          })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to pass pick');
      } else {
        const rowsToInsert = projectedFloorRows.map(slot => ({
          league_id: Number(slot.leagueId),
          team_id: slot.teamId,
          player_id: null,
          round: slot.rd,
          pick_number: slot.pk,
          year: slot.year,
          transaction_type: slot.rd === targetSlot.rd && slot.pk === targetSlot.pk ? 'Passed' : slot.transaction
        }));
        const res = await fetch('/api/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'submit_pick',
            rowsToInsert,
            discordNotification
          })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to insert draft order & pass pick');
        const insertedAll = json.data;
        const builtAll: DraftData[] = (insertedAll || []).map((d: any) => {
          const t = teamsMap.get(Number(d.team_id));
          const isThisPick = Number(d.round) === targetSlot.rd && Number(d.pick_number) === targetSlot.pk;
          return {
            id: `draft-${d.draft_id}`,
            draftId: Number(d.draft_id),
            team: t?.team_name || targetSlot.team,
            teamId: Number(d.team_id),
            coachId: t?.coach_id || null,
            coachName: t?.coach_name || null,
            rd: Number(d.round),
            pk: Number(d.pick_number),
            player: 'N/A',
            playerId: undefined,
            pos: null,
            ovr: null,
            transaction: d.transaction_type,
            logo: t?.logo_url || '',
            year: Number(d.year),
            leagueId: floorLeagueId,
            seasonBadge: targetSlot.seasonBadge,
            seasonName: targetSlot.seasonName,
            leagueType: targetSlot.leagueType,
            isSubmitted: isThisPick
          };
        });
        builtAll.sort((a, b) => a.rd - b.rd || a.pk - b.pk);
        const chosenRow = builtAll.find(b => b.rd === targetSlot.rd && b.pk === targetSlot.pk);
        savedDraftId = chosenRow?.draftId;
        setData(prev => [...builtAll, ...prev.filter(d => d.leagueId !== floorLeagueId)]);
      }

      const passedDraftData: DraftData = {
        ...targetSlot,
        draftId: savedDraftId,
        player: 'N/A',
        playerId: undefined,
        pos: null,
        ovr: null,
        transaction: 'Passed',
        isSubmitted: true
      };

      if (targetSlot.draftId) {
        setData(prev => prev.map(d => (d.draftId === targetSlot.draftId ? passedDraftData : d)));
      }

      const sysChatMsg = {
        id: `dchat_pass_${Date.now()}_${targetSlot.pk}`,
        sender: 'WAR ROOM WIRE',
        text: `⏭️ PICK #${targetSlot.pk} (Rd ${targetSlot.rd}): ${targetSlot.team}${
          targetSlot.coachName ? ` (${targetSlot.coachName})` : ''
        } PASSED (No selection).`,
        draftBadge: targetSlot.seasonBadge,
        isSystem: true,
        sentAt: Date.now()
      };
      setDraftChatMessages(prev => [...prev.slice(-59), sysChatMsg]);
      draftChannelRef.current?.send({
        type: 'broadcast',
        event: 'draft-chat',
        payload: sysChatMsg
      });
      draftChannelRef.current?.send({
        type: 'broadcast',
        event: 'draft-pick-made',
        payload: { newDraftRow: passedDraftData }
      });

      setSubmitSuccessMessage(
        `⏭️ PICK PASSED: ${targetSlot.team} passed on Pick #${targetSlot.pk} (Rd ${targetSlot.rd}) for ${targetSlot.seasonBadge}.`
      );
      setTimeout(() => setSubmitSuccessMessage(null), 6000);

      setCoachSearch('');
      setCoachSelectedPlayer(null);
      setCoachTransactionNote('');
      setOverridePickSlot(null);
    } catch (err: any) {
      console.error('Pass pick failed:', err);
      alert(`Could not pass the pick: ${err?.message || 'unknown error'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Send a prospect from the Prospects tab into the selection desk
  // Reset cached prospect careers when the draft class changes
  useEffect(() => {
    setExpandedProspectIds(new Set());
    setProspectCareerById({});
  }, [rookieClassYear]);

  const loadProspectCareer = async (player: DatabasePlayer) => {
    const id = String(player.player_id);
    setProspectCareerById(prev => ({ ...prev, [id]: 'loading' }));
    try {
      const norm = (v: string) =>
        String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      const target = norm(player.player_name);
      const parts = String(player.player_name || '').replace(/[^a-zA-Z\s-]/g, ' ').trim().split(/\s+/);
      const last = parts[parts.length - 1] || player.player_name;
      const firstInitial = norm(parts[0] || '').charAt(0);
      const lastNorm = norm(last);
      const { data } = await supabase
        .from('league_player_database')
        .select('player_name, pos, ratings, player_info')
        .ilike('player_name', `%${last}%`)
        .limit(1000);
      const startYear = Number(rookieClassYear) || 0;
      const rows = (data || []) as any[];
      const exact = rows.filter(r => norm(r.player_name) === target);
      // Fallback for spelling differences between years (e.g. Evgeny / Evgeni): same last name + first initial
      const pool = exact.length > 0
        ? exact
        : rows.filter(r => {
            const n = norm(r.player_name);
            return n.endsWith(lastNorm) && n.charAt(0) === firstInitial;
          });
      const byYear = new Map<number, ProspectCareerSeason>();
      pool.forEach(row => {
        const info = parseRatingJsonObj(row.player_info);
        const yr = Number(info?.source_year || 0);
        if (!yr || yr <= startYear) return;
        const parsed = extractDraftPlayerRatings(row.ratings, row.player_info, player.pos || row.pos || 'F', parsePlayerOvr(row.ratings));
        const entry: ProspectCareerSeason = {
          year: yr,
          ovr: parsed.ovr,
          weightLbs: parsed.weightLbs,
          hand: parsed.hand,
          attrs: parsed.attrs
        };
        const existing = byYear.get(yr);
        if (!existing || entry.ovr >= existing.ovr) byYear.set(yr, entry);
      });
      setProspectCareerById(prev => ({ ...prev, [id]: Array.from(byYear.values()).sort((a, b) => a.year - b.year) }));
    } catch {
      setProspectCareerById(prev => ({ ...prev, [id]: [] }));
    }
  };

  const toggleProspectCareer = (player: DatabasePlayer) => {
    const id = String(player.player_id);
    setExpandedProspectIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (!prospectCareerById[id]) loadProspectCareer(player);
  };

  const exportProspectsCsv = () => {
    const list = sortDraftProspectList(prospectRows);
    const isGoalieView = prospectPos === 'G';
    const attrCols = isGoalieView
      ? ['AGI', 'SPD', 'OFA', 'DFA', 'PKC', 'STR', 'STL', 'GVR', 'GVL']
      : ['AGI', 'SPD', 'OFA', 'DFA', 'SHP', 'SHA', 'STH', 'PAS', 'CHK', 'AGR'];
    const esc = (v: unknown) => {
      const str = String(v ?? '');
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const header = ['Rank', 'Player', 'Type', 'Pos', isGoalieView ? 'Glove' : 'Shoots', 'Weight', 'OVR', ...attrCols, 'Orig NHL Team', 'Status'];
    const lines = [header.join(',')];
    list.forEach((pl, idx) => {
      const r = extractDraftPlayerRatings(pl.ratings, pl.player_info, pl.pos, pl.ovr);
      const byShort = new Map(r.attrs.map(a => [a.short, a.level]));
      const pickedBy = draftedPlayerMap.get(String(pl.player_id));
      lines.push(
        [
          idx + 1,
          pl.player_name,
          pl.isFreeAgent ? 'Free Agent' : 'Rookie',
          pl.pos,
          r.hand,
          r.weightLbs,
          pl.ovr ?? r.ovr ?? '',
          ...attrCols.map(c => byShort.get(c) ?? ''),
          pl.orig_nhl_team || pl.team_default || '',
          pickedBy ? `Drafted Rd ${pickedBy.rd} #${pickedBy.pk} (${pickedBy.team})` : 'Available'
        ]
          .map(esc)
          .join(',')
      );
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `draft_prospects_${rookieClassYear}_${prospectTypeFilter.toLowerCase()}_${prospectPos.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const selectProspectForPick = (player: DatabasePlayer) => {
    setCoachSelectedPlayer(player);
    setCoachSearch(player.player_name);
    setPodium({
      team: nextEmptyPickSlot.team,
      teamId: nextEmptyPickSlot.teamId,
      coachId: nextEmptyPickSlot.coachId,
      coachName: nextEmptyPickSlot.coachName,
      rd: nextEmptyPickSlot.rd,
      pk: nextEmptyPickSlot.pk,
      player: player.player_name,
      playerId: player.player_id,
      pos: player.pos,
      ovr: player.ovr,
      transaction: 'Coach Selection Preview',
      logo: nextEmptyPickSlot.logo,
      year: nextEmptyPickSlot.year,
      leagueId: nextEmptyPickSlot.leagueId,
      seasonBadge: nextEmptyPickSlot.seasonBadge,
      seasonName: nextEmptyPickSlot.seasonName,
      leagueType: nextEmptyPickSlot.leagueType,
      ratings: player.ratings,
      playerInfo: player.player_info
    });
    setActiveTab('floor');
    setShowCapital(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Generate the pick order (empty slots, with traded pick ownership applied) for the active draft in league_drafts.
  const handleGenerateDraftOrder = async () => {
    if (!isLoggedIn) {
      openLoginModal('Draft Order Setup');
      return;
    }

    const leagueIdNum = Number(floorLeagueId);
    const meta = activeFloorSeasonMeta;
    const draftRounds = Math.max(1, Math.floor(Number(draftRoundsInput)) || 1);
    const waiverRounds = Math.max(0, Math.floor(Number(waiverRoundsInput)) || 0);

    const existing = data.filter(d => d.leagueId === floorLeagueId);
    if (existing.some(d => d.player && d.player !== 'N/A')) {
      alert('Picks have already been made in this draft, so the order cannot be regenerated.');
      return;
    }

    const confirmed = window.confirm(
      `Create the ${meta?.seasonBadge} draft order?\n\n` +
      `${draftRounds} draft round(s) (worst record first, with traded picks applied) + ${waiverRounds} waiver round(s) (best record first).` +
      (existing.length > 0 ? '\n\nExisting EMPTY pick slots for this draft will be replaced.' : '')
    );
    if (!confirmed) return;

    setIsGeneratingOrder(true);
    try {
      const slots = buildDraftSlotsForLeague(floorLeagueId);
      if (slots.length === 0) {
        throw new Error('No teams were found for this league.');
      }

      const rows = slots.map(slot => ({
        league_id: leagueIdNum,
        team_id: slot.teamId,
        player_id: null,
        round: slot.rd,
        pick_number: slot.pk,
        year: slot.year,
        transaction_type: slot.transaction
      }));

      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_order',
          leagueId: leagueIdNum,
          rows,
          hasExisting: existing.length > 0
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate draft order');
      const inserted = json.data;

      const built: DraftData[] = (inserted || []).map((d: any) => {
        const t = teamsMap.get(Number(d.team_id));
        return {
          id: `draft-${d.draft_id}`,
          draftId: Number(d.draft_id),
          team: t?.team_name || 'Unknown Team',
          teamId: Number(d.team_id),
          coachId: t?.coach_id || null,
          coachName: t?.coach_name || null,
          rd: Number(d.round),
          pk: Number(d.pick_number),
          player: 'N/A',
          pos: null,
          ovr: null,
          transaction: d.transaction_type,
          logo: t?.logo_url || '',
          year: Number(d.year) || meta?.year || 2014,
          leagueId: floorLeagueId,
          seasonBadge: meta?.seasonBadge || `Season ${floorLeagueId}`,
          seasonName: meta?.seasonName || `Season ${floorLeagueId}`,
          leagueType: meta?.leagueType || 'W'
        } as DraftData;
      });
      built.sort((a, b) => a.rd - b.rd || a.pk - b.pk);

      setData(prev => [...built, ...prev.filter(d => d.leagueId !== floorLeagueId)]);
      setOverridePickSlot(null);
      setSubmitSuccessMessage(`📋 DRAFT ORDER CREATED: ${built.length} picks for ${meta?.seasonBadge} (including traded picks).`);
      setTimeout(() => setSubmitSuccessMessage(null), 6000);
    } catch (err: any) {
      console.error('Draft order generation failed:', err);
      alert(`Could not create the draft order: ${err?.message || 'unknown error'}`);
    } finally {
      setIsGeneratingOrder(false);
    }
  };

  // Upload / Sync Draft Capital (including traded future picks) for one or more future seasons to league_drafts
  const handleUploadDraftCapital = async (targetLeagueIds: string[]) => {
    if (!isLoggedIn) {
      openLoginModal('Upload Draft Capital');
      return;
    }
    const labels = targetLeagueIds.map(id => seasons.find(s => s.leagueId === id)?.seasonBadge || resolveSeasonInfo(id).badge).join(', ');
    const confirmed = window.confirm(
      `Upload & sync future Draft Capital (including traded picks) to the database for:\n${labels}?`
    );
    if (!confirmed) return;

    setIsUploadingCapital(true);
    try {
      const batches: Array<{ leagueId: number; rows: any[]; hasExisting: boolean }> = [];
      for (const lId of targetLeagueIds) {
        const existing = data.filter(d => d.leagueId === lId);
        if (existing.some(d => d.player && d.player !== 'N/A')) {
          continue; // Do not overwrite drafts that already have selected players
        }
        const slots = buildDraftSlotsForLeague(lId);
        if (slots.length === 0) continue;
        const leagueIdNum = Number(lId);
        const rows = slots.map(slot => ({
          league_id: leagueIdNum,
          team_id: slot.teamId,
          player_id: null,
          round: slot.rd,
          pick_number: slot.pk,
          year: slot.year,
          transaction_type: slot.transaction
        }));
        batches.push({ leagueId: leagueIdNum, rows, hasExisting: existing.length > 0 });
      }

      if (batches.length === 0) {
        alert('No eligible draft capital slots to upload.');
        return;
      }

      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upload_capital',
          batches
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to upload draft capital');

      let totalUploaded = 0;
      const allNewDraftData: DraftData[] = [];
      const replacedLeagueIds = new Set<string>();
      const results = json.results || {};

      for (const [lId, inserted] of Object.entries(results)) {
        const meta = seasons.find(s => s.leagueId === lId) || resolveSeasonInfo(lId);
        const sBadge = (meta as any)?.seasonBadge || (meta as any)?.badge || `Season ${lId}`;
        const sName = (meta as any)?.seasonName || (meta as any)?.name || `Season ${lId}`;
        const sType = (meta as any)?.leagueType || (meta as any)?.prefix || 'W';

        const built: DraftData[] = ((inserted as any[]) || []).map((d: any) => {
          const t = teamsMap.get(Number(d.team_id));
          return {
            id: `draft-${d.draft_id}`,
            draftId: Number(d.draft_id),
            team: t?.team_name || 'Unknown Team',
            teamId: Number(d.team_id),
            coachId: t?.coach_id || null,
            coachName: t?.coach_name || null,
            rd: Number(d.round),
            pk: Number(d.pick_number),
            player: 'N/A',
            pos: null,
            ovr: null,
            transaction: d.transaction_type,
            logo: t?.logo_url || '',
            year: Number(d.year) || meta?.year || 2014,
            leagueId: lId,
            seasonBadge: sBadge,
            seasonName: sName,
            leagueType: sType
          } as DraftData;
        });
        built.sort((a, b) => a.rd - b.rd || a.pk - b.pk);
        allNewDraftData.push(...built);
        replacedLeagueIds.add(lId);
        totalUploaded += built.length;
      }

      if (replacedLeagueIds.size > 0) {
        setData(prev => [...allNewDraftData, ...prev.filter(d => !replacedLeagueIds.has(d.leagueId))]);
      }
      setSubmitSuccessMessage(`✅ DRAFT CAPITAL UPLOADED: ${totalUploaded} pick slots synced to league_drafts for ${labels}.`);
      setTimeout(() => setSubmitSuccessMessage(null), 6000);
    } catch (err: any) {
      console.error('Upload draft capital failed:', err);
      alert(`Could not upload draft capital: ${err?.message || 'unknown error'}`);
    } finally {
      setIsUploadingCapital(false);
    }
  };

  return (
    <div className="bg-[#f4f1ea] text-black min-h-screen p-3 sm:p-6 lg:p-8 font-serif text-sm">
      <div className="w-full mx-auto space-y-5">

        {/* ========================================================================= */}
        {/* CLEAN TOP HEADER: Title on Left, Action Buttons & Live Drafts Off to Right */}
        {/* ========================================================================= */}
        <header className="bg-[#fdfaf5] border-2 border-black border-b-4 px-4 sm:px-6 py-3.5 shadow-[4px_4px_0px_rgba(0,0,0,1)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Left: Clean Title & Navigation Tab Buttons Below */}
          <div className="text-left space-y-2 flex-1 min-w-0">
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight leading-none">
              The War Room - Drafts
            </h1>

            {/* Navigation Buttons Below Title */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => { setActiveTab('floor'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'floor' && !showCapital
                    ? 'bg-black text-white shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-white text-black hover:bg-neutral-100'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                Draft Floor
              </button>

              <button
                onClick={() => { setActiveTab('prospects'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'prospects'
                    ? 'bg-black text-white shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-white text-black hover:bg-neutral-100'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                Draft Prospects
              </button>

              <button
                onClick={() => { setActiveTab('capital'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'capital'
                    ? 'bg-black text-white shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-white text-black hover:bg-neutral-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Draft Capital
              </button>

              <button
                onClick={() => { setActiveTab('past'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'past'
                    ? 'bg-black text-white shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-white text-black hover:bg-neutral-100'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                Past Drafts
              </button>

              <button
                onClick={() => { setActiveTab('futures'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'futures'
                    ? 'bg-black text-white shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                League Rosters
              </button>

              <button
                onClick={() => { setActiveTab('waivers'); setShowCapital(false); }}
                className={`px-3.5 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'waivers'
                    ? 'bg-black text-amber-300 shadow-[2px_2px_0px_rgba(0,0,0,1)]'
                    : 'bg-amber-50 text-amber-950 hover:bg-amber-100'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                Waivers ({availableRookies.length})
              </button>
            </div>
          </div>

          {/* Right: Active Drafts Only (Future drafts hidden until preceding season completes; completed drafts removed) */}
          {activeDrafts.length > 0 && (
            <div className="flex flex-col lg:items-end gap-1.5 font-mono shrink-0 border-t lg:border-t-0 lg:border-l border-black/20 pt-3 lg:pt-0 lg:pl-5">
              <span className="text-[10px] font-black uppercase text-slate-600 tracking-wider">
                Active Drafts:
              </span>
              <div className="flex flex-col gap-1.5 w-full sm:w-auto min-w-[165px]">
                {activeDrafts.map(s => {
                  const isCurrent = s.leagueId === floorLeagueId;
                  return (
                    <button
                      key={s.leagueId}
                      onClick={() => switchToDraft(s)}
                      className={`px-2.5 py-1 text-[11px] font-black uppercase border border-black cursor-pointer transition-all flex items-center justify-between gap-2 w-full ${
                        isCurrent ? 'bg-amber-300 text-black font-black shadow-[2px_2px_0px_rgba(0,0,0,1)]' : 'bg-white text-black hover:bg-yellow-100'
                      }`}
                    >
                      <span>{s.seasonBadge}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0 border border-black ${
                          s.draftStarted ? 'bg-emerald-600 text-white' : 'bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        {s.draftStarted ? 'LIVE' : 'STANDBY'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </header>

        {/* ========================================================================= */}
        {/* DRAFT LOCKED / NOT STARTED BANNER (EACH DRAFT STARTS INDEPENDENTLY) */}
        {/* ========================================================================= */}
        {/* Success Alert Toast */}
        {submitSuccessMessage && (
          <div className="bg-emerald-100 border-2 border-emerald-800 text-emerald-950 p-4 shadow-[4px_4px_0px_rgba(0,0,0,1)] flex items-center justify-between gap-3 animate-bounce">
            <div className="flex items-center gap-2 font-bold text-xs sm:text-sm uppercase font-sans">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{submitSuccessMessage}</span>
            </div>
            <button
              onClick={() => setSubmitSuccessMessage(null)}
              className="text-xs font-bold uppercase bg-emerald-800 text-white px-2 py-1 hover:bg-emerald-900 border border-black cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 1: LIVE DRAFT FLOOR (Strictly 1 Draft Viewport) */}
        {/* ========================================================================= */}
        {activeTab === 'floor' && (
          <div className="space-y-4">
            {/* ========================================================================= */}
            {/* NHL DRAFT BROADCAST TICKER BAR (LARGE, EASY-TO-READ PICK CARDS) */}
            {/* ========================================================================= */}
            {projectedFloorRows.length > 0 && (() => {
              const activeTickerRows = projectedFloorRows.filter(r => !isSlotPassed(r.transaction));
              const curIdx = Math.max(
                0,
                activeTickerRows.findIndex(r => Number(r.pk) === Number(nextEmptyPickSlot.pk))
              );
              const startIdx = Math.max(0, curIdx - 3);
              const tickerSlots = activeTickerRows.slice(startIdx, startIdx + 12);
              return (
                <div className="bg-[#111318] text-white border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] overflow-hidden">
                  {/* Top Bar of Ticker */}
                  <div className="flex items-center justify-between gap-3 px-4 py-2 bg-black border-b border-neutral-800 font-mono">
                    <div className="flex items-center gap-2.5">
                      <span className="bg-amber-400 text-black text-xs font-black uppercase px-2.5 py-0.5 border border-black">
                        NHL &apos;95 DRAFT TICKER
                      </span>
                      <span className="text-xs sm:text-sm font-black uppercase text-amber-300">
                        {activeFloorSeasonMeta?.seasonBadge}
                      </span>
                      <span className="text-xs text-neutral-400 hidden sm:inline">
                        &bull; {selectedPicksForFloor.length} of {projectedFloorRows.length} Picks Made
                      </span>
                    </div>

                    {selectedPicksForFloor.length > 0 && (
                      <button
                        type="button"
                        disabled={isPushingDiscordPick}
                        onClick={() => handlePushPickToDiscord(selectedPicksForFloor[selectedPicksForFloor.length - 1])}
                        className="bg-indigo-900 hover:bg-indigo-800 disabled:opacity-50 text-amber-300 font-mono text-xs font-black uppercase px-3 py-1 border border-indigo-400 cursor-pointer shrink-0 flex items-center gap-1.5"
                        title={`Push Pick #${selectedPicksForFloor[selectedPicksForFloor.length - 1].pk} to ${activeDiscordChannelLabel}`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {isPushingDiscordPick
                            ? 'Pushing...'
                            : `Push Pick #${selectedPicksForFloor[selectedPicksForFloor.length - 1].pk} to Discord`}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Large Broadcast Pick Cards Row */}
                  <div className="flex items-stretch gap-3 overflow-x-auto px-4 py-3">
                    {tickerSlots.map((slot) => {
                      const isPassed = isSlotPassed(slot.transaction);
                      const isFilled = Boolean(slot.player && slot.player !== 'N/A' && slot.player.trim() !== '');
                      const isOnClock = !isFilled && !isPassed && Number(slot.pk) === Number(nextEmptyPickSlot.pk);
                      const ovrHm = isFilled && slot.ovr ? getDraftOvrBadgeStyle(slot.ovr) : null;
                      return (
                        <button
                          type="button"
                          key={`ticker-${slot.leagueId}-${slot.pk}`}
                          onClick={() => {
                            if (isFilled) {
                              setPodium(slot);
                            } else if (isUltraMagnusAdmin && !isPassed) {
                              setOverridePickSlot(slot);
                            }
                          }}
                          className={`shrink-0 min-w-[270px] sm:min-w-[300px] px-4 py-3 border-2 text-left transition-all cursor-pointer flex items-center gap-3.5 ${
                            isOnClock
                              ? 'bg-amber-400 text-black border-white ring-2 ring-amber-300 shadow-[3px_3px_0px_rgba(0,0,0,1)]'
                              : isPassed
                                ? 'bg-[#1c1b18] text-neutral-300 border-amber-700/70 opacity-85'
                                : isFilled
                                  ? 'bg-[#1a202c] hover:bg-[#242c3d] text-white border-emerald-500'
                                  : 'bg-[#171920] hover:bg-[#20242e] text-neutral-200 border-neutral-700'
                          }`}
                        >
                          {/* Pick Number & Round Badge */}
                          <div
                            className={`flex flex-col items-center justify-center px-2.5 py-1.5 border shrink-0 font-mono ${
                              isOnClock
                                ? 'bg-black text-amber-300 border-black'
                                : isPassed
                                  ? 'bg-neutral-700 text-amber-300 border-neutral-600'
                                  : isFilled
                                    ? 'bg-emerald-700 text-white border-black'
                                    : 'bg-neutral-800 text-neutral-300 border-neutral-600'
                            }`}
                          >
                            <span className="text-sm sm:text-base font-black leading-none">
                              #{slot.pk}
                            </span>
                            <span className="text-[10px] font-bold uppercase leading-tight mt-0.5 opacity-90">
                              RD {slot.rd}
                            </span>
                          </div>

                          {/* Team Logo */}
                          {slot.logo && (
                            <div className="w-10 h-10 bg-white border border-black p-1 flex items-center justify-center shrink-0">
                              <img src={slot.logo} alt="" className="w-full h-full object-contain" />
                            </div>
                          )}

                          {/* Player / Franchise Info */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div
                                className={`text-sm sm:text-base font-black uppercase tracking-tight truncate ${
                                  isOnClock ? 'text-black' : 'text-white'
                                }`}
                              >
                                {isFilled ? slot.player : isPassed ? `${slot.team} — PASSED` : slot.team}
                              </div>
                              {isFilled && (
                                <div className="flex items-center gap-1 shrink-0 font-mono">
                                  {slot.pos && (
                                    <span className="text-[11px] font-black px-1.5 py-0.5 bg-neutral-800 text-white border border-neutral-600">
                                      {slot.pos}
                                    </span>
                                  )}
                                  {ovrHm && (
                                    <span
                                      style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                      className="text-xs font-black px-1.5 py-0.5 border"
                                    >
                                      {slot.ovr}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div
                              className={`text-xs font-mono truncate mt-1 ${
                                isOnClock
                                  ? 'text-black font-black uppercase'
                                  : isFilled
                                    ? 'text-emerald-300 font-bold uppercase'
                                    : 'text-neutral-400 font-bold uppercase'
                              }`}
                            >
                              {isOnClock
                                ? `★ ON THE CLOCK (${slot.coachName || 'TBA'})`
                                : isFilled
                                  ? `${slot.team}${slot.coachName ? ` • ${slot.coachName}` : ''}`
                                  : `Coach: ${slot.coachName || 'TBA'}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* MAIN 2-COLUMN DRAFT STAGE: Left (7 cols: Podium + Selection + Team Roster), Right (5 cols: Top Available + Chat) */}
            <div className="grid grid-cols-12 gap-4 items-start">
              
              {/* LEFT COLUMN (7 COLS): NHL DRAFT PODIUM + TEAM ROSTER */}
              <div className="col-span-12 lg:col-span-7">
                <div className="bg-[#fdfaf5] border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] relative overflow-hidden">
                  {!isLoggedIn && (
                    <CoachLockOverlay
                      title="COACH SIGN-IN REQUIRED"
                      description="Official draft selections and roster additions require coach verification. Spectators may freely view the draft board, capital picks, and trading cards below."
                      buttonText="Sign In to Submit Picks"
                      loginContext="Draft Submissions"
                    />
                  )}

                  {/* NHL DRAFT STAGE PODIUM BANNER ("ON THE CLOCK") */}
                  <div className="bg-[#111318] text-white px-4 py-3 border-b-2 border-black flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {nextEmptyPickSlot.logo ? (
                        <img
                          src={nextEmptyPickSlot.logo}
                          alt={nextEmptyPickSlot.team}
                          className="w-11 h-11 object-contain bg-white border-2 border-amber-400 p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 bg-amber-400 text-black font-mono font-black text-sm flex items-center justify-center border-2 border-white shrink-0">
                          #{nextEmptyPickSlot.pk}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap font-mono text-[10px]">
                          <span className={`px-2 py-0.5 font-black uppercase border ${
                            draftLockStatus.isLocked
                              ? 'bg-red-700 text-white border-red-400'
                              : 'bg-amber-400 text-black border-black'
                          }`}>
                            {draftLockStatus.isLocked
                              ? `STANDBY • ${activeFloorSeasonMeta?.seasonBadge}`
                              : `ON THE CLOCK • RD ${nextEmptyPickSlot.rd}, PICK #${nextEmptyPickSlot.pk}`}
                          </span>
                          {draftLockStatus.isLocked && (
                            <span className="text-amber-300 font-black uppercase">
                              Rd {nextEmptyPickSlot.rd} &bull; Pick #{nextEmptyPickSlot.pk}
                            </span>
                          )}
                          {nextEmptyPickSlot.coachName && (
                            <span className="text-neutral-300 font-bold uppercase">
                              Coach: {nextEmptyPickSlot.coachName}
                            </span>
                          )}
                          {overridePickSlot && (
                            <button
                              type="button"
                              onClick={() => setOverridePickSlot(null)}
                              className="text-amber-300 underline font-black uppercase cursor-pointer"
                            >
                              Reset Slot
                            </button>
                          )}
                        </div>
                        <h2 className="text-lg sm:text-2xl font-black uppercase tracking-tight text-white truncate mt-0.5">
                          {nextEmptyPickSlot.team}
                        </h2>
                        {activeTeamNeeds.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-1 font-mono">
                            <span className="text-[9px] font-black uppercase text-amber-400 tracking-wider">
                              TEAM NEEDS:
                            </span>
                            {activeTeamNeeds.map(nd => (
                              <button
                                key={`podium-${nd.id}`}
                                type="button"
                                onClick={() => setProspectPos(nd.pos)}
                                title={`${nd.reason} (Click to filter Top Available ${nd.pos})`}
                                className={`text-[9.5px] font-black uppercase px-1.5 py-0.5 border cursor-pointer transition-colors ${
                                  nd.priority === 'CRITICAL'
                                    ? 'bg-red-900/90 hover:bg-red-800 text-amber-200 border-red-400'
                                    : nd.priority === 'HIGH'
                                      ? 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 border-amber-400/70'
                                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-600'
                                }`}
                              >
                                [{nd.pos}] {nd.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Side of Podium: Live Clock + Commissioner Start/Pause */}
                    <div className="flex items-center gap-2 flex-wrap font-mono shrink-0">
                      {!draftLockStatus.isLocked && (
                        <div className="flex items-center gap-1.5 bg-black px-2.5 py-1 border border-neutral-600">
                          <Timer className="w-3.5 h-3.5 text-amber-400" />
                          <span className={`text-sm font-black tracking-wider ${
                            isPickClockExpired
                              ? 'text-red-500 animate-pulse'
                              : pickClockRemainingMs <= 60000
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}>
                            {isPickClockExpired ? '00:00' : `${pickClockMinutesStr}:${pickClockSecondsStr}`}
                          </span>
                          <button
                            type="button"
                            onClick={togglePickClockPause}
                            className="text-[9px] font-black uppercase bg-neutral-800 hover:bg-neutral-700 text-white px-1.5 py-0.5 border border-neutral-600 cursor-pointer"
                          >
                            {isPickClockPaused ? 'Resume' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            onClick={resetPickClock}
                            className="text-[9px] font-black uppercase bg-neutral-800 hover:bg-neutral-700 text-amber-300 px-1.5 py-0.5 border border-neutral-600 cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      )}

                      {isUltraMagnusAdmin && !draftLockStatus.isLocked && (
                        <select
                          value={`${nextEmptyPickSlot.rd}-${nextEmptyPickSlot.pk}`}
                          onChange={(e) => {
                            const [rStr, pStr] = e.target.value.split('-');
                            const chosen = projectedFloorRows.find(
                              s => s.rd === Number(rStr) && s.pk === Number(pStr)
                            );
                            setOverridePickSlot(chosen || null);
                          }}
                          className="bg-neutral-900 text-amber-300 border border-neutral-600 px-2 py-1 text-[10px] font-black uppercase cursor-pointer"
                          title="Commissioner Proxy Pick Slot"
                        >
                          {projectedFloorRows
                            .filter(s => !s.player || s.player === 'N/A' || s.player.trim() === '')
                            .map(s => (
                              <option key={`${s.rd}-${s.pk}`} value={`${s.rd}-${s.pk}`}>
                                Proxy: Rd {s.rd} #{s.pk} ({s.team})
                              </option>
                            ))}
                        </select>
                      )}

                      {isUltraMagnusAdmin && (
                        draftLockStatus.isLocked ? (
                          <button
                            type="button"
                            disabled={isTogglingDraftStatus}
                            onClick={() => handleToggleDraftStart(floorLeagueId, true)}
                            className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black uppercase text-xs px-3 py-1.5 border-2 border-white cursor-pointer flex items-center gap-1.5"
                          >
                            <Unlock className="w-3.5 h-3.5 text-black shrink-0" />
                            <span>
                              {isTogglingDraftStatus
                                ? 'Starting...'
                                : `▶ Start ${activeFloorSeasonMeta?.seasonBadge} Draft`}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isTogglingDraftStatus}
                            onClick={() => handleToggleDraftStart(floorLeagueId, false)}
                            className="bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-black uppercase text-xs px-3 py-1.5 border border-white cursor-pointer flex items-center gap-1.5"
                          >
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>{isTogglingDraftStatus ? 'Updating...' : '⏸ Pause Draft'}</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* MAKE SELECTION BAR */}
                  <div className="p-3.5 bg-[#fff9e6] border-b-2 border-black">
                    <form onSubmit={handleSubmitPick} className="space-y-2">
                      {coachSelectedPlayer && (() => {
                        const selParsed = extractDraftPlayerRatings(
                          coachSelectedPlayer.ratings,
                          coachSelectedPlayer.player_info,
                          coachSelectedPlayer.pos,
                          coachSelectedPlayer.ovr
                        );
                        return (
                          <div className="bg-white border-2 border-black p-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="bg-black text-amber-300 font-black px-2 py-0.5 uppercase">
                                ✓ {coachSelectedPlayer.player_name}
                              </span>
                              <span className="bg-neutral-100 border border-black px-1.5 py-0.5 font-black">
                                {coachSelectedPlayer.pos}
                              </span>
                              <span className="bg-amber-300 border border-black px-1.5 py-0.5 font-black">
                                OVR {selParsed.ovr}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 flex-wrap">
                              {selParsed.attrs.map(a => {
                                const hm = getDraftHeatmapBadgeStyle(a.level);
                                return (
                                  <span
                                    key={`sel-attr-${a.short}`}
                                    style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                    className="px-1.5 py-0.5 border font-black uppercase"
                                  >
                                    {a.short} {a.level}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
                        <div className="relative sm:col-span-8">
                          <Search className="absolute left-3 top-2.5 w-4 h-4 text-neutral-400" />
                          <input
                            type="text"
                            value={coachSearch}
                            onChange={(e) => {
                              setCoachSearch(e.target.value);
                              if (coachSelectedPlayer && e.target.value !== coachSelectedPlayer.player_name) {
                                setCoachSelectedPlayer(null);
                              }
                            }}
                            disabled={draftLockStatus.isLocked}
                            placeholder={
                              draftLockStatus.isLocked
                                ? 'DRAFT IS ON STANDBY UNTIL COMMISSIONER STARTS DRAFT'
                                : `SEARCH ${rookieClassYear} PROSPECTS & FREE AGENTS (${availableRookies.length} AVAILABLE)...`
                            }
                            className="w-full h-full bg-white border-2 border-black pl-9 pr-3 py-2 text-xs font-bold uppercase focus:outline-none focus:bg-yellow-50 font-sans disabled:bg-neutral-100 disabled:text-neutral-400"
                          />
                        </div>

                        <div className="sm:col-span-4 flex gap-1.5">
                          <button
                            type="submit"
                            disabled={isSubmitting || draftLockStatus.isLocked || !coachSelectedPlayer || !nextEmptyPickSlot.teamId || !coachMayPickNow}
                            className="flex-1 bg-black text-amber-300 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed border-2 border-black py-2 px-3 text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {draftLockStatus.isLocked ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Draft On Standby</span>
                              </>
                            ) : isSubmitting ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                <span>Submitting...</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {!coachMayPickNow && isLoggedIn
                                    ? `Waiting on ${nextEmptyPickSlot.team}`
                                    : `Submit Pick #${nextEmptyPickSlot.pk}`}
                                </span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handlePassPick}
                            disabled={isSubmitting || draftLockStatus.isLocked || !nextEmptyPickSlot.teamId || !coachMayPickNow}
                            className="bg-neutral-200 hover:bg-red-100 text-black disabled:opacity-40 disabled:cursor-not-allowed border-2 border-black py-2 px-2.5 text-xs font-black uppercase tracking-wider transition-all cursor-pointer shrink-0"
                            title={`Pass on Pick #${nextEmptyPickSlot.pk} (select no player)`}
                          >
                            Pass
                          </button>
                        </div>
                      </div>

                      {/* Autocomplete Quick Results */}
                      {coachSearch.trim() && !coachSelectedPlayer && !draftLockStatus.isLocked && (
                        <div className="mt-1 bg-white border-2 border-black shadow-md max-h-48 overflow-y-auto divide-y divide-black/10">
                          {filteredDbPlayers.length === 0 ? (
                            <div className="p-2.5 text-xs italic text-slate-500">
                              No rookies or free agents match your search.
                            </div>
                          ) : (
                            filteredDbPlayers.map((player) => {
                              const pickedBy = draftedPlayerMap.get(String(player.player_id));
                              return (
                                <button
                                  type="button"
                                  key={player.player_id}
                                  onClick={() => {
                                    if (pickedBy) {
                                      setPodium(pickedBy);
                                      return;
                                    }
                                    setCoachSelectedPlayer(player);
                                    setCoachSearch(player.player_name);
                                  }}
                                  className={`w-full text-left p-2 flex items-center justify-between text-xs font-sans transition-colors cursor-pointer ${
                                    pickedBy ? 'bg-emerald-50 hover:bg-emerald-100' : 'hover:bg-yellow-100'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold uppercase text-black">{player.player_name}</span>
                                    <span className="text-[10px] font-mono bg-neutral-100 px-1 py-0.5 border border-black/20">{player.pos}</span>
                                    <span
                                      className={`text-[9px] font-mono font-black uppercase px-1.5 py-0.5 border border-black ${
                                        player.isFreeAgent
                                          ? 'bg-emerald-200 text-emerald-950'
                                          : 'bg-amber-300 text-black'
                                      }`}
                                    >
                                      {player.isFreeAgent ? 'FA' : 'ROOKIE'}
                                    </span>
                                    {pickedBy && (
                                      <span className="text-[10px] font-mono font-black uppercase bg-emerald-700 text-white px-1.5 py-0.5 border border-black">
                                        ✓ Picked (#{pickedBy.pk} {pickedBy.team})
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono font-black text-xs bg-black text-white px-1.5 py-0.5 shrink-0">
                                    OVR {player.ovr}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </form>
                  </div>

                  {/* TEAM ROSTER SECTION */}
                  {activeRosterTeam && (
                    <div className="p-3.5 space-y-3">
                      {/* Clean 1-Line Roster Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-black/20 font-mono">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black uppercase text-black">Team Roster:</span>
                          <select
                            value={Number(activeRosterTeam.team_id)}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (nextEmptyPickSlot.teamId && val === Number(nextEmptyPickSlot.teamId)) {
                                setRosterTeamOverrideId(null);
                              } else {
                                setRosterTeamOverrideId(val);
                              }
                            }}
                            className="bg-yellow-100 text-black border-2 border-black px-2.5 py-1 text-xs font-black uppercase cursor-pointer"
                          >
                            {draftTeamsList.map(t => {
                              const isOnClock = Number(t.team_id) === Number(nextEmptyPickSlot.teamId);
                              return (
                                <option key={`roster-team-opt-${t.team_id}`} value={t.team_id}>
                                  {t.team_name} {t.coach_name ? `(${t.coach_name})` : ''} {isOnClock ? '★ ON CLOCK' : ''}
                                </option>
                              );
                            })}
                          </select>
                          <span className="bg-black text-amber-300 px-2 py-1 text-[10px] font-black uppercase border border-black">
                            Avg OVR: {activeTeamRosterData.avgOvr || '-'}
                          </span>
                          {rosterTeamOverrideId !== null &&
                            nextEmptyPickSlot.teamId &&
                            Number(rosterTeamOverrideId) !== Number(nextEmptyPickSlot.teamId) && (
                              <button
                                type="button"
                                onClick={() => setRosterTeamOverrideId(null)}
                                className="bg-red-800 hover:bg-red-900 text-white text-[10px] font-black uppercase px-2 py-1 border border-black cursor-pointer"
                              >
                                🎯 Return to On-Clock ({nextEmptyPickSlot.team})
                              </button>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {([
                            { key: 'ALL', label: `All (${activeTeamRosterData.totalCount})` },
                            { key: 'SKATERS', label: `Skaters (${activeTeamRosterData.skaters.length})` },
                            { key: 'GOALIES', label: `Goalies (${activeTeamRosterData.goalies.length})` }
                          ] as const).map(tab => (
                            <button
                              key={`roster-pos-tab-${tab.key}`}
                              type="button"
                              onClick={() => setRosterPosFilter(tab.key)}
                              className={`px-2 py-1 text-[10px] font-black uppercase border border-black cursor-pointer ${
                                rosterPosFilter === tab.key
                                  ? 'bg-black text-amber-300'
                                  : 'bg-white text-black hover:bg-neutral-100'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}

                          <button
                            type="button"
                            onClick={() => {
                              if (showRosterCareerSeasons) {
                                setShowRosterCareerSeasons(false);
                                setExpandedRosterPlayerKeys(new Set());
                              } else {
                                setShowRosterCareerSeasons(true);
                                const allKeys = [
                                  ...activeTeamRosterData.skaters.map(s => s.key),
                                  ...activeTeamRosterData.goalies.map(g => g.key)
                                ];
                                setExpandedRosterPlayerKeys(new Set(allKeys));
                              }
                            }}
                            className={`px-2 py-1 text-[10px] font-black uppercase border border-black cursor-pointer flex items-center gap-1 ${
                              showRosterCareerSeasons
                                ? 'bg-emerald-700 text-white'
                                : 'bg-white text-black hover:bg-neutral-100'
                            }`}
                          >
                            {showRosterCareerSeasons ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                            <span>{showRosterCareerSeasons ? 'Collapse Careers' : 'Expand Careers'}</span>
                          </button>
                        </div>
                      </div>

                      {/* LEAGUE ROSTER STATUS (G / F / D OPENINGS & COMPLIANCE) */}
                      <div className="bg-[#faf8f5] border-2 border-black px-3 py-2 font-mono flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-black text-white text-[10px] font-black uppercase px-2 py-0.5 shrink-0">
                            LEAGUE ROSTER STATUS
                          </span>
                          {(['G', 'F', 'D'] as const).map((posKey) => {
                            const st = activeTeamRosterData.posStatus[posKey];
                            const diff = st.max - st.count;
                            const isOpen = diff > 0;
                            const isOver = diff < 0;
                            return (
                              <button
                                key={`status-${posKey}`}
                                type="button"
                                onClick={() => setProspectPos(posKey)}
                                title={`Click to filter Top Available by ${posKey}`}
                                className={`px-2 py-0.5 text-[10.5px] font-black uppercase border border-black cursor-pointer transition-colors flex items-center gap-1 ${
                                  isOver
                                    ? 'bg-red-600 text-white hover:bg-red-700'
                                    : isOpen
                                      ? 'bg-amber-300 text-black hover:bg-amber-400'
                                      : 'bg-emerald-100 text-emerald-950 hover:bg-emerald-200'
                                }`}
                              >
                                <span>{posKey}: {st.count}/{st.max}</span>
                                <span className="text-[9.5px] opacity-90">
                                  {isOver ? `(OVER ${Math.abs(diff)})` : isOpen ? `(NEED ${diff})` : '(FULL)'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('futures')}
                          className="text-[10px] font-black uppercase underline text-blue-800 hover:text-black cursor-pointer"
                        >
                          Manage in League Rosters →
                        </button>
                      </div>

                      {/* TEAM NEEDS & LONGEVITY SCOUTING BAR */}
                      {activeTeamNeeds.length > 0 && (
                        <div className="bg-[#111318] text-white border-2 border-black px-3 py-2 font-mono">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="bg-amber-400 text-black text-[10px] font-black uppercase px-2 py-0.5 border border-black shrink-0">
                              TEAM NEEDS
                            </span>
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              {activeTeamNeeds.map(nd => (
                                <button
                                  key={`roster-${nd.id}`}
                                  type="button"
                                  onClick={() => setProspectPos(nd.pos)}
                                  title={`Click to filter Top Available by ${nd.pos}`}
                                  className={`text-left px-2.5 py-1 border transition-colors cursor-pointer flex items-center gap-1.5 flex-wrap ${
                                    nd.priority === 'CRITICAL'
                                      ? 'bg-red-950/90 hover:bg-red-900 border-red-400 text-white'
                                      : nd.priority === 'HIGH'
                                        ? 'bg-neutral-900 hover:bg-neutral-800 border-amber-400 text-white'
                                        : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-600 text-neutral-200'
                                  }`}
                                >
                                  <span
                                    className={`text-[9px] font-black uppercase px-1 py-0 border border-black ${
                                      nd.pos === 'G'
                                        ? 'bg-purple-300 text-purple-950'
                                        : nd.pos === 'D'
                                          ? 'bg-sky-300 text-sky-950'
                                          : 'bg-amber-300 text-black'
                                    }`}
                                  >
                                    {nd.pos}
                                  </span>
                                  <span className="text-[10.5px] font-black uppercase text-amber-300">
                                    {nd.label}:
                                  </span>
                                  <span className="text-[10px] font-bold text-neutral-300">
                                    {nd.reason}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* SKATERS TABLE (FORWARDS & DEFENSEMEN) */}
                      {(rosterPosFilter === 'ALL' || rosterPosFilter === 'SKATERS') && (
                        <div className="space-y-1.5">
                          <div className="bg-white border-2 border-black overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                        <thead>
                          <tr className="bg-black text-white font-mono text-[10px] uppercase tracking-wider">
                            <th className="py-1.5 px-3">SKATER ({activeTeamRosterData.skaters.length})</th>
                            <th className="py-1.5 px-1.5 text-center">YR</th>
                            <th className="py-1.5 px-1.5 text-center">POS</th>
                            <th className="py-1.5 px-1.5 text-center">SH</th>
                            <th className="py-1.5 px-1.5 text-center">WGT</th>
                            <th className="py-1.5 px-2 text-center bg-amber-400 text-black font-black">OVR</th>
                            <th className="py-1.5 px-1.5 text-center" title="Agility (1-6)">AGI</th>
                            <th className="py-1.5 px-1.5 text-center" title="Speed (1-6)">SPD</th>
                            <th className="py-1.5 px-1.5 text-center" title="Offensive Awareness (1-6)">OFA</th>
                            <th className="py-1.5 px-1.5 text-center" title="Defensive Awareness (1-6)">DFA</th>
                            <th className="py-1.5 px-1.5 text-center" title="Shot Power (1-6)">SHP</th>
                            <th className="py-1.5 px-1.5 text-center" title="Shot Accuracy (1-6)">SHA</th>
                            <th className="py-1.5 px-1.5 text-center" title="Stick Handling (1-6)">STH</th>
                            <th className="py-1.5 px-1.5 text-center" title="Passing (1-6)">PAS</th>
                            <th className="py-1.5 px-1.5 text-center" title="Checking (1-6)">CHK</th>
                            <th className="py-1.5 px-1.5 text-center" title="Aggression (1-6)">AGR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 font-mono">
                          {activeTeamRosterData.skaters.length === 0 ? (
                            <tr>
                              <td colSpan={16} className="py-5 text-center italic text-slate-500 font-sans">
                                No skaters found for {activeRosterTeam.team_name}.
                              </td>
                            </tr>
                          ) : (
                            activeTeamRosterData.skaters.map(player => {
                              const seasonsList =
                                player.careerSeasons && player.careerSeasons.length > 0
                                  ? player.careerSeasons
                                  : [
                                      {
                                        year: Number(rookieClassYear) || 2014,
                                        nhlTeam: '',
                                        pos: player.rolePos,
                                        ovr: player.ovr,
                                        weightLbs: player.weightLbs,
                                        hand: player.hand,
                                        attrs: player.attrs
                                      }
                                    ];
                              const currentSeasonEntry = seasonsList[0];
                              const futureSeasons = seasonsList.slice(1);
                              const finalYear = seasonsList[seasonsList.length - 1]?.year || Number(rookieClassYear);
                              const extraYearsCount = futureSeasons.length;
                              const isExpanded = expandedRosterPlayerKeys.has(player.key);

                              return (
                                <React.Fragment key={player.key}>
                                  <tr
                                    onClick={() => {
                                      if (extraYearsCount > 0) toggleRosterPlayerExpand(player.key);
                                    }}
                                    className={`${
                                      player.isDraftedNow
                                        ? 'bg-emerald-50/70 hover:bg-emerald-100/80'
                                        : 'bg-white hover:bg-yellow-50/70'
                                    } border-t border-black/15 ${extraYearsCount > 0 ? 'cursor-pointer' : ''}`}
                                  >
                                    <td className="py-1.5 px-2.5 font-sans">
                                      <div className="flex items-center gap-1.5">
                                        {extraYearsCount > 0 ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleRosterPlayerExpand(player.key);
                                            }}
                                            className="w-4 h-4 flex items-center justify-center bg-neutral-100 hover:bg-amber-200 border border-black/40 text-black cursor-pointer shrink-0"
                                            title={isExpanded ? 'Collapse remaining career seasons' : `Show +${extraYearsCount} remaining career season(s) thru ${finalYear}`}
                                          >
                                            {isExpanded ? (
                                              <ChevronDown className="w-3 h-3" />
                                            ) : (
                                              <ChevronRight className="w-3 h-3" />
                                            )}
                                          </button>
                                        ) : (
                                          <span className="w-4 h-4 inline-block shrink-0" />
                                        )}
                                        <Link
                                          href={`/players?q=${encodeURIComponent(player.name)}${player.playerId ? `&id=${encodeURIComponent(String(player.playerId))}` : ''}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="font-black uppercase text-black hover:underline text-xs truncate"
                                          title="View in Player Database"
                                        >
                                          {player.name}
                                        </Link>
                                        {player.isDraftedNow && (
                                          <span
                                            className="text-[8.5px] font-mono font-black uppercase bg-emerald-700 text-white px-1 py-0 border border-black shrink-0"
                                            title={player.draftBadgeText || 'Drafted this year'}
                                          >
                                            NEW
                                          </span>
                                        )}
                                        {extraYearsCount === 0 ? (
                                          <span
                                            className="text-[8.5px] font-mono font-bold uppercase text-red-700 bg-red-50 px-1 py-0 border border-red-300 shrink-0"
                                            title={`Final season (${currentSeasonEntry.year})`}
                                          >
                                            Final yr
                                          </span>
                                        ) : (
                                          <span
                                            className="text-[8.5px] font-mono font-bold uppercase text-slate-600 bg-neutral-100 hover:bg-amber-100 px-1 py-0 border border-neutral-300 shrink-0"
                                            title={`Plays thru ${finalYear}`}
                                          >
                                            +{extraYearsCount} yr{extraYearsCount === 1 ? '' : 's'}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          disabled={droppingPlayerKey === player.key}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDropPlayerFromDraftCentral(player.name, player.rolePos, player.key);
                                          }}
                                          className="ml-auto px-1 py-0 text-[8.5px] font-mono font-black uppercase bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-300 cursor-pointer shrink-0 flex items-center gap-0.5 disabled:opacity-50"
                                          title={`Drop ${player.name} to Free Agency`}
                                        >
                                          <X className="w-2.5 h-2.5" />
                                          Drop
                                        </button>
                                      </div>
                                    </td>
                                    <td
                                      className="py-1.5 px-1.5 text-center text-[10px] font-bold text-slate-600"
                                      title={currentSeasonEntry.nhlTeam || undefined}
                                    >
                                      {currentSeasonEntry.year}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center">
                                      <span
                                        className={`px-1.5 py-0 text-[10px] font-black border border-black/40 ${
                                          player.rolePos === 'D'
                                            ? 'bg-sky-100 text-sky-950'
                                            : 'bg-amber-100 text-amber-950'
                                        }`}
                                      >
                                        {player.rolePos}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center text-[11px] font-bold text-slate-700">
                                      {currentSeasonEntry.hand || player.hand}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center text-[11px] text-slate-700">
                                      {currentSeasonEntry.weightLbs || player.weightLbs}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center">
                                      {(() => {
                                        const ovrHm = getDraftOvrBadgeStyle(currentSeasonEntry.ovr || player.ovr);
                                        return (
                                          <span
                                            style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                            className="font-black px-2 py-0.5 text-xs border inline-block"
                                          >
                                            {currentSeasonEntry.ovr || player.ovr || '-'}
                                          </span>
                                        );
                                      })()}
                                    </td>
                                    {(currentSeasonEntry.attrs || player.attrs).map(attr => {
                                      const hm = getDraftHeatmapBadgeStyle(attr.level);
                                      return (
                                        <td key={`${player.key}-cur-${attr.short}`} className="py-1.5 px-1 text-center">
                                          <span
                                            style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                            className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                            title={
                                              attr.raw !== undefined
                                                ? `${attr.label}: ${attr.level}/6 (Raw ${attr.raw})`
                                                : `${attr.label}: ${attr.level}/6`
                                            }
                                          >
                                            {attr.level || '-'}
                                          </span>
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* Remaining Career Seasons (2015, 2016, etc.) */}
                                  {isExpanded &&
                                    futureSeasons.map((sRow, sIdx) => {
                                      const ovrDiff = (sRow.ovr || 0) - (currentSeasonEntry.ovr || player.ovr || 0);
                                      const isLastSeason = sIdx === futureSeasons.length - 1;
                                      return (
                                        <tr
                                          key={`${player.key}-yr-${sRow.year}`}
                                          className="bg-[#f8f5ec] hover:bg-yellow-50/70 text-[11px]"
                                        >
                                          <td className="py-1 pl-8 pr-2 font-mono text-[10px] text-slate-600">
                                            <div className="flex items-center gap-1.5">
                                              <span className="font-bold text-slate-700">
                                                ↳ {sRow.year} (+{sIdx + 1} yr)
                                              </span>
                                              {isLastSeason && (
                                                <span className="bg-amber-200 text-black px-1 py-0 border border-black/40 text-[8px] font-black uppercase">
                                                  Final
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.year}
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] font-bold text-slate-500">
                                            {player.rolePos}
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.hand}
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.weightLbs}
                                          </td>
                                          <td className="py-1 px-1.5 text-center">
                                            <div className="inline-flex items-center gap-1">
                                              {(() => {
                                                const ovrHm = getDraftOvrBadgeStyle(sRow.ovr);
                                                return (
                                                  <span
                                                    style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                                    className="font-black px-1.5 py-0 text-[10px] border"
                                                  >
                                                    {sRow.ovr || '-'}
                                                  </span>
                                                );
                                              })()}
                                              {ovrDiff !== 0 && (
                                                <span
                                                  className={`text-[8.5px] font-black ${
                                                    ovrDiff > 0 ? 'text-emerald-700' : 'text-red-700'
                                                  }`}
                                                >
                                                  {ovrDiff > 0 ? `+${ovrDiff}` : ovrDiff}
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          {sRow.attrs.map(attr => {
                                            const hm = getDraftHeatmapBadgeStyle(attr.level);
                                            return (
                                              <td
                                                key={`${player.key}-${sRow.year}-${attr.short}`}
                                                className="py-1 px-1 text-center"
                                              >
                                                <span
                                                  style={{
                                                    backgroundColor: hm.bg,
                                                    color: hm.text,
                                                    borderColor: hm.border
                                                  }}
                                                  className="inline-block w-6 py-0 text-center font-black text-[10px] border opacity-90"
                                                  title={`${sRow.year} ${attr.label}: ${attr.level}/6`}
                                                >
                                                  {attr.level || '-'}
                                                </span>
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      );
                                    })}
                                </React.Fragment>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* GOALIES TABLE */}
                {(rosterPosFilter === 'ALL' || rosterPosFilter === 'GOALIES') && (
                  <div className="space-y-1.5">
                    <div className="bg-white border-2 border-black overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                        <thead>
                          <tr className="bg-black text-white font-mono text-[10px] uppercase tracking-wider">
                            <th className="py-1.5 px-3">GOALIE ({activeTeamRosterData.goalies.length})</th>
                            <th className="py-1.5 px-1.5 text-center">YR</th>
                            <th className="py-1.5 px-1.5 text-center">POS</th>
                            <th className="py-1.5 px-1.5 text-center">GLV</th>
                            <th className="py-1.5 px-1.5 text-center">WGT</th>
                            <th className="py-1.5 px-2 text-center bg-amber-400 text-black font-black">OVR</th>
                            <th className="py-1.5 px-1.5 text-center" title="Agility (1-6)">AGI</th>
                            <th className="py-1.5 px-1.5 text-center" title="Speed (1-6)">SPD</th>
                            <th className="py-1.5 px-1.5 text-center" title="Offensive Awareness (1-6)">OFA</th>
                            <th className="py-1.5 px-1.5 text-center" title="Defensive Awareness (1-6)">DFA</th>
                            <th className="py-1.5 px-1.5 text-center" title="Puck Control (1-6)">PKC</th>
                            <th className="py-1.5 px-1.5 text-center" title="Stick Right (1-6)">STR</th>
                            <th className="py-1.5 px-1.5 text-center" title="Stick Left (1-6)">STL</th>
                            <th className="py-1.5 px-1.5 text-center" title="Glove Right (1-6)">GVR</th>
                            <th className="py-1.5 px-1.5 text-center" title="Glove Left (1-6)">GVL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 font-mono">
                          {activeTeamRosterData.goalies.length === 0 ? (
                            <tr>
                              <td colSpan={15} className="py-5 text-center italic text-slate-500 font-sans">
                                No goalies found for {activeRosterTeam.team_name}.
                              </td>
                            </tr>
                          ) : (
                            activeTeamRosterData.goalies.map(goalie => {
                              const seasonsList =
                                goalie.careerSeasons && goalie.careerSeasons.length > 0
                                  ? goalie.careerSeasons
                                  : [
                                      {
                                        year: Number(rookieClassYear) || 2014,
                                        nhlTeam: '',
                                        pos: 'G',
                                        ovr: goalie.ovr,
                                        weightLbs: goalie.weightLbs,
                                        hand: goalie.hand,
                                        attrs: goalie.attrs
                                      }
                                    ];
                              const currentSeasonEntry = seasonsList[0];
                              const futureSeasons = seasonsList.slice(1);
                              const finalYear = seasonsList[seasonsList.length - 1]?.year || Number(rookieClassYear);
                              const extraYearsCount = futureSeasons.length;
                              const isExpanded = expandedRosterPlayerKeys.has(goalie.key);

                              return (
                                <React.Fragment key={goalie.key}>
                                  <tr
                                    onClick={() => {
                                      if (extraYearsCount > 0) toggleRosterPlayerExpand(goalie.key);
                                    }}
                                    className={`${
                                      goalie.isDraftedNow
                                        ? 'bg-emerald-50/70 hover:bg-emerald-100/80'
                                        : 'bg-white hover:bg-yellow-50/70'
                                    } border-t border-black/15 ${extraYearsCount > 0 ? 'cursor-pointer' : ''}`}
                                  >
                                    <td className="py-1.5 px-2.5 font-sans">
                                      <div className="flex items-center gap-1.5">
                                        {extraYearsCount > 0 ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleRosterPlayerExpand(goalie.key);
                                            }}
                                            className="w-4 h-4 flex items-center justify-center bg-neutral-100 hover:bg-amber-200 border border-black/40 text-black cursor-pointer shrink-0"
                                            title={isExpanded ? 'Collapse remaining career seasons' : `Show +${extraYearsCount} remaining career season(s) thru ${finalYear}`}
                                          >
                                            {isExpanded ? (
                                              <ChevronDown className="w-3 h-3" />
                                            ) : (
                                              <ChevronRight className="w-3 h-3" />
                                            )}
                                          </button>
                                        ) : (
                                          <span className="w-4 h-4 inline-block shrink-0" />
                                        )}
                                        <Link
                                          href={`/players?q=${encodeURIComponent(goalie.name)}${goalie.playerId ? `&id=${encodeURIComponent(String(goalie.playerId))}` : ''}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="font-black uppercase text-black hover:underline text-xs truncate"
                                          title="View in Player Database"
                                        >
                                          {goalie.name}
                                        </Link>
                                        {goalie.isDraftedNow && (
                                          <span
                                            className="text-[8.5px] font-mono font-black uppercase bg-emerald-700 text-white px-1 py-0 border border-black shrink-0"
                                            title={goalie.draftBadgeText || 'Drafted this year'}
                                          >
                                            NEW
                                          </span>
                                        )}
                                        {extraYearsCount === 0 ? (
                                          <span
                                            className="text-[8.5px] font-mono font-bold uppercase text-red-700 bg-red-50 px-1 py-0 border border-red-300 shrink-0"
                                            title={`Final season (${currentSeasonEntry.year})`}
                                          >
                                            Final yr
                                          </span>
                                        ) : (
                                          <span
                                            className="text-[8.5px] font-mono font-bold uppercase text-slate-600 bg-neutral-100 hover:bg-amber-100 px-1 py-0 border border-neutral-300 shrink-0"
                                            title={`Plays thru ${finalYear}`}
                                          >
                                            +{extraYearsCount} yr{extraYearsCount === 1 ? '' : 's'}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          disabled={droppingPlayerKey === goalie.key}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDropPlayerFromDraftCentral(goalie.name, 'G', goalie.key);
                                          }}
                                          className="ml-auto px-1 py-0 text-[8.5px] font-mono font-black uppercase bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-300 cursor-pointer shrink-0 flex items-center gap-0.5 disabled:opacity-50"
                                          title={`Drop ${goalie.name} to Free Agency`}
                                        >
                                          <X className="w-2.5 h-2.5" />
                                          Drop
                                        </button>
                                      </div>
                                    </td>
                                    <td
                                      className="py-1.5 px-1.5 text-center text-[10px] font-bold text-slate-600"
                                      title={currentSeasonEntry.nhlTeam || undefined}
                                    >
                                      {currentSeasonEntry.year}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center">
                                      <span className="px-1.5 py-0 text-[10px] font-black border border-black/40 bg-purple-100 text-purple-950">
                                        G
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center text-[11px] font-bold text-slate-700">
                                      {currentSeasonEntry.hand || goalie.hand}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center text-[11px] text-slate-700">
                                      {currentSeasonEntry.weightLbs || goalie.weightLbs}
                                    </td>
                                    <td className="py-1.5 px-1.5 text-center">
                                      {(() => {
                                        const ovrHm = getDraftOvrBadgeStyle(currentSeasonEntry.ovr || goalie.ovr);
                                        return (
                                          <span
                                            style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                            className="font-black px-2 py-0.5 text-xs border inline-block"
                                          >
                                            {currentSeasonEntry.ovr || goalie.ovr || '-'}
                                          </span>
                                        );
                                      })()}
                                    </td>
                                    {(currentSeasonEntry.attrs || goalie.attrs).map(attr => {
                                      const hm = getDraftHeatmapBadgeStyle(attr.level);
                                      return (
                                        <td key={`${goalie.key}-cur-${attr.short}`} className="py-1.5 px-1 text-center">
                                          <span
                                            style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                            className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                            title={`${attr.label}: ${attr.level}/6`}
                                          >
                                            {attr.level || '-'}
                                          </span>
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* Remaining Career Seasons for Goalie */}
                                  {isExpanded &&
                                    futureSeasons.map((sRow, sIdx) => {
                                      const ovrDiff = (sRow.ovr || 0) - (currentSeasonEntry.ovr || goalie.ovr || 0);
                                      const isLastSeason = sIdx === futureSeasons.length - 1;
                                      return (
                                        <tr
                                          key={`${goalie.key}-yr-${sRow.year}`}
                                          className="bg-[#f8f5ec] hover:bg-yellow-50/70 text-[11px]"
                                        >
                                          <td className="py-1 pl-8 pr-2 font-mono text-[10px] text-slate-600">
                                            <div className="flex items-center gap-1.5">
                                              <span className="font-bold text-slate-700">
                                                ↳ {sRow.year} (+{sIdx + 1} yr)
                                              </span>
                                              {isLastSeason && (
                                                <span className="bg-amber-200 text-black px-1 py-0 border border-black/40 text-[8px] font-black uppercase">
                                                  Final
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.year}
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] font-bold text-slate-500">
                                            G
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.hand}
                                          </td>
                                          <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">
                                            {sRow.weightLbs}
                                          </td>
                                          <td className="py-1 px-1.5 text-center">
                                            <div className="inline-flex items-center gap-1">
                                              {(() => {
                                                const ovrHm = getDraftOvrBadgeStyle(sRow.ovr);
                                                return (
                                                  <span
                                                    style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                                    className="font-black px-1.5 py-0 text-[10px] border"
                                                  >
                                                    {sRow.ovr || '-'}
                                                  </span>
                                                );
                                              })()}
                                              {ovrDiff !== 0 && (
                                                <span
                                                  className={`text-[8.5px] font-black ${
                                                    ovrDiff > 0 ? 'text-emerald-700' : 'text-red-700'
                                                  }`}
                                                >
                                                  {ovrDiff > 0 ? `+${ovrDiff}` : ovrDiff}
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          {sRow.attrs.map(attr => {
                                            const hm = getDraftHeatmapBadgeStyle(attr.level);
                                            return (
                                              <td
                                                key={`${goalie.key}-${sRow.year}-${attr.short}`}
                                                className="py-1 px-1 text-center"
                                              >
                                                <span
                                                  style={{
                                                    backgroundColor: hm.bg,
                                                    color: hm.text,
                                                    borderColor: hm.border
                                                  }}
                                                  className="inline-block w-6 py-0 text-center font-black text-[10px] border opacity-90"
                                                  title={`${sRow.year} ${attr.label}: ${attr.level}/6`}
                                                >
                                                  {attr.level || '-'}
                                                </span>
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      );
                                    })}
                                </React.Fragment>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                  </div>
                )}
                </div>
              </div>

              {/* RIGHT COLUMN (5 COLS): NHL CENTRAL SCOUTING BIG BOARD + WAR ROOM CHAT */}
              <div className="col-span-12 lg:col-span-5 flex flex-col gap-4">
                {/* TOP AVAILABLE PLAYERS (CLEAN CENTRAL SCOUTING BIG BOARD) */}
                <div className="bg-[#fdfaf5] border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] flex flex-col overflow-hidden">
                  <div className="bg-[#111827] text-white px-3.5 py-2.5 border-b-2 border-black flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">
                          Top Available ({availableRookies.length})
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('prospects')}
                      className="bg-amber-400 hover:bg-amber-300 text-black px-2 py-0.5 text-[10px] font-mono font-black uppercase border border-black cursor-pointer shrink-0"
                    >
                      Full Board &rarr;
                    </button>
                  </div>

                  {/* Quick Type & Position Filters */}
                  <div className="px-3 py-2 bg-[#f5efe2] border-b border-black/20 flex flex-wrap items-center justify-between gap-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      {([
                        { key: 'ALL', label: 'All' },
                        { key: 'ROOKIE', label: 'Rookies' },
                        { key: 'FREE_AGENT', label: 'FA' },
                        { key: 'DROPPED_FA', label: `Drops (${availableRookies.filter(p => p.isDroppedFa).length})` }
                      ] as const).map(t => (
                        <button
                          key={`top-avail-type-${t.key}`}
                          type="button"
                          onClick={() => setProspectTypeFilter(t.key)}
                          className={`px-2 py-0.5 text-[10px] font-mono font-black uppercase border border-black cursor-pointer ${
                            prospectTypeFilter === t.key
                              ? t.key === 'DROPPED_FA'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-black text-white'
                              : t.key === 'DROPPED_FA'
                                ? 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'bg-white text-black hover:bg-neutral-100'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      {prospectPositions.map(pos => (
                        <button
                          key={`top-avail-pos-${pos}`}
                          type="button"
                          onClick={() => setProspectPos(pos)}
                          className={`px-1.5 py-0.5 text-[10px] font-mono font-black uppercase border border-black cursor-pointer ${
                            prospectPos === pos
                              ? 'bg-amber-300 text-black'
                              : 'bg-white text-black hover:bg-neutral-100'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Top Available Players Table with Full Attribute Heatmap Breakdown */}
                  <div className="bg-white max-h-[320px] overflow-auto">
                    {rookiePoolLoading ? (
                      <div className="p-6 text-center text-xs font-mono font-bold uppercase text-slate-500 italic">
                        Loading {rookieClassYear} draft pool...
                      </div>
                    ) : (() => {
                      const filteredAvail = availableRookies.filter(p => {
                        if (prospectTypeFilter === 'ROOKIE' && p.isFreeAgent) return false;
                        if (prospectTypeFilter === 'FREE_AGENT' && !p.isFreeAgent) return false;
                        if (prospectTypeFilter === 'DROPPED_FA' && !p.isDroppedFa) return false;
                        if (prospectPos !== 'ALL' && p.pos !== prospectPos) return false;
                        return true;
                      });
                      const sortedAvail = sortDraftProspectList(filteredAvail);
                      // Float dropped League Roster players to the top when viewing FA so they are never buried behind 200+ NHL veterans
                      if (prospectTypeFilter === 'FREE_AGENT') {
                        sortedAvail.sort((a, b) => (a.isDroppedFa ? 0 : 1) - (b.isDroppedFa ? 0 : 1));
                      }
                      const topAvail = sortedAvail.slice(0, 75);

                      if (topAvail.length === 0) {
                        return (
                          <div className="p-6 text-center text-xs font-mono font-bold uppercase text-slate-500 italic">
                            No available players match this filter.
                          </div>
                        );
                      }

                      const isGoalieFilter = prospectPos === 'G';
                      const attrCols = isGoalieFilter
                        ? [
                            { short: 'AGI', title: 'Agility (1-6)' },
                            { short: 'SPD', title: 'Speed (1-6)' },
                            { short: 'OFA', title: 'Offensive Awareness (1-6)' },
                            { short: 'DFA', title: 'Defensive Awareness (1-6)' },
                            { short: 'PKC', title: 'Puck Control (1-6)' },
                            { short: 'STR', title: 'Stick Right (1-6)' },
                            { short: 'STL', title: 'Stick Left (1-6)' },
                            { short: 'GVR', title: 'Glove Right (1-6)' },
                            { short: 'GVL', title: 'Glove Left (1-6)' }
                          ]
                        : [
                            { short: 'AGI', title: 'Agility (1-6)' },
                            { short: 'SPD', title: 'Speed (1-6)' },
                            { short: 'OFA', title: 'Offensive Awareness (1-6)' },
                            { short: 'DFA', title: 'Defensive Awareness (1-6)' },
                            { short: 'SHP', title: 'Shot Power (1-6)' },
                            { short: 'SHA', title: 'Shot Accuracy (1-6)' },
                            { short: 'STH', title: 'Stick Handling (1-6)' },
                            { short: 'PAS', title: 'Passing (1-6)' },
                            { short: 'CHK', title: 'Checking (1-6)' },
                            { short: 'AGR', title: 'Aggression (1-6)' }
                          ];

                      const sortArrow = (col: string) =>
                        topAvailSortCol === col ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : '';

                      return (
                        <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                          <thead className="sticky top-0 z-10 select-none">
                            <tr className="bg-black text-white font-mono text-[10px] uppercase tracking-wider">
                              <th
                                onClick={() => handleToggleTopAvailSort('PLAYER')}
                                className={`py-1.5 px-2.5 sticky left-0 z-20 cursor-pointer hover:bg-neutral-800 ${
                                  topAvailSortCol === 'PLAYER' ? 'bg-amber-400 text-black font-black' : 'bg-black'
                                }`}
                                title="Click to sort by Player Name"
                              >
                                PLAYER{sortArrow('PLAYER')}
                              </th>
                              <th
                                onClick={() => handleToggleTopAvailSort('POS')}
                                className={`py-1.5 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                                  topAvailSortCol === 'POS' ? 'bg-amber-400 text-black font-black' : ''
                                }`}
                                title="Click to sort by Position"
                              >
                                POS{sortArrow('POS')}
                              </th>
                              <th
                                onClick={() => handleToggleTopAvailSort('SH')}
                                className={`py-1.5 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                                  topAvailSortCol === 'SH' ? 'bg-amber-400 text-black font-black' : ''
                                }`}
                                title="Click to sort by Hand / Glove"
                              >
                                {isGoalieFilter ? 'GLV' : 'SH'}{sortArrow('SH')}
                              </th>
                              <th
                                onClick={() => handleToggleTopAvailSort('WGT')}
                                className={`py-1.5 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                                  topAvailSortCol === 'WGT' ? 'bg-amber-400 text-black font-black' : ''
                                }`}
                                title="Click to sort by Weight"
                              >
                                WGT{sortArrow('WGT')}
                              </th>
                              <th
                                onClick={() => handleToggleTopAvailSort('OVR')}
                                className={`py-1.5 px-2 text-center cursor-pointer font-black ${
                                  topAvailSortCol === 'OVR'
                                    ? 'bg-amber-400 text-black'
                                    : 'bg-neutral-800 text-amber-300 hover:bg-neutral-700'
                                }`}
                                title="Click to sort by Overall Rating"
                              >
                                OVR{sortArrow('OVR')}
                              </th>
                              {attrCols.map(ac => (
                                <th
                                  key={`top-avail-th-${ac.short}`}
                                  onClick={() => handleToggleTopAvailSort(ac.short)}
                                  className={`py-1.5 px-1 text-center cursor-pointer hover:bg-neutral-800 ${
                                    topAvailSortCol === ac.short ? 'bg-amber-400 text-black font-black' : ''
                                  }`}
                                  title={`Click to sort by ${ac.title}`}
                                >
                                  {ac.short}{sortArrow(ac.short)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200 font-mono">
                            {topAvail.map((player, idx) => {
                              const isSelectedInDesk = coachSelectedPlayer?.player_id === player.player_id;
                              const canSelectNow = coachMayPickNow && !draftLockStatus.isLocked && !!nextEmptyPickSlot.teamId;
                              const pRatings = extractDraftPlayerRatings(player.ratings, player.player_info, player.pos, player.ovr);
                              const ovrHm = getDraftOvrBadgeStyle(player.ovr ?? pRatings.ovr);
                              const rowBg = isSelectedInDesk
                                ? 'bg-yellow-100'
                                : 'bg-white hover:bg-yellow-50/80';

                              return (
                                <tr
                                  key={`top-avail-${player.player_id}`}
                                  onClick={() => {
                                    if (!draftLockStatus.isLocked) {
                                      setCoachSelectedPlayer(player);
                                      setCoachSearch(player.player_name);
                                    }
                                  }}
                                  className={`${rowBg} border-t border-black/15 transition-colors ${
                                    !draftLockStatus.isLocked ? 'cursor-pointer' : ''
                                  }`}
                                >
                                  <td className={`py-1.5 px-2 font-sans sticky left-0 z-10 ${rowBg} border-r border-neutral-200`}>
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-mono text-[10px] font-black text-slate-400 w-4 text-right shrink-0">
                                          {idx + 1}.
                                        </span>
                                        <Link
                                          href={`/players?q=${encodeURIComponent(player.player_name)}&id=${encodeURIComponent(String(player.player_id))}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="font-black uppercase text-black hover:underline text-[11px] truncate max-w-[115px]"
                                          title={
                                            player.isFreeAgent
                                              ? `${player.player_name} • Free Agent${player.orig_nhl_team ? ` (${player.orig_nhl_team})` : ''}`
                                              : `${player.player_name} • ${player.team_default}`
                                          }
                                        >
                                          {player.player_name}
                                        </Link>
                                        {player.isFreeAgent && (
                                          <span className="text-[8px] font-mono font-bold uppercase px-1 py-0 bg-neutral-100 text-slate-600 border border-neutral-300 shrink-0">
                                            FA
                                          </span>
                                        )}
                                      </div>
                                      {canSelectNow && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setCoachSelectedPlayer(player);
                                            setCoachSearch(player.player_name);
                                          }}
                                          className={`px-1.5 py-0 text-[9px] font-mono font-black uppercase border border-black cursor-pointer shrink-0 ${
                                            isSelectedInDesk
                                              ? 'bg-emerald-700 text-white'
                                              : 'bg-black hover:bg-neutral-800 text-amber-300'
                                          }`}
                                        >
                                          {isSelectedInDesk ? '✓' : 'Pick'}
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-1.5 text-center">
                                    <span
                                      className={`px-1.5 py-0 text-[10px] font-black border border-black/40 inline-block ${
                                        player.pos === 'G'
                                          ? 'bg-purple-100 text-purple-950'
                                          : player.pos === 'D'
                                          ? 'bg-sky-100 text-sky-950'
                                          : 'bg-amber-100 text-amber-950'
                                      }`}
                                    >
                                      {player.pos}
                                    </span>
                                  </td>
                                  <td className="py-1.5 px-1.5 text-center text-[11px] font-bold text-slate-700">
                                    {pRatings.hand}
                                  </td>
                                  <td className="py-1.5 px-1.5 text-center text-[11px] text-slate-700">
                                    {pRatings.weightLbs}
                                  </td>
                                  <td className="py-1.5 px-1.5 text-center">
                                    <span
                                      style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                      className="font-black px-2 py-0.5 text-xs border inline-block"
                                    >
                                      {player.ovr ?? pRatings.ovr ?? '-'}
                                    </span>
                                  </td>
                                  {pRatings.attrs.map(attr => {
                                    const hm = getDraftHeatmapBadgeStyle(attr.level);
                                    return (
                                      <td key={`top-avail-attr-${player.player_id}-${attr.short}`} className="py-1.5 px-1 text-center">
                                        <span
                                          style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                          className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                          title={`${attr.label}: ${attr.level}/6`}
                                        >
                                          {attr.level || '-'}
                                        </span>
                                      </td>
                                    );
                                  })}
                                  {!isGoalieFilter && pRatings.isG && (
                                    <td className="py-1.5 px-1 text-center">
                                      <span
                                        style={{ backgroundColor: '#fecaca', color: '#991b1b', borderColor: '#ef4444' }}
                                        className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                      >
                                        -
                                      </span>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>

                {/* BELOW TOP AVAILABLE PLAYERS: LIVE DRAFT WAR ROOM CHAT (EXACT SAME WIDTH) */}
                <div className="bg-[#fdfaf5] border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] flex flex-col overflow-hidden">
                  <div className="bg-[#111827] text-white px-3.5 py-2.5 border-b-2 border-black flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
                      <h3 className="text-xs font-black uppercase tracking-wider text-white">
                        War Room Chat
                      </h3>
                    </div>
                    <span
                      className="bg-emerald-800 text-white font-mono text-[9.5px] font-black uppercase px-2 py-0.5 border border-black inline-flex items-center gap-1"
                      title={loggedInDraftCoaches.map(c => c.coachName).join(', ')}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                      {loggedInDraftCoaches.length} Online
                    </span>
                  </div>

                  <div className="p-3 space-y-2">
                    <div className="bg-white border-2 border-black p-2.5 h-44 max-h-44 overflow-y-auto space-y-1.5 font-sans text-xs">
                      {draftChatMessages.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-slate-400 italic text-xs text-center px-2">
                          No messages in the Draft War Room yet.
                        </div>
                      ) : (
                        draftChatMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`px-2 py-1.5 border ${
                              msg.isSystem
                                ? 'bg-amber-100 border-black font-mono font-black text-black'
                                : 'bg-[#fdfaf5] border-neutral-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                              <span className="font-black uppercase text-black">{msg.sender}</span>
                              <span className="text-slate-400">
                                {new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <div className="text-xs text-slate-900 mt-0.5 break-words">{msg.text}</div>
                          </div>
                        ))
                      )}
                      <div ref={draftChatEndRef} />
                    </div>

                    <form onSubmit={handleSendDraftChat} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draftChatInput}
                        onChange={(e) => setDraftChatInput(e.target.value)}
                        placeholder={
                          isLoggedIn && currentCoach
                            ? `Message War Room as ${currentCoach.coach_name}...`
                            : 'Type a message to the War Room...'
                        }
                        className="flex-1 min-w-0 bg-white border-2 border-black px-2.5 py-1.5 text-xs font-sans focus:outline-none focus:bg-yellow-50"
                      />
                      <button
                        type="submit"
                        disabled={!draftChatInput.trim()}
                        className="bg-black hover:bg-neutral-800 disabled:opacity-40 text-amber-300 font-mono text-xs font-black uppercase px-3 py-1.5 border-2 border-black cursor-pointer flex items-center gap-1 shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>

            {/* SINGLE DRAFT BOARD (STRICTLY 1 DRAFT AT A TIME) */}
            <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)] space-y-4">
              
              {/* Single Draft Selector Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b-2 border-black pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-black uppercase text-slate-800">
                    Draft Scope:
                  </span>
                  
                  {/* League Tier selector */}
                  <select
                    value={floorLeague}
                    onChange={(e) => handleFloorLeagueChange(e.target.value)}
                    className="bg-white text-black px-3 py-1.5 text-xs font-black uppercase border-2 border-black cursor-pointer shadow-xs"
                  >
                    <option value="ALL">ALL LEAGUES</option>
                    <option value="W">W LEAGUE</option>
                    <option value="Q">THE Q</option>
                    <option value="O">ORIGINAL 6</option>
                    <option value="V">VINTAGE</option>
                    <option value="G">GOLDEN ERA</option>
                  </select>

                  {/* Single Draft Selector Dropdown (Includes newly discovered 41+, O02, etc.) */}
                  <select
                    value={floorLeagueId}
                    onChange={(e) => setFloorLeagueId(e.target.value)}
                    className="bg-yellow-100 text-black px-3 py-1.5 text-xs font-black uppercase border-2 border-black cursor-pointer shadow-xs ring-1 ring-black"
                  >
                    {availableFloorSeasons.map((s) => (
                      <option key={s.leagueId} value={s.leagueId}>
                        {s.seasonBadge} {s.draftDate ? `(📅 Draft: ${new Date(s.draftDate).toLocaleDateString()})` : ''}
                      </option>
                    ))}
                  </select>

                  {/* Active Draft Tag */}
                  <span className="font-mono text-[10px] bg-black text-white font-black uppercase px-2 py-1 border border-black hidden md:inline-block">
                    Viewing: {activeFloorSeasonMeta?.seasonBadge}
                  </span>
                </div>

                <button
                  onClick={() => setShowCapital(!showCapital)}
                  className="bg-neutral-900 text-white px-3 py-1.5 text-xs font-bold uppercase hover:bg-neutral-800 border-2 border-black shrink-0 cursor-pointer shadow-xs"
                >
                  {showCapital
                    ? "Show All Slots (Selected + Open)"
                    : `Selected Picks Only (${selectedPicksForFloor.length})`}
                </button>
              </div>

              {/* Round Filters & Search Bar */}
              <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-black uppercase mr-1">Rounds:</span>
                  {(['ALL', '1', '2', '3', '4+'] as const).map((rd) => (
                    <button
                      key={rd}
                      onClick={() => setSelectedRoundFilter(rd)}
                      className={`px-2.5 py-1 text-xs font-black uppercase border border-black cursor-pointer transition-colors ${
                        selectedRoundFilter === rd
                          ? 'bg-black text-white shadow-xs'
                          : 'bg-white text-black hover:bg-neutral-100'
                      }`}
                    >
                      {rd === 'ALL' ? 'All Rounds' : `Rd ${rd}`}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-neutral-400" />
                  <input
                    placeholder="SEARCH THIS DRAFT..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="bg-white text-black pl-8 pr-3 py-1 text-xs font-bold uppercase w-full focus:outline-none border-2 border-black font-sans"
                  />
                </div>
              </div>

              {/* Main Draft Board Table (Single Draft) */}
              <div className="bg-white border-2 border-black overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="bg-black text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">SEASON / DRAFT</th>
                      <th className="py-2.5 px-3">TEAM & COACH</th>
                      <th className="py-2.5 px-3 text-center">RD</th>
                      <th className="py-2.5 px-3 text-center">PK</th>
                      <th className="py-2.5 px-3">PLAYER</th>
                      <th className="py-2.5 px-3 text-center">POS</th>
                      <th className="py-2.5 px-3 text-center">OVR</th>
                      <th className="py-2.5 px-3">TRANSACTION</th>
                      <th className="py-2.5 px-3 text-center">CARD SPOTLIGHT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center italic text-gray-500 font-bold uppercase">
                          Loading draft records...
                        </td>
                      </tr>
                    ) : filteredData.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center italic text-gray-500 font-bold uppercase">
                          No draft records found for {activeFloorSeasonMeta?.seasonBadge}.
                        </td>
                      </tr>
                    ) : (
                      filteredData.map((d, i) => {
                        const isPodiumActive = podium?.player === d.player && podium?.pk === d.pk && podium?.leagueId === d.leagueId;
                        const isEmptyPick = !d.player || d.player === 'N/A';

                        return (
                          <tr
                            key={`${d.leagueId}-${d.rd}-${d.pk}-${i}`}
                            onClick={() => {
                              setPodium(d);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className={`cursor-pointer hover:bg-yellow-50 transition-colors ${
                              isPodiumActive
                                ? 'bg-yellow-100 font-bold ring-2 ring-inset ring-black'
                                : !isEmptyPick
                                  ? 'bg-emerald-50/70'
                                  : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-mono font-bold bg-neutral-100 text-black px-1.5 py-0.5 border border-black text-[10px] uppercase">
                                {d.seasonBadge}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 flex items-center gap-2 font-bold uppercase">
                              {d.logo && <img src={d.logo} className="w-5 h-5 object-contain" alt="" />}
                              <div>
                                <div className="truncate max-w-[140px] text-black">{d.team}</div>
                                {d.coachName && (
                                  <div className="text-[9.5px] text-slate-500 font-mono font-bold lowercase">
                                    coach: {d.coachName}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono">{d.rd}</td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold">#{d.pk}</td>
                            <td className="py-2.5 px-3 font-bold uppercase">
                              {isEmptyPick ? (
                                <span className="text-slate-400 italic text-[11px] font-mono">
                                  [OPEN CAPITAL SLOT]
                                </span>
                              ) : (
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-black font-black">{d.player}</span>
                                  <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-black uppercase text-emerald-900 bg-emerald-200/80 px-1.5 py-0.5 border border-black w-fit">
                                    ✓ Picked by {d.team}{d.coachName ? ` (${d.coachName})` : ''}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono">
                              {d.pos ? (
                                <span className="bg-neutral-100 text-black px-1.5 py-0.5 text-[10px] font-bold border border-black/20">
                                  {d.pos}
                                </span>
                              ) : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold">
                              {d.ovr ? (
                                <span className="font-black text-black">
                                  {d.ovr}
                                </span>
                              ) : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-gray-600 font-sans text-[11px]">
                              {d.transaction || 'Original Selection'}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isEmptyPick ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOverridePickSlot(d);
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className="bg-red-800 text-white hover:bg-red-900 px-2 py-0.5 text-[10px] font-black uppercase border border-black cursor-pointer shadow-2xs"
                                >
                                  Pick Here
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPodium(d);
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className="text-[10px] font-black uppercase bg-black text-white hover:bg-neutral-800 px-2 py-0.5 border border-black cursor-pointer flex items-center gap-1 mx-auto"
                                >
                                  <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                                  Card
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB: DRAFT PROSPECTS (Rookie class + Free Agents not on previous season teams) */}
        {/* ========================================================================= */}
        {activeTab === 'prospects' && (
          <div className="space-y-4">
            <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)] space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b-2 border-black pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-500" />
                    Draft Prospects &bull; {rookieClassYear} Rookies &amp; Free Agents
                  </h2>
                  <p className="text-[11px] font-mono font-bold uppercase text-slate-600 mt-0.5">
                    Draft: {activeFloorSeasonMeta?.seasonBadge} &bull; {rookiePool.length} total ({rookieCountInPool} rookies, {freeAgentCountInPool} free agents) &bull;{' '}
                    {availableRookies.length} available &bull; {rookiePool.length - availableRookies.length} drafted
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-black uppercase">
                  <span>Upcoming Classes:</span>
                  {[
                    { yr: 2014, label: '2014 (W19)' },
                    { yr: 2015, label: '2015 (W20)' },
                    { yr: 2016, label: '2016 (W21)' },
                    { yr: 2017, label: '2017 (W22)' },
                    { yr: 1928, label: '1928 (O02)' },
                    { yr: 1929, label: '1929 (O03)' },
                    { yr: 1930, label: '1930 (O04)' }
                  ].map(({ yr, label }) => (
                    <button
                      key={yr}
                      onClick={() => setRookieYearOverride(yr)}
                      className={`px-2 py-1 text-[11px] font-black border border-black cursor-pointer transition-colors ${
                        rookieClassYear === yr
                          ? 'bg-amber-300 text-black'
                          : 'bg-white text-black hover:bg-neutral-100'
                      }`}
                      title={`View ${label} Rookie & Free Agent Class`}
                    >
                      {label}
                    </button>
                  ))}
                  <select
                    value={rookieClassYear}
                    onChange={(e) => setRookieYearOverride(Number(e.target.value))}
                    className="bg-yellow-100 text-black px-2.5 py-1 text-xs font-black border-2 border-black cursor-pointer ml-1"
                  >
                    {Array.from(
                      new Set([
                        activeFloorSeasonMeta?.year || 2014,
                        1927, 1928, 1929, 1930, 1931, 1932,
                        ...Array.from({ length: 14 }, (_, i) => 2013 + i) // 2013 through 2026
                      ])
                    )
                      .sort((a, b) => a - b)
                      .map(y => (
                        <option key={y} value={y}>
                          {y} Class {y >= 2014 ? `(W${19 + (y - 2014)})` : y >= 1927 && y <= 1942 ? `(O${String(y - 1926).padStart(2, '0')})` : ''}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-black uppercase mr-1">Type:</span>
                  {([
                    { key: 'ALL', label: `All (${rookiePool.length})` },
                    { key: 'ROOKIE', label: `Rookies (${rookieCountInPool})` },
                    { key: 'FREE_AGENT', label: `Free Agents (${freeAgentCountInPool})` },
                    { key: 'DROPPED_FA', label: `Dropped FA (${rookiePool.filter(p => p.isDroppedFa).length})` }
                  ] as const).map(t => (
                    <button
                      key={t.key}
                      onClick={() => setProspectTypeFilter(t.key)}
                      className={`px-2.5 py-1 text-xs font-black uppercase border border-black cursor-pointer transition-colors ${
                        prospectTypeFilter === t.key ? 'bg-black text-white' : 'bg-white text-black hover:bg-neutral-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}

                  <span className="font-mono text-xs font-black uppercase ml-3 mr-1">Show:</span>
                  {(['AVAILABLE', 'DRAFTED', 'ALL'] as const).map(s => (
                    <button
                      key={s}
                      onClick={() => setProspectStatus(s)}
                      className={`px-2.5 py-1 text-xs font-black uppercase border border-black cursor-pointer transition-colors ${
                        prospectStatus === s ? 'bg-black text-white' : 'bg-white text-black hover:bg-neutral-100'
                      }`}
                    >
                      {s === 'ALL' ? 'All' : s === 'AVAILABLE' ? 'Available' : 'Drafted'}
                    </button>
                  ))}
                  <span className="font-mono text-xs font-black uppercase ml-3 mr-1">Pos:</span>
                  {prospectPositions.map(pos => (
                    <button
                      key={pos}
                      onClick={() => setProspectPos(pos)}
                      className={`px-2.5 py-1 text-xs font-black uppercase border border-black cursor-pointer transition-colors ${
                        prospectPos === pos ? 'bg-black text-white' : 'bg-white text-black hover:bg-neutral-100'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-1 lg:max-w-md">
                  {expandedProspectIds.size > 0 && (
                    <button
                      onClick={() => setExpandedProspectIds(new Set())}
                      className="px-2.5 py-1 text-xs font-black uppercase border-2 border-black bg-white hover:bg-neutral-100 cursor-pointer shrink-0"
                      title="Collapse all expanded careers"
                    >
                      Collapse All
                    </button>
                  )}
                  <button
                    onClick={exportProspectsCsv}
                    disabled={prospectRows.length === 0}
                    className="px-2.5 py-1 text-xs font-black uppercase border-2 border-black bg-amber-300 hover:bg-amber-200 cursor-pointer shrink-0 disabled:opacity-50 flex items-center gap-1"
                    title="Download the filtered prospect list as CSV"
                  >
                    ⬇ Export CSV
                  </button>
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-neutral-400" />
                  <input
                    placeholder="SEARCH ROOKIES OR FREE AGENTS..."
                    value={prospectSearch}
                    onChange={(e) => setProspectSearch(e.target.value)}
                    className="bg-white text-black pl-8 pr-3 py-1 text-xs font-bold uppercase w-full focus:outline-none border-2 border-black font-sans"
                  />
                </div>
                </div>
              </div>

              {/* On-the-clock hint */}
              {nextEmptyPickSlot.teamId && (
                <div className="bg-black text-amber-300 font-mono text-[11px] font-black uppercase px-3 py-1.5 flex items-center justify-between gap-2 flex-wrap">
                  <span>On the clock: {nextEmptyPickSlot.team} &bull; Pick #{nextEmptyPickSlot.pk} (Rd {nextEmptyPickSlot.rd})</span>
                  <span className="text-white/80">
                    {coachMayPickNow && !draftLockStatus.isLocked
                      ? 'Click SELECT on a rookie or free agent to draft him'
                      : draftLockStatus.isLocked
                        ? 'Draft is locked until its start date'
                        : isLoggedIn ? `Waiting on ${nextEmptyPickSlot.coachName || nextEmptyPickSlot.team}` : 'Sign in to draft'}
                  </span>
                </div>
              )}

              <div className="bg-white border-2 border-black overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[920px]">
                  <thead className="select-none">
                    <tr className="bg-black text-white font-mono text-[10px] uppercase tracking-wider">
                      <th className="py-2 px-2 text-center">#</th>
                      <th
                        onClick={() => handleToggleTopAvailSort('PLAYER')}
                        className={`py-2 px-3 cursor-pointer hover:bg-neutral-800 ${
                          topAvailSortCol === 'PLAYER' ? 'bg-amber-400 text-black font-black' : ''
                        }`}
                        title="Click to sort by Player Name"
                      >
                        PLAYER{topAvailSortCol === 'PLAYER' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      <th
                        onClick={() => handleToggleTopAvailSort('TYPE')}
                        className={`py-2 px-2 text-center cursor-pointer hover:bg-neutral-800 ${
                          topAvailSortCol === 'TYPE' ? 'bg-amber-400 text-black font-black' : ''
                        }`}
                        title="Click to sort by Type (Dropped FA / Free Agent / Rookie)"
                      >
                        TYPE{topAvailSortCol === 'TYPE' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      <th
                        onClick={() => handleToggleTopAvailSort('POS')}
                        className={`py-2 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                          topAvailSortCol === 'POS' ? 'bg-amber-400 text-black font-black' : ''
                        }`}
                        title="Click to sort by Position"
                      >
                        POS{topAvailSortCol === 'POS' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      <th
                        onClick={() => handleToggleTopAvailSort('SH')}
                        className={`py-2 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                          topAvailSortCol === 'SH' ? 'bg-amber-400 text-black font-black' : ''
                        }`}
                        title="Click to sort by Hand / Glove"
                      >
                        {prospectPos === 'G' ? 'GLV' : 'SH'}{topAvailSortCol === 'SH' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      <th
                        onClick={() => handleToggleTopAvailSort('WGT')}
                        className={`py-2 px-1.5 text-center cursor-pointer hover:bg-neutral-800 ${
                          topAvailSortCol === 'WGT' ? 'bg-amber-400 text-black font-black' : ''
                        }`}
                        title="Click to sort by Weight"
                      >
                        WGT{topAvailSortCol === 'WGT' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      <th
                        onClick={() => handleToggleTopAvailSort('OVR')}
                        className={`py-2 px-2 text-center cursor-pointer font-black ${
                          topAvailSortCol === 'OVR'
                            ? 'bg-amber-400 text-black'
                            : 'bg-neutral-800 text-amber-300 hover:bg-neutral-700'
                        }`}
                        title="Click to sort by Overall Rating"
                      >
                        OVR{topAvailSortCol === 'OVR' ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </th>
                      {(prospectPos === 'G'
                        ? ['AGI', 'SPD', 'OFA', 'DFA', 'PKC', 'STR', 'STL', 'GVR', 'GVL']
                        : ['AGI', 'SPD', 'OFA', 'DFA', 'SHP', 'SHA', 'STH', 'PAS', 'CHK', 'AGR']
                      ).map(col => (
                        <th
                          key={`full-board-th-${col}`}
                          onClick={() => handleToggleTopAvailSort(col)}
                          className={`py-2 px-1 text-center cursor-pointer hover:bg-neutral-800 ${
                            topAvailSortCol === col ? 'bg-amber-400 text-black font-black' : ''
                          }`}
                          title={`Click to sort by ${col}`}
                        >
                          {col}{topAvailSortCol === col ? (topAvailSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                        </th>
                      ))}
                      <th className="py-2 px-3">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 font-mono">
                    {rookiePoolLoading ? (
                      <tr>
                        <td colSpan={18} className="py-10 text-center italic text-gray-500 font-bold uppercase font-sans">
                          Loading {rookieClassYear} rookies &amp; free agents...
                        </td>
                      </tr>
                    ) : prospectRows.length === 0 ? (
                      <tr>
                        <td colSpan={18} className="py-8 text-center italic text-gray-500 font-bold uppercase font-sans">
                          No prospects or free agents found for these filters.
                        </td>
                      </tr>
                    ) : (
                      sortDraftProspectList(prospectRows).map((p, i) => {
                        const pickedBy = draftedPlayerMap.get(String(p.player_id));
                        const canSelect = !pickedBy && coachMayPickNow && !draftLockStatus.isLocked && !!nextEmptyPickSlot.teamId;
                        const pRatings = extractDraftPlayerRatings(p.ratings, p.player_info, p.pos, p.ovr);
                        const ovrHm = getDraftOvrBadgeStyle(p.ovr ?? pRatings.ovr);
                        const careerKey = String(p.player_id);
                        const isCareerOpen = expandedProspectIds.has(careerKey);
                        const careerData = prospectCareerById[careerKey];
                        const baseOvr = Number(p.ovr ?? pRatings.ovr ?? 0);
                        const attrColCount = prospectPos === 'G' ? 9 : 10;
                        return (
                          <React.Fragment key={p.player_id}>
                          <tr className={pickedBy ? 'opacity-60 bg-neutral-50' : isCareerOpen ? 'bg-yellow-50' : 'hover:bg-yellow-50'}>
                            <td className="py-1.5 px-2 text-center text-slate-500">{i + 1}</td>
                            <td className="py-1.5 px-3 font-bold uppercase text-black font-sans">
                              <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => toggleProspectCareer(p)}
                                className="w-5 h-5 shrink-0 border border-black/60 bg-white hover:bg-amber-100 text-[10px] font-black flex items-center justify-center cursor-pointer"
                                title={isCareerOpen ? 'Hide future career' : 'Show future career ratings'}
                              >
                                {isCareerOpen ? '▾' : '▸'}
                              </button>
                              <Link
                                href={`/players?q=${encodeURIComponent(p.player_name)}&id=${encodeURIComponent(String(p.player_id))}`}
                                className="hover:underline flex items-center gap-1.5"
                                title={
                                  p.isFreeAgent
                                    ? `Free Agent${p.orig_nhl_team ? ` (${p.orig_nhl_team})` : ''}`
                                    : p.team_default
                                }
                              >
                                <span>{p.player_name}</span>
                                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                              </Link>
                              {Array.isArray(careerData) && (
                                <span
                                  className="text-[8.5px] font-mono font-bold uppercase text-slate-600 bg-neutral-100 px-1 py-0 border border-neutral-300 shrink-0"
                                  title={careerData.length > 0 ? `Plays thru ${careerData[careerData.length - 1].year}` : 'No future seasons found'}
                                >
                                  {careerData.length > 0 ? `+${careerData.length} yr${careerData.length === 1 ? '' : 's'}` : 'Final yr'}
                                </span>
                              )}
                              </div>
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <span
                                className={`px-1.5 py-0 text-[9px] font-black uppercase border border-black inline-block ${
                                  p.isFreeAgent
                                    ? 'bg-emerald-200 text-emerald-950'
                                    : 'bg-amber-300 text-black'
                                }`}
                              >
                                {p.isFreeAgent ? 'FA' : 'ROOKIE'}
                              </span>
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              <span
                                className={`px-1.5 py-0 text-[10px] font-black border border-black/40 inline-block ${
                                  p.pos === 'G'
                                    ? 'bg-purple-100 text-purple-950'
                                    : p.pos === 'D'
                                    ? 'bg-sky-100 text-sky-950'
                                    : 'bg-amber-100 text-amber-950'
                                }`}
                              >
                                {p.pos}
                              </span>
                            </td>
                            <td className="py-1.5 px-1.5 text-center text-[11px] font-bold text-slate-700">
                              {pRatings.hand}
                            </td>
                            <td className="py-1.5 px-1.5 text-center text-[11px] text-slate-700">
                              {pRatings.weightLbs}
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              <span
                                style={{ backgroundColor: ovrHm.bg, color: ovrHm.text, borderColor: ovrHm.border }}
                                className="font-black px-2 py-0.5 text-xs border inline-block"
                              >
                                {p.ovr ?? pRatings.ovr ?? '-'}
                              </span>
                            </td>
                            {pRatings.attrs.map(attr => {
                              const hm = getDraftHeatmapBadgeStyle(attr.level);
                              return (
                                <td key={`full-board-attr-${p.player_id}-${attr.short}`} className="py-1.5 px-1 text-center">
                                  <span
                                    style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                    className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                    title={`${attr.label}: ${attr.level}/6`}
                                  >
                                    {attr.level || '-'}
                                  </span>
                                </td>
                              );
                            })}
                            {prospectPos !== 'G' && pRatings.isG && (
                              <td className="py-1.5 px-1 text-center">
                                <span
                                  style={{ backgroundColor: '#fecaca', color: '#991b1b', borderColor: '#ef4444' }}
                                  className="inline-block w-6 py-0.5 text-center font-black text-[11px] border"
                                >
                                  -
                                </span>
                              </td>
                            )}
                            <td className="py-1.5 px-3">
                              <div className="flex items-center gap-2">
                                {pickedBy ? (
                                  <span className="font-mono text-[10px] font-black uppercase text-red-800 bg-red-50 px-1.5 py-0.5 border border-red-800/40">
                                    ✓ Rd {pickedBy.rd}, #{pickedBy.pk} ({pickedBy.team})
                                  </span>
                                ) : canSelect ? (
                                  <button
                                    onClick={() => selectProspectForPick(p)}
                                    className="bg-red-800 text-white hover:bg-red-900 px-2 py-0.5 text-[10px] font-black uppercase border border-black cursor-pointer"
                                  >
                                    Select
                                  </button>
                                ) : (
                                  <span className="font-mono text-[10px] font-black uppercase text-emerald-700">Available</span>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isCareerOpen && careerData === 'loading' && (
                            <tr className="bg-[#f8f5ec]">
                              <td colSpan={8 + attrColCount} className="py-1.5 pl-12 text-[10px] font-mono italic text-slate-500">
                                Loading future career ratings…
                              </td>
                            </tr>
                          )}
                          {isCareerOpen && Array.isArray(careerData) && careerData.length === 0 && (
                            <tr className="bg-[#f8f5ec]">
                              <td colSpan={8 + attrColCount} className="py-1.5 pl-12 text-[10px] font-mono italic text-slate-500">
                                No future seasons found for {p.player_name} after {rookieClassYear}.
                              </td>
                            </tr>
                          )}
                          {isCareerOpen && Array.isArray(careerData) && careerData.map((sRow, sIdx) => {
                            const diff = (sRow.ovr || 0) - baseOvr;
                            const isLast = sIdx === careerData.length - 1;
                            const sOvrHm = getDraftOvrBadgeStyle(sRow.ovr);
                            return (
                              <tr key={`${careerKey}-yr-${sRow.year}`} className="bg-[#f8f5ec] hover:bg-yellow-50/70 text-[11px]">
                                <td className="py-1 px-2" />
                                <td className="py-1 pl-10 pr-2 font-mono text-[10px] text-slate-600">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-slate-700">↳ {sRow.year} (+{sIdx + 1} yr)</span>
                                    {isLast && (
                                      <span className="bg-amber-200 text-black px-1 py-0 border border-black/40 text-[8px] font-black uppercase">Final</span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-1 px-2" />
                                <td className="py-1 px-1.5 text-center text-[10px] font-bold text-slate-500">{p.pos}</td>
                                <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">{sRow.hand}</td>
                                <td className="py-1 px-1.5 text-center text-[10px] text-slate-500">{sRow.weightLbs}</td>
                                <td className="py-1 px-1.5 text-center">
                                  <div className="inline-flex items-center gap-1">
                                    <span
                                      style={{ backgroundColor: sOvrHm.bg, color: sOvrHm.text, borderColor: sOvrHm.border }}
                                      className="font-black px-1.5 py-0 text-[10px] border"
                                    >
                                      {sRow.ovr || '-'}
                                    </span>
                                    {diff !== 0 && baseOvr > 0 && (
                                      <span className={`text-[8.5px] font-black ${diff > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                        {diff > 0 ? `+${diff}` : diff}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                {sRow.attrs.slice(0, attrColCount).map(attr => {
                                  const hm = getDraftHeatmapBadgeStyle(attr.level);
                                  return (
                                    <td key={`${careerKey}-${sRow.year}-${attr.short}`} className="py-1 px-1 text-center">
                                      <span
                                        style={{ backgroundColor: hm.bg, color: hm.text, borderColor: hm.border }}
                                        className="inline-block w-6 py-0 text-center font-black text-[10px] border opacity-90"
                                        title={`${sRow.year} ${attr.label}: ${attr.level}/6`}
                                      >
                                        {attr.level || '-'}
                                      </span>
                                    </td>
                                  );
                                })}
                                <td className="py-1 px-3" />
                              </tr>
                            );
                          })}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB: DRAFT CAPITAL (Active Franchises Future Picks, Traded Picks & Upload) */}
        {/* ========================================================================= */}
        {activeTab === 'capital' && (() => {
          const capSlots = buildDraftSlotsForLeague(capitalLeagueId);
          const capMeta = seasons.find(s => s.leagueId === capitalLeagueId) || resolveSeasonInfo(capitalLeagueId);
          const capBadge = (capMeta as any)?.seasonBadge || (capMeta as any)?.badge || `Season ${capitalLeagueId}`;
          const capYear = capMeta?.year || 2014;

          // Active teams in this league tier
          const uniqueOrigTeamIds = Array.from(new Set(capSlots.map(s => s.origTeamId ?? s.teamId).filter(Boolean))) as number[];
          const activeFranchises = uniqueOrigTeamIds
            .map(id => teamsMap.get(id))
            .filter(Boolean)
            .sort((a, b) => (a!.team_name || '').localeCompare(b!.team_name || '')) as TeamInfo[];

          // 3-year future horizon for W League (W19 2014 - W21 2016) or Original 6 (O02 1928 - O04 1930)
          const isO6Capital = (capMeta as any)?.leagueType === 'O' || (capMeta as any)?.prefix === 'O';
          const horizonLeagueIds = isO6Capital ? ['54', '55', '56'] : ['41', '42', '43'];
          const horizonSlotsByLeague = horizonLeagueIds.map(lId => ({
            leagueId: lId,
            badge: resolveSeasonInfo(lId).badge,
            year: resolveSeasonInfo(lId).year,
            slots: buildDraftSlotsForLeague(lId).filter(s => s.rd <= 2)
          }));

          const tradedSlotsCount = capSlots.filter(s => s.origTeamId && s.teamId && s.origTeamId !== s.teamId).length;
          const dbSavedCount = data.filter(d => d.leagueId === capitalLeagueId).length;

          return (
            <div className="space-y-5">
              {/* Top Control Bar: Select Future Draft & Upload Capital to Database */}
              <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b-2 border-black pb-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <Layers className="w-4 h-4 text-amber-600" />
                      Active Franchise Draft Capital &bull; {capBadge}
                    </h2>
                    <p className="text-[11px] font-mono font-bold uppercase text-slate-600 mt-0.5">
                      {activeFranchises.length} Active Franchises &bull; {capSlots.length} Total Slots &bull;{' '}
                      {tradedSlotsCount} Traded Pick(s) Applied &bull;{' '}
                      {dbSavedCount > 0 ? `${dbSavedCount} Slots Saved in DB` : 'Projected (Ready to Upload)'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleUploadDraftCapital([capitalLeagueId])}
                      disabled={isUploadingCapital}
                      className="bg-black text-amber-300 hover:bg-neutral-800 disabled:opacity-50 px-3.5 py-2 text-xs font-black uppercase border-2 border-black cursor-pointer flex items-center gap-1.5 shadow-[2px_2px_0px_rgba(0,0,0,1)]"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {isUploadingCapital ? 'Uploading...' : `Upload ${capBadge} Capital to DB`}
                    </button>
                    <button
                      onClick={() => handleUploadDraftCapital(['41', '42', '43'])}
                      disabled={isUploadingCapital}
                      className="bg-emerald-800 text-white hover:bg-emerald-900 disabled:opacity-50 px-3.5 py-2 text-xs font-black uppercase border-2 border-black cursor-pointer flex items-center gap-1.5 shadow-[2px_2px_0px_rgba(0,0,0,1)]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Upload W19–W21 Capital
                    </button>
                    <button
                      onClick={() => handleUploadDraftCapital(['54', '55', '56'])}
                      disabled={isUploadingCapital}
                      className="bg-blue-900 text-white hover:bg-blue-950 disabled:opacity-50 px-3.5 py-2 text-xs font-black uppercase border-2 border-black cursor-pointer flex items-center gap-1.5 shadow-[2px_2px_0px_rgba(0,0,0,1)]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Upload O02–O04 Capital
                    </button>
                  </div>
                </div>

                {/* Future Season Selector Pills */}
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-black uppercase">
                  <span className="text-slate-700 mr-1">Select Draft Season:</span>
                  {['41', '42', '43', '44', '45', '54', '55', '56', '36', '20', '16'].map(lId => {
                    const info = seasons.find(s => s.leagueId === lId) || resolveSeasonInfo(lId);
                    const badge = (info as any)?.seasonBadge || (info as any)?.badge;
                    const isSelected = capitalLeagueId === lId;
                    return (
                      <button
                        key={lId}
                        onClick={() => setCapitalLeagueId(lId)}
                        className={`px-2.5 py-1 text-xs font-black uppercase border border-black cursor-pointer transition-colors ${
                          isSelected ? 'bg-amber-300 text-black font-black' : 'bg-white text-black hover:bg-neutral-100'
                        }`}
                      >
                        {badge}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 1: Active Teams 3-Year Future Draft Capital Portfolio */}
              <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-black/20 pb-2">
                  <h3 className="font-mono text-xs font-black uppercase tracking-wider">
                    Active Franchises Future Pick Portfolio ({isO6Capital ? 'O02 1928 • O03 1929 • O04 1930' : 'W19 2014 • W20 2015 • W21 2016'})
                  </h3>
                  <span className="text-[10px] font-mono font-bold text-slate-600 uppercase">
                    Automatically synced with confirmed trades in league_trades
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {activeFranchises.map(team => {
                    // Collect picks owned by this team and picks traded away across 2014-2016
                    const ownedPicks: Array<{ year: number; badge: string; rd: number; pk: number; viaAbbr?: string }> = [];
                    const tradedAwayPicks: Array<{ year: number; rd: number; toAbbr: string }> = [];

                    horizonSlotsByLeague.forEach(h => {
                      h.slots.forEach(s => {
                        if (Number(s.teamId) === team.team_id) {
                          const isVia = s.origTeamId && s.origTeamId !== team.team_id;
                          ownedPicks.push({
                            year: h.year,
                            badge: h.badge.split(' ')[0],
                            rd: s.rd,
                            pk: s.pk,
                            viaAbbr: isVia ? s.origTeamAbbr : undefined
                          });
                        } else if (Number(s.origTeamId) === team.team_id && Number(s.teamId) !== team.team_id) {
                          const destTeam = teamsMap.get(Number(s.teamId));
                          tradedAwayPicks.push({
                            year: h.year,
                            rd: s.rd,
                            toAbbr: destTeam?.abbreviation || s.team
                          });
                        }
                      });
                    });

                    const totalCapitalValue = ownedPicks.reduce((sum, p) => sum + getDraftPickValue(p.pk), 0);

                    return (
                      <div key={team.team_id} className="bg-white border-2 border-black p-3 flex flex-col justify-between shadow-2xs">
                        <div>
                          <div className="flex items-center gap-2.5 border-b border-black/15 pb-2 mb-2">
                            {team.logo_url ? (
                              <img src={team.logo_url} alt={team.team_name} className="w-9 h-9 object-contain border border-black p-0.5 bg-[#fdfaf5] shrink-0" />
                            ) : (
                              <div className="w-9 h-9 bg-neutral-100 border border-black flex items-center justify-center font-mono font-black text-xs shrink-0">
                                {team.abbreviation}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="font-black text-xs uppercase truncate text-black">{team.team_name}</div>
                              <div className="text-[10px] font-mono text-slate-600 truncate">
                                {team.abbreviation} &bull; Coach: {team.coach_name || 'TBD'}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-0.5 shrink-0">
                              <span className="bg-black text-amber-300 font-mono text-[10px] font-black px-1.5 py-0.5">
                                {ownedPicks.length} Picks
                              </span>
                              <span
                                className="bg-amber-300 text-black border border-black font-mono text-[9px] font-black px-1.5 py-0"
                                title="Total draft capital value (Pick Value Chart)"
                              >
                                {totalCapitalValue} PTS
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1">
                            {ownedPicks.map((pk, idx) => (
                              <div
                                key={idx}
                                className={`px-2 py-1 text-[10px] font-mono font-bold border flex items-center justify-between ${
                                  pk.viaAbbr
                                    ? 'bg-amber-100 border-amber-600 text-amber-950 font-black'
                                    : 'bg-neutral-50 border-black/20 text-black'
                                }`}
                              >
                                <span>
                                  {pk.year} ({pk.badge}) &bull; Rd {pk.rd} (#{pk.pk})
                                </span>
                                <span className="flex items-center gap-1.5">
                                  <span className="text-[9px] font-black text-emerald-800" title="Pick value">
                                    {getDraftPickValue(pk.pk)} pts
                                  </span>
                                  {pk.viaAbbr ? (
                                    <span className="bg-black text-amber-300 px-1 py-0 text-[9px] uppercase">
                                      via {pk.viaAbbr}
                                    </span>
                                  ) : (
                                    <span className="text-[9px] text-slate-500 uppercase">Own</span>
                                  )}
                                </span>
                              </div>
                            ))}
                            {tradedAwayPicks.map((tp, idx) => (
                              <div
                                key={`tr-${idx}`}
                                className="px-2 py-0.5 text-[9.5px] font-mono text-red-800 bg-red-50/70 border border-red-200 flex items-center justify-between line-through opacity-80"
                              >
                                <span>{tp.year} &bull; Rd {tp.rd}</span>
                                <span className="no-underline font-bold">→ {tp.toAbbr}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Pick Slot Ownership & Traded Pick Reassignment Table */}
              <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-mono text-xs font-black uppercase tracking-wider">
                      {capBadge} Draft Slot Order &amp; Traded Pick Ownership ({capSlots.length} Slots)
                    </h3>
                    <p className="text-[10px] font-sans text-slate-600">
                      Rounds 1–{draftRoundsInput} use reverse standings (Worst → Best); Rounds {draftRoundsInput + 1}+ are Waiver rounds (Best → Worst). Use the Owner dropdown to assign any traded pick before uploading.
                    </p>
                  </div>
                </div>

                <div className="bg-white border-2 border-black overflow-x-auto max-h-[540px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[720px]">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-black text-white text-[10px] uppercase tracking-wider font-mono">
                        <th className="py-2.5 px-3 text-center">RD</th>
                        <th className="py-2.5 px-3 text-center">PICK</th>
                        <th className="py-2.5 px-3 text-center">VALUE</th>
                        <th className="py-2.5 px-3">ORIGINAL FRANCHISE (STANDINGS SEED)</th>
                        <th className="py-2.5 px-3">CURRENT PICK OWNER (ASSIGN TRADED PICK)</th>
                        <th className="py-2.5 px-3">COACH ON CLOCK</th>
                        <th className="py-2.5 px-3">CAPITAL STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {capSlots.map(slot => {
                        const origId = slot.origTeamId ?? slot.teamId ?? 0;
                        const origTeam = teamsMap.get(Number(origId));
                        const isTraded = Number(slot.teamId) !== Number(origId);
                        const isWaiver = slot.rd > draftRoundsInput;

                        return (
                          <tr key={slot.id} className={isTraded ? 'bg-amber-50/70 font-bold' : 'hover:bg-neutral-50'}>
                            <td className="py-2 px-3 text-center font-mono font-bold">Rd {slot.rd}</td>
                            <td className="py-2 px-3 text-center font-mono font-black">#{slot.pk}</td>
                            <td className="py-2 px-3 text-center font-mono font-black text-emerald-800">{getDraftPickValue(slot.pk)}</td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2">
                                {origTeam?.logo_url && <img src={origTeam.logo_url} className="w-5 h-5 object-contain" alt="" />}
                                <span className="font-bold uppercase text-slate-800">
                                  {origTeam?.team_name || slot.origTeamName} ({origTeam?.abbreviation || slot.origTeamAbbr})
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2">
                                {slot.logo && <img src={slot.logo} className="w-5 h-5 object-contain" alt="" />}
                                {!isWaiver ? (
                                  <select
                                    value={slot.teamId}
                                    onChange={(e) => {
                                      const newTeamId = Number(e.target.value);
                                      setPickOwnerOverrides(prev => ({
                                        ...prev,
                                        [`${capYear}-${slot.rd}-${origId}`]: newTeamId
                                      }));
                                    }}
                                    className={`border border-black px-2 py-1 text-xs font-black uppercase cursor-pointer ${
                                      isTraded ? 'bg-amber-200 text-black' : 'bg-white text-black'
                                    }`}
                                  >
                                    {activeFranchises.map(tf => (
                                      <option key={tf.team_id} value={tf.team_id}>
                                        {tf.team_name} ({tf.abbreviation})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="font-bold uppercase text-black">{slot.team}</span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                              {slot.coachName || 'TBD'}
                            </td>
                            <td className="py-2 px-3">
                              {isTraded ? (
                                <span className="bg-amber-300 text-black border border-black px-2 py-0.5 font-mono text-[10px] font-black uppercase">
                                  {slot.transaction}
                                </span>
                              ) : (
                                <span className="bg-neutral-100 text-slate-700 border border-black/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                                  {slot.transaction}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* TAB 2: PAST DRAFTS ARCHIVE (Strictly 1 Draft Viewport) */}
        {/* ========================================================================= */}
        {activeTab === 'past' && (
          <div className="space-y-6">
            
            {/* TOP HERO: Past Selector & Metrics on Left, Legend Hockey Card on Top Right */}
            <div className="grid grid-cols-12 gap-5 items-start">
              
              {/* LEFT: Toolbar & Class Metrics */}
              <div className="col-span-12 lg:col-span-8 space-y-4">
                
                {/* League & Season Selector Toolbar */}
                <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)] space-y-4">
                  <div>
                    <h3 className="text-xs font-mono font-black uppercase tracking-wider text-slate-700 mb-2">
                      1. Select League Tier:
                    </h3>

                    {/* League Filter Buttons */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => handlePastLeagueChange('ALL')}
                        className={`px-3 py-1.5 text-xs font-black uppercase border-2 border-black transition-all cursor-pointer ${
                          pastLeagueType === 'ALL'
                            ? 'bg-black text-white shadow-xs'
                            : 'bg-white text-black hover:bg-neutral-100'
                        }`}
                      >
                        All Leagues
                      </button>

                      {(['W', 'Q', 'O', 'V', 'G'] as const).map((type) => {
                        const conf = LEAGUE_LOGOS[type];
                        const isSelected = pastLeagueType === type;

                        return (
                          <button
                            key={type}
                            onClick={() => handlePastLeagueChange(type)}
                            className={`px-3 py-1 text-xs font-black uppercase border-2 flex items-center gap-1.5 transition-all h-9 cursor-pointer ${
                              isSelected
                                ? 'bg-yellow-100 border-black shadow-xs ring-1 ring-black text-black'
                                : 'bg-white border-black/40 opacity-75 hover:opacity-100 hover:border-black text-slate-800'
                            }`}
                            title={conf.name}
                          >
                            {conf.logoUrl ? (
                              <img
                                src={conf.logoUrl}
                                alt={conf.name}
                                className="h-5 w-auto max-w-[50px] object-contain"
                                onError={(e) => {
                                  if (conf.fallbackUrl && e.currentTarget.src !== conf.fallbackUrl) {
                                    e.currentTarget.src = conf.fallbackUrl;
                                  }
                                }}
                              />
                            ) : (
                              <span>{type}</span>
                            )}
                            <span className="text-[11px] font-bold">{conf.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Single Historical Draft Selector Dropdown & Search */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-black/20">
                    <div>
                      <label className="block text-[11px] font-black uppercase font-mono mb-1 text-slate-800">
                        2. Select Historical Draft (1 At A Time):
                      </label>
                      <select
                        value={pastLeagueId}
                        onChange={(e) => setPastLeagueId(e.target.value)}
                        className="w-full bg-yellow-100 border-2 border-black px-3 py-2 text-xs font-black uppercase focus:outline-none cursor-pointer shadow-xs ring-1 ring-black"
                      >
                        {availablePastSeasons.map((s) => (
                          <option key={s.leagueId} value={s.leagueId}>
                            {s.seasonBadge}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase font-mono mb-1 text-slate-800">
                        3. Search Inside {activePastSeasonMeta?.seasonBadge}:
                      </label>
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-neutral-400" />
                        <input
                          type="text"
                          value={pastSearchQuery}
                          onChange={(e) => setPastSearchQuery(e.target.value)}
                          placeholder="SEARCH PLAYER, FRANCHISE, COACH..."
                          className="w-full bg-white border-2 border-black pl-8 pr-3 py-1.5 text-xs font-bold uppercase focus:outline-none font-sans"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Historical Archive Stats Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#fdfaf5] border-2 border-black p-3 text-center shadow-xs">
                    <div className="text-[10px] font-mono uppercase font-bold text-slate-500">Class Selections</div>
                    <div className="text-xl font-black font-mono text-black">{pastDraftStats.count}</div>
                  </div>

                  <div className="bg-[#fdfaf5] border-2 border-black p-3 text-center shadow-xs">
                    <div className="text-[10px] font-mono uppercase font-bold text-slate-500">Average Class OVR</div>
                    <div className="text-xl font-black font-mono text-emerald-800">{pastDraftStats.avgOvr || '-'}</div>
                  </div>

                  <div className="bg-[#fdfaf5] border-2 border-black p-3 text-center shadow-xs">
                    <div className="text-[10px] font-mono uppercase font-bold text-slate-500">Top Rated Pick</div>
                    <div className="text-xs font-black uppercase truncate text-black">
                      {pastDraftStats.topPick?.player || 'N/A'} {pastDraftStats.topPick?.ovr ? `(${pastDraftStats.topPick.ovr})` : ''}
                    </div>
                  </div>

                  <div className="bg-[#fdfaf5] border-2 border-black p-3 text-center shadow-xs">
                    <div className="text-[10px] font-mono uppercase font-bold text-slate-500">Most Drafted Pos</div>
                    <div className="text-xl font-black font-mono text-blue-900">{pastDraftStats.topPosition}</div>
                  </div>
                </div>
              </div>

              {/* TOP RIGHT: LEGEND HOCKEY CARD SPOTLIGHT */}
              <div className="col-span-12 lg:col-span-4 flex flex-col items-center justify-center">
                <div className="w-full text-center mb-1.5">
                  <span className="font-mono text-[10px] font-black uppercase tracking-widest text-slate-600 bg-white px-2 py-0.5 border border-black inline-block">
                    ★ Past Legend Hockey Card ★
                  </span>
                </div>
                <HockeyCardSpotlight draftItem={podium} title="HISTORIC ROOKIE" />
              </div>
            </div>

            {/* Past Drafts Table */}
            <div className="bg-[#fdfaf5] border-2 border-black p-4 sm:p-5 shadow-[4px_4px_0px_rgba(0,0,0,1)]">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-mono text-xs font-black uppercase tracking-wider">
                  Historical Ledger &bull; {activePastSeasonMeta?.seasonBadge} ({pastDraftsData.length} Picks)
                </h3>
                <span className="text-[10px] text-slate-500 font-sans">
                  Click any legend to spotlight on their trading card
                </span>
              </div>

              <div className="bg-white border-2 border-black overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="bg-black text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">SEASON / DRAFT</th>
                      <th className="py-2.5 px-3">TEAM & COACH</th>
                      <th className="py-2.5 px-3 text-center">RD</th>
                      <th className="py-2.5 px-3 text-center">PK</th>
                      <th className="py-2.5 px-3">PLAYER</th>
                      <th className="py-2.5 px-3 text-center">POS</th>
                      <th className="py-2.5 px-3 text-center">OVR</th>
                      <th className="py-2.5 px-3">TRANSACTION</th>
                      <th className="py-2.5 px-3 text-center">CARD SPOTLIGHT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {pastDraftsData.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center italic text-gray-500 font-bold uppercase">
                          No past draft records found for {activePastSeasonMeta?.seasonBadge}.
                        </td>
                      </tr>
                    ) : (
                      pastDraftsData.map((d, i) => {
                        const isPodiumActive = podium?.player === d.player && podium?.pk === d.pk && podium?.leagueId === d.leagueId;

                        return (
                          <tr
                            key={`past-${d.leagueId}-${d.rd}-${d.pk}-${i}`}
                            onClick={() => {
                              setPodium(d);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className={`cursor-pointer hover:bg-yellow-50 transition-colors ${
                              isPodiumActive ? 'bg-yellow-100 font-bold ring-2 ring-inset ring-black' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-mono font-bold bg-neutral-100 text-black px-1.5 py-0.5 border border-black text-[10px] uppercase">
                                {d.seasonBadge}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 flex items-center gap-2 font-bold uppercase">
                              {d.logo && <img src={d.logo} className="w-5 h-5 object-contain" alt="" />}
                              <div>
                                <span className="text-black">{d.team}</span>
                                {d.coachName && (
                                  <span className="block text-[9.5px] text-slate-500 font-mono lowercase">
                                    coach: {d.coachName}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono">{d.rd}</td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold">#{d.pk}</td>
                            <td className="py-2.5 px-3 font-bold uppercase text-black">{d.player}</td>
                            <td className="py-2.5 px-3 text-center font-mono">
                              <span className="bg-neutral-100 text-black px-1.5 py-0.5 text-[10px] font-bold border border-black/20">
                                {d.pos || 'F'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold">
                              {d.ovr ?? '-'}
                            </td>
                            <td className="py-2.5 px-3 text-gray-600 font-sans text-[11px]">
                              {d.transaction || 'Original Selection'}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPodium(d);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="text-[10px] font-black uppercase bg-black text-white hover:bg-neutral-800 px-2 py-0.5 border border-black cursor-pointer flex items-center gap-1 mx-auto"
                              >
                                <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                                Card
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {activeTab === 'waivers' && (
          <div className="space-y-6 animate-fade-in">
            {/* Waivers Header & Controls */}
            <div className="bg-slate-900/60 border border-emerald-500/20 rounded-2xl p-6 backdrop-blur-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                      Post-Draft Waivers
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      {floorLeague === 'O' ? 'O League' : 'W League'} • Season {activeFloorSeasonMeta?.seasonBadge || floorLeagueId}
                    </span>
                  </div>
                  <h2 className="text-2xl font-display font-black uppercase tracking-tight text-white mt-1.5">
                    Waiver Wire &amp; Priority Order
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    All undrafted Rookies, Free Agents, and Released players remaining after the draft roll into Waivers. Claiming a player permanently adds them to that team&apos;s League Roster.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-950 border border-white/10 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setWaiverOrderMode('BEST_FIRST');
                        setWaiverPriorityOffset(0);
                        setSelectedWaiverTeamId(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${
                        waiverOrderMode === 'BEST_FIRST'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Best → Worst
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWaiverOrderMode('WORST_FIRST');
                        setWaiverPriorityOffset(0);
                        setSelectedWaiverTeamId(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${
                        waiverOrderMode === 'WORST_FIRST'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Worst → Best
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handlePassWaiverPriority}
                    disabled={waiverPriorityTeams.length === 0}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-black uppercase tracking-wider text-amber-300 transition-colors disabled:opacity-40"
                    title="Move the current #1 priority team to the back of the waiver line"
                  >
                    Pass #1 Priority →
                  </button>
                </div>
              </div>

              {waiverClaimTeam && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-mono font-black text-xs">
                      #{waiverClaimTeam.priorityRank} PRIORITY
                    </span>
                    {waiverClaimTeam.team.logo_url && (
                      <img
                        src={waiverClaimTeam.team.logo_url}
                        alt={waiverClaimTeam.team.abbreviation}
                        className="w-7 h-7 object-contain"
                      />
                    )}
                    <div>
                      <div className="text-sm font-black text-white">
                        Claiming For: {waiverClaimTeam.team.abbreviation}{' '}
                        <span className="text-slate-400 font-normal">({waiverClaimTeam.team.team_name})</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Coach: <span className="text-emerald-300 font-semibold">{waiverClaimTeam.team.coach_name || 'TBD'}</span> •
                        Roster: <span className="font-mono text-white">{waiverClaimTeam.totalCount}/10</span> (Open:{' '}
                        <span className="text-amber-300 font-mono">{waiverClaimTeam.openG}G</span> /{' '}
                        <span className="text-sky-300 font-mono">{waiverClaimTeam.openF}F</span> /{' '}
                        <span className="text-emerald-300 font-mono">{waiverClaimTeam.openD}D</span>)
                      </div>
                    </div>
                  </div>
                  {selectedWaiverTeamId && Number(selectedWaiverTeamId) !== Number(waiverPriorityTeams[0]?.team.team_id) && (
                    <button
                      type="button"
                      onClick={() => setSelectedWaiverTeamId(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-[11px] font-bold text-slate-300 hover:text-white"
                    >
                      Reset to #1 Priority
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2-Column Layout: Priority Ladder + Available Waiver Pool */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Left: Waiver Priority Ladder */}
              <div className="xl:col-span-4 bg-slate-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    Waiver Priority Order
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400">
                    {waiverPriorityTeams.length} Teams
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Click any team row to select them as the active claiming team, or leave on #1 Priority.
                </p>

                <div className="space-y-1.5 max-h-[640px] overflow-y-auto pr-1">
                  {waiverPriorityTeams.map((entry) => {
                    const isSelected = waiverClaimTeam && Number(waiverClaimTeam.team.team_id) === Number(entry.team.team_id);
                    const isTop = entry.priorityRank === 1;
                    return (
                      <button
                        key={entry.team.team_id}
                        type="button"
                        onClick={() => setSelectedWaiverTeamId(Number(entry.team.team_id))}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-400/50 shadow-sm'
                            : isTop
                            ? 'bg-slate-800/70 border-emerald-500/25 hover:border-emerald-400/40'
                            : 'bg-slate-950/60 border-white/5 hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-black text-xs shrink-0 ${
                              isTop
                                ? 'bg-emerald-500 text-slate-950'
                                : isSelected
                                ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {entry.priorityRank}
                          </span>
                          {entry.team.logo_url && (
                            <img
                              src={entry.team.logo_url}
                              alt={entry.team.abbreviation}
                              className="w-6 h-6 object-contain shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-black text-xs text-white">
                                {entry.team.abbreviation}
                              </span>
                              {isTop && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                                  On Clock
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {entry.team.coach_name || entry.team.team_name}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-[11px] font-mono font-bold text-white">
                            {entry.totalCount}/10
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            Open:{' '}
                            <span className={entry.openG > 0 ? 'text-amber-300' : 'text-slate-600'}>{entry.openG}G</span>{' '}
                            <span className={entry.openF > 0 ? 'text-sky-300' : 'text-slate-600'}>{entry.openF}F</span>{' '}
                            <span className={entry.openD > 0 ? 'text-emerald-300' : 'text-slate-600'}>{entry.openD}D</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Available Waiver Pool Table */}
              <div className="xl:col-span-8 bg-slate-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-white">
                      Available Waiver Players ({waiverAvailableRows.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Remaining Rookies, Free Agents, and Released Players after the draft
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={waiverSearch}
                        onChange={(e) => setWaiverSearch(e.target.value)}
                        placeholder="Search waiver pool..."
                        className="bg-slate-950 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/50 w-44"
                      />
                    </div>

                    <div className="inline-flex rounded-xl bg-slate-950 border border-white/10 p-0.5">
                      {(['ALL', 'DROPPED_FA', 'FREE_AGENT', 'ROOKIE'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setWaiverTypeFilter(t)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                            waiverTypeFilter === t
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {t === 'ALL' ? 'All' : t === 'DROPPED_FA' ? 'Drops' : t === 'FREE_AGENT' ? 'FA' : 'Rookies'}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex rounded-xl bg-slate-950 border border-white/10 p-0.5">
                      {['ALL', 'G', 'F', 'D'].map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setWaiverPosFilter(pos)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                            waiverPosFilter === pos
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[600px] overflow-y-auto rounded-xl border border-white/5">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-950 border-b border-white/10 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-2.5 px-3">
                          <button type="button" onClick={() => handleToggleWaiverSort('PLAYER')} className="hover:text-white">
                            Player {waiverSortCol === 'PLAYER' ? (waiverSortDir === 'asc' ? '▲' : '▼') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5">
                          <button type="button" onClick={() => handleToggleWaiverSort('TYPE')} className="hover:text-white">
                            Type {waiverSortCol === 'TYPE' ? (waiverSortDir === 'asc' ? '▲' : '▼') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 px-2 text-center">
                          <button type="button" onClick={() => handleToggleWaiverSort('POS')} className="hover:text-white">
                            Pos {waiverSortCol === 'POS' ? (waiverSortDir === 'asc' ? '▲' : '▼') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 px-2 text-center">
                          <button type="button" onClick={() => handleToggleWaiverSort('SH')} className="hover:text-white">
                            SH {waiverSortCol === 'SH' ? (waiverSortDir === 'asc' ? '▲' : '▼') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 px-2 text-center">
                          <button type="button" onClick={() => handleToggleWaiverSort('OVR')} className="hover:text-white">
                            OVR {waiverSortCol === 'OVR' ? (waiverSortDir === 'asc' ? '▲' : '▼') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-xs">
                      {waiverAvailableRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-500">
                            No available waiver players match the current filter.
                          </td>
                        </tr>
                      ) : (
                        waiverAvailableRows.slice(0, 250).map((p) => {
                          const isClaiming = claimingWaiverPlayerId === String(p.player_id);
                          return (
                            <tr key={`${p.player_id}-${p.player_name}`} className="hover:bg-white/[0.03] transition-colors">
                              <td className="py-2.5 px-3">
                                <div className="font-bold text-white">{p.player_name}</div>
                                <div className="text-[10px] text-slate-400">
                                  {p.orig_nhl_team || p.team_default || 'Free Agent'}
                                  {p.droppedFromTeam ? ` • Dropped by ${p.droppedFromTeam}` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                    p.isDroppedFa
                                      ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                      : p.isFreeAgent
                                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                      : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                                  }`}
                                >
                                  {p.isDroppedFa ? 'Dropped FA' : p.isFreeAgent ? 'Free Agent' : 'Rookie'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-200">{p.pos}</td>
                              <td className="py-2.5 px-2 text-center font-mono text-slate-400">{String(p.player_info?.SH || p.ratings?.SH || '-')}</td>
                              <td className="py-2.5 px-2 text-center">
                                <span className="px-2 py-0.5 rounded bg-slate-800 font-mono font-black text-emerald-300">
                                  {p.ovr}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  disabled={!waiverClaimTeam || isClaiming}
                                  onClick={() => handleWaiverClaim(p)}
                                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase tracking-wider transition-colors disabled:opacity-40"
                                >
                                  {isClaiming
                                    ? 'Claiming...'
                                    : waiverClaimTeam
                                    ? `Claim (${waiverClaimTeam.team.abbreviation})`
                                    : 'Claim'}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {waiverAvailableRows.length > 250 && (
                  <div className="mt-2 text-[11px] text-slate-500 text-right">
                    Showing top 250 of {waiverAvailableRows.length} available players — use search or filters to narrow down.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'futures' && (
          <ActiveRostersFuturesView
            initialLeagueType={floorLeague === 'O' ? 'O' : 'W'}
          />
        )}

      </div>
    </div>
  );
}