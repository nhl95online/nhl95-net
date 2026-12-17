"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useCoachAuth } from '@/lib/coach-auth';
import { getDraftPickValueOrEstimate, buildTradedPickOwnersMap, sortTeamsBestFirst } from '@/lib/draftPickValues';
import Link from 'next/link';
import { 
  ArrowLeftRight, Check, Copy, RotateCcw, AlertTriangle, ShieldCheck, 
  Sparkles, Scale, History, Flame, Trophy, Clock, Calendar, UserCheck, 
  Search, SlidersHorizontal, ArrowUpDown, Layers, Award, ChevronRight, X,
  TrendingUp, TrendingDown, Minus, ArrowUpRight, ArrowRight, ArrowLeft,
  CheckCircle2, Filter, BarChart3, RefreshCw, MessageSquare, Info, Shield, Users,
  Maximize2, Minimize2, List, Grid, Download, Globe, ChevronDown
} from 'lucide-react';

type TabView = 'simulator' | 'W' | 'O' | 'Q' | 'V' | 'ALL';

interface Team {
  team_id: number | string;
  team_name: string;
  abbreviation: string;
  logo_url: string;
  coach_id?: number | string;
  coach_name?: string;
  discord_mention?: string;
  league_id?: number | string;
}

const SUPABASE_PUBLIC_BASE = 'https://prdfunbzqsvqlyiwmuqp.supabase.co';

const COACH_DISCORD_ID_MAP: Record<string, string> = {
  'autobahn': '692039117499793469',
  'dasri': '882284979441258567',
  'jer_33': '241253413722128385',
  'jer 33': '241253413722128385',
  'krav1': '1211045587483623484',
  'krav': '1211045587483623484',
  'vancecookcobxin': '378302345894821909',
  'lhx': '873331397782294569',
  'moses bogart': '692183787509121046',
  'derek sutton': '932744327191490651',
  'gmds': '932744327191490651',
  'wolf': '694697891733831761',
  'highland wolf': '694697891733831761',
  'don don': '939897819681161296',
  'dondon': '939897819681161296',
  'marcusvickebc': '373576219129806859',
  'marcus vick ebc': '373576219129806859',
  'mattya': '918583918838546443',
  'matty a': '918583918838546443',
  'gaelicgopher': '691684263698890878',
  'gaelic gopher': '691684263698890878',
  'red': '1049531278531252224',
  'segathon': '144973906070077440',
  'unholy grail': '897864347764789290',
  'mnyoda84': '1009697012737921055',
  'mnyoda': '1009697012737921055',
  'adolf oliver nipples': '874726051790594051',
  'lloyd10xmas': '904808850681638923',
  'bclinton_666': '691747327261671534',
  'bclinton': '691747327261671534',
  'the villain ctj': '291228680825470978',
  'ctj': '291228680825470978',
  'marylandmike': '1042251245609549824',
  'maryland mike': '1042251245609549824',
  'pink elephants': '874999566200635393',
  'chalky': '628241421781958684',
  'sugar valley firebirds': '628241421781958684',
  'nathanmb': '802225742523531325',
  'shawnbell_': '694688440440193186',
  'shawnbell': '694688440440193186',
  'shawn bell': '694688440440193186',
  'puss': '582240735793774618',
  'ticklepuss': '582240735793774618',
  'ultramagnus': '869668599550332958',
  'newjerseykiller': '204681486484373505',
  'new jersey killer': '204681486484373505',
};

const TEAM_KEYWORD_META: Record<string, { coachName: string; discordId: string; logoUrl: string }> = {
  'AUTOBAHN': { coachName: 'Autobahn', discordId: '692039117499793469', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Autobahn%20Autobahn%20Logo.png` },
  'BARRIE': { coachName: 'Dasri', discordId: '882284979441258567', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Barrie%20Dolts%20Logo.png` },
  'BAYTOWN': { coachName: 'Jer 33', discordId: '241253413722128385', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Baytown%20Thunder%20Logo.png` },
  'BETTY FORD': { coachName: 'Krav', discordId: '1211045587483623484', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Betty%20Ford%20Clinic%20Logo.png` },
  'DEVIL HILL': { coachName: 'VanceCookCobxin', discordId: '378302345894821909', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Devin%20Hill%20Goblins%20Logo.png` },
  'DEVIN HILL': { coachName: 'VanceCookCobxin', discordId: '378302345894821909', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Devin%20Hill%20Goblins%20Logo.png` },
  'EASTER ISLAND': { coachName: 'Lhx', discordId: '873331397782294569', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Easter%20Island%20Stone%20Heads%20Logo.png` },
  'GRAND RIVER': { coachName: 'Moses Bogart', discordId: '692183787509121046', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Grand%20River%20Herons%20Logo.png` },
  'HAMILTON': { coachName: 'Derek Sutton', discordId: '932744327191490651', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/hamilton_mustangs.png` },
  'HIGHLAND': { coachName: 'Highland Wolf', discordId: '694697891733831761', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Highland%20Wolf%20Logo.png` },
  'INGLEWOOD': { coachName: 'Don Don', discordId: '939897819681161296', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Inglewood%20Monstars%20Logo%20S3.png` },
  'ITALY': { coachName: 'Marcus Vick EBC', discordId: '373576219129806859', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Italy%20EBC%20Logo%20S12.png` },
  'KAROLINA': { coachName: 'Matty A', discordId: '918583918838546443', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Karolina%20Kaos%20Logo.png` },
  'MINNESOTA': { coachName: 'Gaelic Gopher', discordId: '691684263698890878', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Minnesota%20Golden%20Gophers%20Logo.png` },
  'MARYHILL': { coachName: 'Red', discordId: '1049531278531252224', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Maryhill%20Alumni%20Logo.png` },
  'MINHATTRICK': { coachName: 'Segathon', discordId: '144973906070077440', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Minhattrick%20Swayzes%20Logo%20S13.png` },
  'NORTH BAY': { coachName: 'Unholy Grail', discordId: '897864347764789290', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/North%20Bay%20Knights%20Logo.png` },
  'ORANGE COUNTY': { coachName: 'MNYoda84', discordId: '1009697012737921055', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Orange%20County%20Weststars%20Logo.png` },
  'PITT': { coachName: 'Adolf Oliver Nipples', discordId: '874726051790594051', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Pitt%20Intramurals%20Logo.png` },
  'PROVIDENCE': { coachName: 'Lloyd10xmas', discordId: '904808850681638923', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Providence%20Sea%20Bass%20Logo.png` },
  'RICHFIELD': { coachName: 'bclinton', discordId: '691747327261671534', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Richfield%20Oracles%20Logo.png` },
  'ROCKFORD': { coachName: 'The Villain CTJ', discordId: '291228680825470978', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Rockford%20Villains%20Logo.png` },
  'SOUTH HILLS': { coachName: 'Maryland Mike', discordId: '1042251245609549824', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/South%20Hills%20Shindigaz%20Logo.png` },
  'SUMTER': { coachName: 'Pink Elephants', discordId: '874999566200635393', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Sumter%20Trash%20Logo.png` },
  'SUGAR VALLEY': { coachName: 'Chalky', discordId: '628241421781958684', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Sugar%20Valley%20Firebirds%20Logo%20S3.png` },
  'TAIPEI': { coachName: 'NathanMB', discordId: '802225742523531325', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Taipei%20Typhoons%20Logo.png` },
  'THUNDER BAY': { coachName: 'Shawn Bell', discordId: '694688440440193186', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Thunder%20Bay%20Pike%20Logo.png` },
  'TEGUCIGALPA': { coachName: 'Ticklepuss', discordId: '582240735793774618', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Tegucigalpa%20Ticklepuss%20Logo.png` },
  'VALHALLA': { coachName: 'UltraMagnus', discordId: '869668599550332958', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Valhalla%20Vikings%20Logo.png` },
  'WOODLYNNE': { coachName: 'NewJerseyKiller', discordId: '204681486484373505', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/teams/Woodlynne%20Rats%20Logo.png` },
  'BOSTON': { coachName: 'VanceCookCobxin', discordId: '378302345894821909', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/boston_bruins%201927.png` },
  'CHICAGO': { coachName: 'Don Don', discordId: '939897819681161296', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/chicago_black_hawks%201927.png` },
  'DETROIT': { coachName: 'Matty A', discordId: '918583918838546443', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/detroit_cougars%201927.png` },
  'MONTREAL': { coachName: 'UltraMagnus', discordId: '869668599550332958', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/montreal_canadiens%201927.png` },
  'NEW YORK': { coachName: 'The Villain CTJ', discordId: '291228680825470978', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/new_york_rangers%201927.png` },
  'TORONTO': { coachName: 'Derek Sutton', discordId: '932744327191490651', logoUrl: `${SUPABASE_PUBLIC_BASE}/storage/v1/object/public/nhl%20logo/toronto_maple_leafs%201927.png` },
};

function encodeDiscordLogoUrl(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    return encodeURI(decodeURI(trimmed)).replace(/\(/g, '%28').replace(/\)/g, '%29');
  } catch {
    return trimmed.replace(/ /g, '%20');
  }
}

function enrichTeamCoachAndLogo(
  rawTeam: {
    team_id: number | string;
    team_name?: string;
    abbreviation?: string;
    logo_url?: string;
    coach_id?: number | string;
    coach_name?: string;
    league_id?: number | string;
  },
  coachMap?: Map<number, { coach_name: string; discord_tag?: string }>
): Team {
  const rawName = String(rawTeam.team_name || `Team ${rawTeam.team_id}`).trim();
  const abbr = String(rawTeam.abbreviation || `TM${rawTeam.team_id}`).trim().toUpperCase();
  const upperName = `${rawName} ${abbr}`.toUpperCase();

  let matchedMeta: { coachName: string; discordId: string; logoUrl: string } | undefined;
  for (const [kw, meta] of Object.entries(TEAM_KEYWORD_META)) {
    if (upperName.includes(kw)) {
      matchedMeta = meta;
      break;
    }
  }

  const cId = Number(rawTeam.coach_id || 0);
  const dbCoach = cId && coachMap ? coachMap.get(cId) : undefined;
  const coachName =
    dbCoach?.coach_name ||
    (rawTeam.coach_name && rawTeam.coach_name !== 'Front Office' ? rawTeam.coach_name : '') ||
    matchedMeta?.coachName ||
    'Front Office';

  // Resolve Discord <@user_id> mention tag
  let discordMention = '';
  const candStrings = [dbCoach?.discord_tag, coachName];
  for (const c of candStrings) {
    if (!c) continue;
    const idMatch = String(c).match(/\b(\d{17,20})\b/);
    if (idMatch) {
      discordMention = `<@${idMatch[1]}>`;
      break;
    }
    const lower = String(c).toLowerCase().replace(/^@/, '').trim();
    if (COACH_DISCORD_ID_MAP[lower]) {
      discordMention = `<@${COACH_DISCORD_ID_MAP[lower]}>`;
      break;
    }
  }
  if (!discordMention && matchedMeta?.discordId) {
    discordMention = `<@${matchedMeta.discordId}>`;
  }
  if (!discordMention && coachName && coachName !== 'Front Office') {
    discordMention = `@${coachName}`;
  }

  const finalLogo = encodeDiscordLogoUrl(rawTeam.logo_url) || matchedMeta?.logoUrl || '';

  return {
    team_id: String(rawTeam.team_id),
    team_name: rawName,
    abbreviation: abbr,
    logo_url: finalLogo,
    coach_id: cId || undefined,
    coach_name: coachName,
    discord_mention: discordMention,
    league_id: rawTeam.league_id,
  };
}

interface PlayerAsset {
  id: string | number;
  name: string;
  pos: string;
  ovr: number;
  source_year?: number | string;
  team_id: number | string;
}

interface PickAsset {
  id: string;
  round: string;
  year: number | string;
  value: number;
  team_id: number | string;
  pickNumber?: number; // Overall pick # (from Draft Capital / standings order)
  origAbbr?: string; // Original team abbreviation if acquired via trade
}

// Round label -> round number (e.g. '1st' -> 1)
const ROUND_LABEL_TO_NUM: Record<string, number> = { '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5 };

// Current active leagues metadata configuration with exact official bucket logos
const CURRENT_LEAGUES_CONFIG = [
  { 
    id: 'W', 
    name: 'W League', 
    currentSeasonName: 'W19 (2014)', 
    seasonYear: 2014, 
    ratingSourceYear: 2014, // W19 (2014) ratings baseline
    seasonId: 41, 
    prefix: 'W', 
    futureDraftYears: [2015, 2016, 2017], 
    draftRounds: ['1st', '2nd'],
    accentColor: 'emerald',
    badgeText: 'Active Season',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/WN95HL.png',
    fallbackLogoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/WN95HL.png'
  },
  { 
    id: 'O', 
    name: 'Original 6', 
    currentSeasonName: 'O02 (1928)', 
    seasonYear: 1928, 
    ratingSourceYear: 1928, // O02 (1928) ratings baseline
    seasonId: 'O02', 
    prefix: 'O', 
    futureDraftYears: [1929, 1930, 1931], 
    draftRounds: ['1st', '2nd', '3rd'],
    accentColor: 'amber',
    badgeText: 'Classic Era',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png',
    fallbackLogoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png'
  },
  { 
    id: 'Q', 
    name: 'The Q', 
    currentSeasonName: 'Q19 (1998)', 
    seasonYear: 1998, 
    ratingSourceYear: 1997, // Prior season ratings baseline
    seasonId: 36, 
    prefix: 'Q', 
    futureDraftYears: [1999, 2000, 2001], 
    draftRounds: ['1st', '2nd'],
    accentColor: 'blue',
    badgeText: '90s Classic',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/TheQ.png',
    fallbackLogoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/TheQ.png'
  },
  { 
    id: 'V', 
    name: 'Vintage', 
    currentSeasonName: 'V01 (1917)', 
    seasonYear: 1917, 
    ratingSourceYear: 1916, // Prior season ratings baseline
    seasonId: 20, 
    prefix: 'V', 
    futureDraftYears: [1918, 1919, 1920], 
    draftRounds: ['1st', '2nd'],
    accentColor: 'purple',
    badgeText: 'Pioneer Era',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Vintage.png',
    fallbackLogoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/Vintage.png'
  }
];

export default function TradesPage() {
  // Main Top-Level Tab State
  const [activeTab, setActiveTab] = useState<TabView>('simulator');

  // Simulator Specific League Scope State (Defaults to W League)
  const [simLeague, setSimLeague] = useState<'W' | 'O' | 'Q' | 'V'>('W');

  // Active Config for the selected league scope
  const activeSimConfig = useMemo(() => {
    return CURRENT_LEAGUES_CONFIG.find(c => c.id === simLeague) || CURRENT_LEAGUES_CONFIG[0];
  }, [simLeague]);

  // Filtered Teams in the Selected Simulator League
  const [leagueTeams, setLeagueTeams] = useState<Team[]>([]);
  const [loadingLeagueTeams, setLoadingLeagueTeams] = useState(true);

  // Selected Teams in Simulator
  const [teamAId, setTeamAId] = useState<string>('');
  const [teamBId, setTeamBId] = useState<string>('');
  const [teamARoster, setTeamARoster] = useState<PlayerAsset[]>([]);
  const [teamBRoster, setTeamBRoster] = useState<PlayerAsset[]>([]);
  const [teamAPicks, setTeamAPicks] = useState<PickAsset[]>([]);
  const [teamBPicks, setTeamBPicks] = useState<PickAsset[]>([]);

  // Roster Filter / Search per Workbench
  const [posFilterA, setPosFilterA] = useState<'ALL' | 'F' | 'D' | 'G'>('ALL');
  const [posFilterB, setPosFilterB] = useState<'ALL' | 'F' | 'D' | 'G'>('ALL');
  const [searchRosterA, setSearchRosterA] = useState('');
  const [searchRosterB, setSearchRosterB] = useState('');

  // Selected Assets in Simulator
  const [teamASendingPlayers, setTeamASendingPlayers] = useState<PlayerAsset[]>([]);
  const [teamASendingPicks, setTeamASendingPicks] = useState<PickAsset[]>([]);
  const [teamBSendingPlayers, setTeamBSendingPlayers] = useState<PlayerAsset[]>([]);
  const [teamBSendingPicks, setTeamBSendingPicks] = useState<PickAsset[]>([]);

  const { isLoggedIn, currentCoach, openLoginModal } = useCoachAuth();
  const [copied, setCopied] = useState(false);
  const [isConfirmingTrade, setIsConfirmingTrade] = useState(false);
  const [confirmTradeBanner, setConfirmTradeBanner] = useState<string | null>(null);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [tradeBurst, setTradeBurst] = useState(false);
  const [pulseSide, setPulseSide] = useState<'A' | 'B' | null>(null);

  const playTradeSfx = (kind: 'add' | 'remove' | 'reset' | 'confirm' | 'blockbuster') => {
    if (!sfxEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.06) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(vol, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      };
      if (kind === 'add') {
        tone(523.25, 0, 0.07, 'square', 0.05);
        tone(659.25, 0.05, 0.09, 'square', 0.05);
      } else if (kind === 'remove') {
        tone(392, 0, 0.06, 'triangle', 0.05);
        tone(293.66, 0.05, 0.08, 'triangle', 0.05);
      } else if (kind === 'reset') {
        tone(440, 0, 0.05, 'sawtooth', 0.04);
        tone(220, 0.05, 0.1, 'sawtooth', 0.04);
      } else if (kind === 'blockbuster') {
        tone(261.63, 0, 0.12, 'sawtooth', 0.05);
        tone(329.63, 0.08, 0.12, 'sawtooth', 0.05);
        tone(392.0, 0.16, 0.2, 'sawtooth', 0.06);
      } else if (kind === 'confirm') {
        tone(523.25, 0, 0.09, 'square', 0.06);
        tone(659.25, 0.08, 0.09, 'square', 0.06);
        tone(783.99, 0.16, 0.09, 'square', 0.06);
        tone(1046.5, 0.24, 0.25, 'square', 0.07);
      }
      setTimeout(() => ctx.close().catch(() => {}), 700);
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  };

  const triggerBurst = () => {
    setTradeBurst(true);
    setTimeout(() => setTradeBurst(false), 2200);
  };

  // Archive / History State
  const [seasons, setSeasons] = useState<any[]>([]);
  const [leaguesRulesById, setLeaguesRulesById] = useState<Record<number, any>>({});
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [selectedSeasonFilter, setSelectedSeasonFilter] = useState<string>('CURRENT');
  const [selectedFranchiseFilter, setSelectedFranchiseFilter] = useState<string>('ALL');
  const [ledgerSortOrder, setLedgerSortOrder] = useState<'NEWEST' | 'BIGGEST' | 'LOPSIDED'>('NEWEST');
  const [trades, setTrades] = useState<any[]>([]);
  const [standingsRows, setStandingsRows] = useState<any[]>([]);
  const [allDrafts, setAllDrafts] = useState<any[]>([]);
  const [teamMetadata, setTeamMetadata] = useState<Record<string, any>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingArchive, setLoadingArchive] = useState<boolean>(true);

  // Helper: extract OVR rating from ratings column in league_player_database
  const parsePlayerOvr = (ratings: any): number => {
    if (!ratings) return 75;
    try {
      const r = typeof ratings === 'string' ? JSON.parse(ratings) : ratings;
      const candidates = [
        r?.Ovr,
        r?.OVR,
        r?.OVERALL,
        r?.overall,
        r?.Overall,
        r?.ovr
      ];
      for (const numCandidate of candidates) {
        const num = Number(numCandidate);
        if (!isNaN(num) && num > 0) return num;
      }
      return 75;
    } catch {
      return 75;
    }
  };

  // Helper: extract source_year from player_info column in league_player_database
  const parseSourceYear = (player_info: any): number | null => {
    if (!player_info) return null;
    try {
      const info = typeof player_info === 'string' ? JSON.parse(player_info) : player_info;
      const y = Number(info?.source_year ?? info?.SourceYear ?? info?.year ?? info?.Year);
      return (!isNaN(y) && y > 0) ? y : null;
    } catch {
      return null;
    }
  };

  // 1. Initial Load for Seasons, Global Metadata, Historical Trades & Drafts
  useEffect(() => {
    async function initGlobalData() {
      setLoadingArchive(true);
      try {
        const [seasonRes, teamsRes, coachesRes, tradesRes, draftsRes, standingsRes, leaguesRulesRes] = await Promise.all([
          supabase.from('league_seasons').select('league_id, season_name').order('league_id', { ascending: false }),
          supabase.from('league_teams').select('*').range(0, 4999),
          supabase.from('league_coaches').select('*').range(0, 999),
          supabase.from('league_trades').select('*').order('trade id', { ascending: false }).range(0, 4999),
          supabase.from('league_drafts').select(`
            round, pick_number, year, transaction_type, league_id,
            league_player_database (player_id, player_name, pos, ratings, player_info),
            league_teams (team_id, team_name, abbreviation, logo_url)
          `).range(0, 4999),
          supabase.from('league_standings').select('team_id, season_id, pts, w, gd, gf').range(0, 4999),
          supabase.from('leagues').select('league_id, rules_json').in('league_id', [39, 40, 41, 54])
        ]);

        const rulesMap: Record<number, any> = {};
        (leaguesRulesRes.data || []).forEach((lr: any) => {
          const lid = Number(lr.league_id);
          if (!lid || !lr.rules_json) return;
          try {
            rulesMap[lid] = typeof lr.rules_json === 'string' ? JSON.parse(lr.rules_json) : lr.rules_json;
          } catch {}
        });
        setLeaguesRulesById(rulesMap);

        const coachMap = new Map<number, { coach_name: string; discord_tag?: string }>();
        (coachesRes.data || []).forEach((c: any) => {
          const cid = Number(c.coach_id ?? c.id ?? 0);
          if (cid > 0) {
            coachMap.set(cid, {
              coach_name: String(c.coach_name ?? c.name ?? `Coach #${cid}`).trim(),
              discord_tag: c.discord_handle ?? c.discord_tag ?? c.discord ?? undefined,
            });
          }
        });

        const loadedSeasons = seasonRes.data || [];
        setSeasons(loadedSeasons);

        const loadedTeams = (teamsRes.data || []).map((t: any) =>
          enrichTeamCoachAndLogo(
            {
              team_id: t.team_id,
              team_name: t.team_name,
              abbreviation: t.abbreviation,
              logo_url: t.logo_url,
              coach_id: t.coach_id,
              coach_name: t.coach_name,
              league_id: t.league_id,
            },
            coachMap
          )
        );
        setAllTeams(loadedTeams);

        // Metadata Map for Historical Archive display
        const tMap: Record<string, any> = {};
        loadedTeams.forEach((t: Team) => {
          const abbr = String(t.abbreviation || '').trim().toUpperCase();
          tMap[abbr] = {
            name: t.team_name,
            abbr: t.abbreviation,
            logo: t.logo_url,
            coach: t.coach_name,
            discordMention: t.discord_mention,
          };
        });
        setTeamMetadata(tMap);

        setTrades(tradesRes.data || []);
        setAllDrafts(draftsRes.data || []);
        setStandingsRows(standingsRes.data || []);
      } catch (err) {
        console.error("Global Init Error:", err);
      } finally {
        setLoadingArchive(false);
      }
    }
    initGlobalData();
  }, []);

  const tradedPickOwnersByAbbr = useMemo(() => buildTradedPickOwnersMap(trades), [trades]);

  // 2. Draft Pick Generator: strictly future seasons ONLY, synced with standings draft order & confirmed trades
  const generateLeagueDraftPicks = (tId: string, leagueType: 'W' | 'O' | 'Q' | 'V'): PickAsset[] => {
    const config = CURRENT_LEAGUES_CONFIG.find(c => c.id === leagueType);
    const futureYears = config?.futureDraftYears || [2015, 2016, 2017];
    const rounds = config?.draftRounds || ['1st', '2nd'];

    const targetTeam = leagueTeams.find(t => String(t.team_id) === String(tId));
    const targetAbbr = String(targetTeam?.abbreviation || '').trim().toUpperCase();
    const teamIds = leagueTeams.map(t => Number(t.team_id)).filter(n => Number.isFinite(n) && n > 0);
    const abbrByTeamId = new Map<number, string>();
    leagueTeams.forEach(t => {
      abbrByTeamId.set(Number(t.team_id), String(t.abbreviation || '').trim().toUpperCase());
    });

    // Determine standings order (worst record first -> #1 overall)
    const targetSeasonIdNum = typeof config?.seasonId === 'number' ? config.seasonId : undefined;
    const hasPlayed = (rows: any[]) => rows.some(s => (Number(s.pts) || 0) > 0 || (Number(s.w) || 0) > 0);
    let seasonStandings = targetSeasonIdNum
      ? standingsRows.filter(s => Number(s.season_id) === targetSeasonIdNum)
      : [];
    if (!hasPlayed(seasonStandings)) {
      const teamIdSet = new Set(teamIds);
      const matchingSeasonIds = Array.from(
        new Set(
          standingsRows
            .filter(s => teamIdSet.has(Number(s.team_id)) && ((Number(s.pts) || 0) > 0 || (Number(s.w) || 0) > 0))
            .map(s => Number(s.season_id))
        )
      ).sort((a, b) => b - a);
      if (matchingSeasonIds.length > 0) {
        seasonStandings = standingsRows.filter(s => Number(s.season_id) === matchingSeasonIds[0]);
      }
    }

    const standingByTeam = new Map<number, any>(seasonStandings.map((s: any) => [Number(s.team_id), s]));
    const bestFirst = sortTeamsBestFirst(teamIds, standingByTeam);
    const worstFirst = [...bestFirst].reverse();
    const teamsCount = worstFirst.length;

    const generated: PickAsset[] = [];
    futureYears.forEach((yr) => {
      rounds.forEach((rd) => {
        const rdNum = ROUND_LABEL_TO_NUM[rd] || 1;
        if (teamsCount > 0 && targetAbbr) {
          worstFirst.forEach((origTeamId, idx) => {
            const origAbbr = abbrByTeamId.get(origTeamId) || '';
            if (!origAbbr) return;
            const tradeMatch = tradedPickOwnersByAbbr.get(`${yr}-${rdNum}-${origAbbr}`);
            const currentOwnerAbbr = tradeMatch ? tradeMatch.currentOwnerAbbr : origAbbr;
            if (currentOwnerAbbr !== targetAbbr) return;

            const pickNumber = (rdNum - 1) * teamsCount + (idx + 1);
            generated.push({
              id: `${tId}-pick-${yr}-${rd}-${origAbbr}`,
              round: rd,
              year: yr,
              value: getDraftPickValueOrEstimate(pickNumber, rdNum),
              team_id: tId,
              pickNumber,
              origAbbr: origAbbr !== targetAbbr ? origAbbr : undefined
            });
          });
        } else {
          // Fallback if teams/standings not yet loaded
          const ownedRows = (allDrafts || []).filter((d: any) => {
            const ownerId = d.league_teams?.team_id ?? d.team_id;
            return (
              Number(d.year) === Number(yr) &&
              Number(d.round) === rdNum &&
              String(ownerId) === String(tId) &&
              !d.league_player_database?.player_name
            );
          });
          const ownRow =
            ownedRows.find((d: any) => !/via|from/i.test(String(d.transaction_type || ''))) || ownedRows[0];
          const pickNumber = ownRow?.pick_number ? Number(ownRow.pick_number) : undefined;
          generated.push({
            id: `${tId}-pick-${yr}-${rd}`,
            round: rd,
            year: yr,
            value: getDraftPickValueOrEstimate(pickNumber, rdNum),
            team_id: tId,
            pickNumber
          });
        }
      });
    });

    return generated;
  };

  // 3. Fetch ONLY teams actively playing in the selected simulator league/season
  useEffect(() => {
    async function loadTeamsForSelectedLeague() {
      setLoadingLeagueTeams(true);
      const matchedConfig = CURRENT_LEAGUES_CONFIG.find(c => c.id === simLeague);
      const targetSeasonId = matchedConfig?.seasonId;

      try {
        const { data: coachesData } = await supabase.from('league_coaches').select('*');
        const coachMap = new Map<number, { coach_name: string; discord_tag?: string }>();
        (coachesData || []).forEach((c: any) => {
          const cid = Number(c.coach_id ?? c.id ?? 0);
          if (cid > 0) {
            coachMap.set(cid, {
              coach_name: String(c.coach_name ?? c.name ?? `Coach #${cid}`).trim(),
              discord_tag: c.discord_handle ?? c.discord_tag ?? c.discord ?? undefined,
            });
          }
        });

        let teamsList: Team[] = [];

        // Special handling for Original 6 (O01) if not loaded in DB yet: Fallback to classic O6 franchises
        if (simLeague === 'O') {
          const { data: allTeamsData } = await supabase
            .from('league_teams')
            .select('*');

          const originalSixNames = ['Bruins', 'Blackhawks', 'Black Hawks', 'Red Wings', 'Canadiens', 'Rangers', 'Maple Leafs'];
          const o6Teams = (allTeamsData || []).filter((t: any) => {
            const name = (t.team_name || '').toUpperCase();
            return originalSixNames.some(o6 => name.includes(o6.toUpperCase())) || name.startsWith('O ') || t.league_id === 1 || t.league_id === 39;
          });

          if (o6Teams.length > 0) {
            const seen = new Set<string>();
            o6Teams.forEach((t: any) => {
              const baseName = t.team_name.split(' ').pop();
              if (!seen.has(baseName)) {
                seen.add(baseName);
                teamsList.push(
                  enrichTeamCoachAndLogo(
                    {
                      team_id: String(t.team_id),
                      team_name: t.team_name,
                      abbreviation: t.abbreviation || 'O6',
                      logo_url: t.logo_url || '',
                      coach_id: t.coach_id,
                      coach_name: t.coach_name,
                      league_id: 'O02',
                    },
                    coachMap
                  )
                );
              }
            });
          }
        } else {
          // Standard query for W, Q, V from league_standings
          if (targetSeasonId !== undefined && typeof targetSeasonId === 'number') {
            const { data: standingsData } = await supabase
              .from('league_standings')
              .select(`
                team_id,
                season_id,
                league_teams (*)
              `)
              .eq('season_id', targetSeasonId);

            if (standingsData && standingsData.length > 0) {
              const seen = new Set<string>();
              standingsData.forEach((row: any) => {
                const t = Array.isArray(row.league_teams) ? row.league_teams[0] : row.league_teams;
                if (t && !seen.has(String(t.team_id))) {
                  seen.add(String(t.team_id));
                  teamsList.push(
                    enrichTeamCoachAndLogo(
                      {
                        team_id: String(t.team_id),
                        team_name: t.team_name || `Team ${t.team_id}`,
                        abbreviation: t.abbreviation || `TM${t.team_id}`,
                        logo_url: t.logo_url || '',
                        coach_id: t.coach_id,
                        coach_name: t.coach_name,
                        league_id: targetSeasonId,
                      },
                      coachMap
                    )
                  );
                }
              });
            }
          }

          // Also merge any teams in league_teams for this season (and upcoming W19 expansion teams when on W18)
          if (typeof targetSeasonId === 'number') {
            const effectiveLid = targetSeasonId === 38 ? 40 : targetSeasonId;
            const leagueIdsToMerge = effectiveLid === 40 ? [40, 41] : [effectiveLid];
            const { data: directTeams } = await supabase
              .from('league_teams')
              .select('*')
              .in('league_id', leagueIdsToMerge)
              .order('league_id', { ascending: true });

            if (directTeams && directTeams.length > 0) {
              const seenIds = new Set(teamsList.map((t) => String(t.team_id)));
              const seenAbbrs = new Set(
                teamsList.map((t) => String(t.abbreviation || '').trim().toUpperCase()).filter(Boolean)
              );
              directTeams.forEach((t: any) => {
                const tid = String(t.team_id);
                const abbr = String(t.abbreviation || '').trim().toUpperCase();
                if (seenIds.has(tid) || (abbr && seenAbbrs.has(abbr))) return;
                seenIds.add(tid);
                if (abbr) seenAbbrs.add(abbr);
                teamsList.push(
                  enrichTeamCoachAndLogo(
                    {
                      team_id: tid,
                      team_name: t.team_name || `Team ${t.team_id}`,
                      abbreviation: t.abbreviation || `TM${t.team_id}`,
                      logo_url: t.logo_url || '',
                      coach_id: t.coach_id,
                      coach_name: t.coach_name,
                      league_id: t.league_id,
                    },
                    coachMap
                  )
                );
              });
            }
          }
        }

        // Sort alphabetically
        teamsList.sort((a, b) => a.team_name.localeCompare(b.team_name));
        setLeagueTeams(teamsList);

        // Assign default Team A and Team B from the filtered league teams
        if (teamsList.length >= 2) {
          setTeamAId(String(teamsList[0].team_id));
          setTeamBId(String(teamsList[1].team_id));
        } else if (teamsList.length === 1) {
          setTeamAId(String(teamsList[0].team_id));
          setTeamBId('');
        } else {
          setTeamAId('');
          setTeamBId('');
        }

        handleResetTrade();
      } catch (err) {
        console.error("Error loading league teams:", err);
      } finally {
        setLoadingLeagueTeams(false);
      }
    }

    loadTeamsForSelectedLeague();
  }, [simLeague]);

  // 4. Targeted Real-Time Roster & OVR Resolution for Selected Teams (Prior Season Baseline)
  useEffect(() => {
    async function loadTeamRosterWithDatabaseOvr(
      tId: string,
      setRoster: (p: PlayerAsset[]) => void,
      setPicks: (pk: PickAsset[]) => void
    ) {
      if (!tId) {
        setRoster([]);
        setPicks([]);
        return;
      }

      // Generate strictly the 3 future seasons of draft picks based on league rules
      const picks = generateLeagueDraftPicks(tId, simLeague);
      setPicks(picks);

      const matchedConfig = CURRENT_LEAGUES_CONFIG.find(c => c.id === simLeague);
      // Prior season ratings baseline (e.g. 2012 for 2013 season, 1926 for 1927, 1997 for 1998, 1916 for 1917)
      const targetPriorRatingYear = matchedConfig?.ratingSourceYear || 2014;
      const targetSeasonYear = matchedConfig?.seasonYear || 2014;
      const matchedTeam = leagueTeams.find(t => String(t.team_id) === String(tId));
      const teamName = matchedTeam?.team_name || '';
      const abbr = matchedTeam?.abbreviation || '';

      try {
        // STEP 1: Query league_rosters to see who is on this team's roster
        let rosterQuery = supabase
          .from('league_rosters')
          .select('*')
          .eq('team_id', Number(tId));

        if (typeof matchedConfig?.seasonId === 'number') {
          rosterQuery = rosterQuery.eq('league_id', matchedConfig.seasonId);
        }

        let { data: rosterRows } = await rosterQuery;

        if (!rosterRows || rosterRows.length === 0) {
          const { data: generalRoster } = await supabase
            .from('league_rosters')
            .select('*')
            .eq('team_id', Number(tId));
          if (generalRoster && generalRoster.length > 0) {
            rosterRows = generalRoster;
          }
        }

        // Sync with League Rosters confirmed_rosters, free_agents, league_drafts, and league_trades
        const teamAbbrUpper = String(abbr || '').trim().toUpperCase();
        const normPlayer = (s: string) =>
          String(s || '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');

        const checkLeagueIds = simLeague === 'W' ? [40, 41] : simLeague === 'O' ? [39, 54] : [];
        let confirmedOverride: { players: Array<{ playerName: string; pos: string }>; updated_at?: string } | null = null;
        const droppedFaNorms = new Set<string>();
        checkLeagueIds.forEach((lid) => {
          const rObj = leaguesRulesById[lid];
          if (!rObj) return;
          const cr = rObj?.confirmed_rosters?.[teamAbbrUpper];
          if (cr && Array.isArray(cr.players)) {
            if (!confirmedOverride || String(cr.updated_at || '') >= String(confirmedOverride.updated_at || '')) {
              confirmedOverride = cr;
            }
          }
          if (Array.isArray(rObj?.free_agents)) {
            rObj.free_agents.forEach((fa: any) => {
              const fn = normPlayer(String(fa?.playerName || ''));
              if (fn) droppedFaNorms.add(fn);
            });
          }
        });

        let workingRows: any[] = confirmedOverride
          ? (confirmedOverride as { players: Array<{ playerName: string; pos: string }> }).players.map(
              (p, idx) => ({
                roster_id: `confirmed-${teamAbbrUpper}-${idx}`,
                player_name: p.playerName,
                pos: p.pos || 'F',
              })
            )
          : [...(rosterRows || [])].filter((r) => !droppedFaNorms.has(normPlayer(r.player_name)));

        if (!confirmedOverride && teamAbbrUpper && trades && trades.length > 0) {
          const parseTradeSidePlayers = (tradeStr: string): Array<{ pos: string; name: string }> => {
            if (!tradeStr) return [];
            return tradeStr
              .split(',')
              .map((part) => part.trim())
              .filter((part) => part && !/rdpk|pick|round|\b\d{4}\b/i.test(part))
              .map((part) => {
                const m = part.match(/^(F|D|G|LW|RW|C|LD|RD)\s+(.+)$/i);
                if (m) {
                  const pRaw = m[1].toUpperCase();
                  const pos = pRaw === 'G' ? 'G' : pRaw.includes('D') ? 'D' : 'F';
                  return { pos, name: m[2].trim() };
                }
                return { pos: 'F', name: part };
              });
          };

          const sortedTrades = [...trades].sort(
            (a, b) => Number(a['trade id'] || 0) - Number(b['trade id'] || 0)
          );

          sortedTrades.forEach((tr: any) => {
            const lg = String(tr.lg || '').trim().toUpperCase();
            if (simLeague === 'W' && !/^W(?:1[89]|2\d)/i.test(lg)) return;
            if (simLeague === 'O' && !/^O0?[12345]/i.test(lg)) return;
            if (simLeague === 'Q' && !/^Q(?:19|2\d)/i.test(lg)) return;
            if (simLeague === 'V' && !/^V0?[123]/i.test(lg)) return;

            const tA = String(tr.team || '').trim().toUpperCase();
            const tB = String(tr.team_1 || '').trim().toUpperCase();
            if (tA !== teamAbbrUpper && tB !== teamAbbrUpper) return;

            const sentStr = tA === teamAbbrUpper ? tr.trade : tr.trade_1;
            const recStr = tA === teamAbbrUpper ? tr.trade_1 : tr.trade;

            const sentPlayers = parseTradeSidePlayers(sentStr);
            const recPlayers = parseTradeSidePlayers(recStr);

            sentPlayers.forEach((sp) => {
              const target = normPlayer(sp.name);
              const idx = workingRows.findIndex(
                (r) => normPlayer(r.player_name) === target
              );
              if (idx !== -1) {
                workingRows.splice(idx, 1);
              }
            });

            recPlayers.forEach((rp) => {
              const target = normPlayer(rp.name);
              if (droppedFaNorms.has(target)) return;
              const exists = workingRows.some((r) => normPlayer(r.player_name) === target);
              if (!exists) {
                workingRows.push({
                  roster_id: `trade-${tr['trade id'] || 'x'}-${target}`,
                  player_name: rp.name,
                  pos: rp.pos,
                });
              }
            });
          });
        }

        // Also include drafted players from allDrafts for upcoming/active drafts (e.g. W19 41, O02 54)
        if (teamAbbrUpper && allDrafts && allDrafts.length > 0) {
          allDrafts.forEach((d: any) => {
            const lid = Number(d.league_id);
            if (simLeague === 'W' && lid < 41) return;
            if (simLeague === 'O' && lid !== 54 && !(lid >= 54 && lid <= 60)) return;
            const dTeamAbbr = String(d.league_teams?.abbreviation || '').trim().toUpperCase();
            if (dTeamAbbr !== teamAbbrUpper) return;
            const dName = String(d.league_player_database?.player_name || '').trim();
            if (!dName || dName === '--') return;
            const target = normPlayer(dName);
            if (droppedFaNorms.has(target)) return;
            if (!workingRows.some((r) => normPlayer(r.player_name) === target)) {
              workingRows.push({
                roster_id: `draft-${lid}-${d.pick_number || target}`,
                player_name: dName,
                pos: d.league_player_database?.pos || 'F',
              });
            }
          });
        }

        // If roster rows exist, do a targeted query into league_player_database for these players
        if (workingRows.length > 0) {
          const playerNames = workingRows
            .map((r: any) => String(r.player_name || '').trim())
            .filter(Boolean);

          // Real-time query to league_player_database for these exact players
          const { data: dbPlayers } = await supabase
            .from('league_player_database')
            .select('*')
            .in('player_name', playerNames);

          const finalRoster: PlayerAsset[] = workingRows.map((r: any) => {
            const pName = String(r.player_name || '').trim();
            const pNameLower = pName.toLowerCase();

            // Find matching entries in league_player_database
            const matches = (dbPlayers || []).filter(
              (p: any) => String(p.player_name || '').trim().toLowerCase() === pNameLower
            );

            // PRIORITY 1: Exact match for the prior season year (e.g. 2012 for 2013, 1926 for 1927, etc.)
            let matchedDbEntry = matches.find((p: any) => parseSourceYear(p.player_info) === targetPriorRatingYear);

            // PRIORITY 2: Match for current season year if prior year isn't present
            if (!matchedDbEntry) {
              matchedDbEntry = matches.find((p: any) => parseSourceYear(p.player_info) === targetSeasonYear);
            }

            // PRIORITY 3: Match closest available prior season
            if (!matchedDbEntry && matches.length > 0) {
              const sortedByYear = [...matches].sort((a, b) => {
                const yA = parseSourceYear(a.player_info) || 0;
                const yB = parseSourceYear(b.player_info) || 0;
                return Math.abs(yA - targetPriorRatingYear) - Math.abs(yB - targetPriorRatingYear);
              });
              matchedDbEntry = sortedByYear[0];
            }

            let ovr = 75;
            let srcYr: number | string | undefined = targetPriorRatingYear;

            if (matchedDbEntry) {
              ovr = parsePlayerOvr(matchedDbEntry.ratings);
              srcYr = parseSourceYear(matchedDbEntry.player_info) || targetPriorRatingYear;
            } else if (Number(r.overall) > 0) {
              ovr = Number(r.overall);
            }

            return {
              id: r.roster_id || r.player_id || pName,
              name: pName,
              pos: r.pos || matchedDbEntry?.pos || 'F',
              ovr: ovr,
              source_year: srcYr,
              team_id: tId
            };
          });

          finalRoster.sort((a, b) => b.ovr - a.ovr);
          setRoster(finalRoster);
        } else {
          // Fallback: If league_rosters has no rows for this team, query league_player_database by team franchise keyword
          const franchiseKeyword = teamName.split(' ').pop() || abbr;

          const { data: fallbackPlayers } = await supabase
            .from('league_player_database')
            .select('player_id, player_name, pos, team_default, player_info, ratings')
            .or(`team_default.ilike.%${franchiseKeyword}%,team_default.ilike.%${abbr}%`)
            .limit(30);

          if (fallbackPlayers && fallbackPlayers.length > 0) {
            const fallbackList: PlayerAsset[] = fallbackPlayers.map((p: any) => {
              const pName = String(p.player_name || '').trim();
              const srcYr = parseSourceYear(p.player_info) || targetPriorRatingYear;
              const ovr = parsePlayerOvr(p.ratings);

              return {
                id: p.player_id || pName,
                name: pName,
                pos: p.pos || 'F',
                ovr: ovr,
                source_year: srcYr,
                team_id: tId
              };
            });

            fallbackList.sort((a, b) => b.ovr - a.ovr);
            setRoster(fallbackList);
          } else {
            setRoster([]);
          }
        }
      } catch (err) {
        console.error("Error loading roster with OVR:", err);
      }
    }

    if (teamAId) {
      loadTeamRosterWithDatabaseOvr(teamAId, setTeamARoster, setTeamAPicks);
      setTeamASendingPlayers([]);
      setTeamASendingPicks([]);
    }
    if (teamBId) {
      loadTeamRosterWithDatabaseOvr(teamBId, setTeamBRoster, setTeamBPicks);
      setTeamBSendingPlayers([]);
      setTeamBSendingPicks([]);
    }
  }, [teamAId, teamBId, simLeague, leagueTeams, allDrafts, standingsRows, tradedPickOwnersByAbbr, trades, leaguesRulesById]);

  // Simulator Calculations
  const teamA = leagueTeams.find(t => String(t.team_id) === String(teamAId));
  const teamB = leagueTeams.find(t => String(t.team_id) === String(teamBId));

  const teamAPlayersVal = teamASendingPlayers.reduce((sum, p) => sum + p.ovr, 0);
  const teamAPicksVal = teamASendingPicks.reduce((sum, p) => sum + p.value, 0);
  const teamATotalVal = teamAPlayersVal + teamAPicksVal;

  const teamBPlayersVal = teamBSendingPlayers.reduce((sum, p) => sum + p.ovr, 0);
  const teamBPicksVal = teamBSendingPicks.reduce((sum, p) => sum + p.value, 0);
  const teamBTotalVal = teamBPlayersVal + teamBPicksVal;

  const valDifference = Math.abs(teamATotalVal - teamBTotalVal);
  const maxVal = Math.max(teamATotalVal, teamBTotalVal, 1);
  const marginPercent = Math.round((valDifference / maxVal) * 100);
  const totalTradeVolume = teamATotalVal + teamBTotalVal;
  const isBlockbuster = totalTradeVolume >= 220;

  const gradeForDiff = (netGain: number) => {
    if (totalTradeVolume === 0) return '—';
    if (netGain >= 40) return 'A+';
    if (netGain >= 15) return 'A';
    if (netGain >= -15) return 'B+';
    if (netGain >= -35) return 'B-';
    if (netGain >= -60) return 'C';
    return 'D';
  };
  const teamAGrade = gradeForDiff(teamBTotalVal - teamATotalVal);
  const teamBGrade = gradeForDiff(teamATotalVal - teamBTotalVal);

  const insiderQuote =
    totalTradeVolume === 0
      ? 'Select players or draft picks below to fire up the Trade Machine.'
      : isBlockbuster
        ? '🚨 BLOCKBUSTER ALERT: Phones are melting down across the league!'
        : valDifference <= 15
          ? '🤝 FAIR SHAKE: Both GMs walk away smiling on this swap.'
          : valDifference <= 35
            ? '⚡ NEGOTIATING: Slight edge on the board — toss in a late pick to sweeten it.'
            : valDifference <= 65
              ? '🔥 LOPSIDED: Somebody might be getting fleeced here!'
              : '🚨 VETO WATCH: League office is reviewing this highway robbery!';

  // Verdict calculation
  let verdictBadge = { text: 'AWAITING ASSETS', color: 'bg-neutral-100 text-black border-black', icon: Scale };
  if (teamATotalVal > 0 || teamBTotalVal > 0) {
    if (valDifference <= 15) {
      verdictBadge = { text: 'FAIR & BALANCED DEAL', color: 'bg-emerald-100 text-emerald-950 border-emerald-700', icon: ShieldCheck };
    } else if (valDifference <= 35) {
      const leader = teamATotalVal > teamBTotalVal ? teamA?.abbreviation : teamB?.abbreviation;
      verdictBadge = { text: `SLIGHT EDGE TO ${leader}`, color: 'bg-amber-100 text-amber-950 border-amber-600', icon: Sparkles };
    } else if (valDifference <= 65) {
      const leader = teamATotalVal > teamBTotalVal ? teamA?.abbreviation : teamB?.abbreviation;
      verdictBadge = { text: `HEAVILY FAVORS ${leader}`, color: 'bg-orange-100 text-orange-950 border-orange-600', icon: AlertTriangle };
    } else {
      verdictBadge = { text: 'UNBALANCED / VETO RISK', color: 'bg-red-100 text-red-950 border-red-700', icon: AlertTriangle };
    }
  }

  // Toggle Selection Helpers
  const triggerSidePulse = (side: 'A' | 'B') => {
    setPulseSide(side);
    setTimeout(() => setPulseSide(null), 260);
  };
  const togglePlayerA = (p: PlayerAsset) => {
    const removing = teamASendingPlayers.some(item => item.id === p.id);
    playTradeSfx(removing ? 'remove' : 'add');
    triggerSidePulse('A');
    setTeamASendingPlayers(prev =>
      removing ? prev.filter(item => item.id !== p.id) : [...prev, p]
    );
  };
  const togglePickA = (pick: PickAsset) => {
    const removing = teamASendingPicks.some(item => item.id === pick.id);
    playTradeSfx(removing ? 'remove' : 'add');
    triggerSidePulse('A');
    setTeamASendingPicks(prev =>
      removing ? prev.filter(item => item.id !== pick.id) : [...prev, pick]
    );
  };
  const togglePlayerB = (p: PlayerAsset) => {
    const removing = teamBSendingPlayers.some(item => item.id === p.id);
    playTradeSfx(removing ? 'remove' : 'add');
    triggerSidePulse('B');
    setTeamBSendingPlayers(prev =>
      removing ? prev.filter(item => item.id !== p.id) : [...prev, p]
    );
  };
  const togglePickB = (pick: PickAsset) => {
    const removing = teamBSendingPicks.some(item => item.id === pick.id);
    playTradeSfx(removing ? 'remove' : 'add');
    triggerSidePulse('B');
    setTeamBSendingPicks(prev =>
      removing ? prev.filter(item => item.id !== pick.id) : [...prev, pick]
    );
  };
  const handleResetTrade = () => {
    playTradeSfx('reset');
    setTeamASendingPlayers([]);
    setTeamASendingPicks([]);
    setTeamBSendingPlayers([]);
    setTeamBSendingPicks([]);
  };
  const handleSwapSides = () => {
    playTradeSfx('add');
    const prevA = teamAId;
    const prevB = teamBId;
    const prevAPlayers = [...teamASendingPlayers];
    const prevAPicks = [...teamASendingPicks];
    const prevBPlayers = [...teamBSendingPlayers];
    const prevBPicks = [...teamBSendingPicks];
    setTeamAId(prevB);
    setTeamBId(prevA);
    setTeamASendingPlayers(prevBPlayers);
    setTeamASendingPicks(prevBPicks);
    setTeamBSendingPlayers(prevAPlayers);
    setTeamBSendingPicks(prevAPicks);
  };
  const handleRandomBlockbuster = () => {
    if (teamARoster.length === 0 || teamBRoster.length === 0) return;
    const pickRand = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const topA = [...teamARoster].sort((a, b) => b.ovr - a.ovr).slice(0, Math.min(6, teamARoster.length));
    const topB = [...teamBRoster].sort((a, b) => b.ovr - a.ovr).slice(0, Math.min(6, teamBRoster.length));
    const pA = pickRand(topA);
    const pB = pickRand(topB);
    const extraA = teamARoster.length > 2 ? [pickRand(teamARoster.filter(x => x.id !== pA.id))] : [];
    const extraB = teamBRoster.length > 2 ? [pickRand(teamBRoster.filter(x => x.id !== pB.id))] : [];
    setTeamASendingPlayers([pA, ...extraA].filter(Boolean));
    setTeamBSendingPlayers([pB, ...extraB].filter(Boolean));
    setTeamASendingPicks(teamAPicks.length > 0 ? [teamAPicks[0]] : []);
    setTeamBSendingPicks(teamBPicks.length > 0 ? [teamBPicks[0]] : []);
    playTradeSfx('blockbuster');
    triggerBurst();
    triggerSidePulse('A');
    setTimeout(() => triggerSidePulse('B'), 120);
  };

  const posSummary = (players: PlayerAsset[]) => {
    if (players.length === 0) return '0 Players';
    const counts: Record<string, number> = {};
    players.forEach(p => {
      const k = (p.pos || 'F').toUpperCase().startsWith('G') ? 'G' : (p.pos || 'F').toUpperCase().startsWith('D') ? 'D' : 'F';
      counts[k] = (counts[k] || 0) + 1;
    });
    return Object.entries(counts).map(([k, v]) => `${v}${k}`).join(', ');
  };
  const avgOvr = (players: PlayerAsset[]) =>
    players.length > 0 ? (players.reduce((s, p) => s + Number(p.ovr || 0), 0) / players.length).toFixed(1) : '—';
  const topPieceLabel = (players: PlayerAsset[], picks: PickAsset[]) => {
    const topP = [...players].sort((a, b) => b.ovr - a.ovr)[0];
    const topPk = [...picks].sort((a, b) => b.value - a.value)[0];
    if (topP && (!topPk || topP.ovr >= topPk.value)) return `${topP.name} (OVR ${topP.ovr})`;
    if (topPk) return `${topPk.year} ${topPk.round} Rd (${topPk.value} pts)`;
    return 'None';
  };

  const copyTradeForDiscord = () => {
    const activeLeagueName = activeSimConfig.currentSeasonName;
    const aPlayerList =
      teamASendingPlayers
        .map(
          (p) =>
            `• ${p.name}${p.source_year ? ` ('${String(p.source_year).slice(-2)})` : ''} (${p.pos}, OVR: ${p.ovr})`
        )
        .join('\n') || '• No players';
    const aPickList =
      teamASendingPicks
        .map((pk) => `• ${pk.year} ${pk.round} Round Pick${pk.pickNumber ? ` (#${pk.pickNumber})` : ''}${pk.origAbbr ? ` (via ${pk.origAbbr})` : ''} (${pk.value} pts)`)
        .join('\n') || '• No draft picks';
    const bPlayerList =
      teamBSendingPlayers
        .map(
          (p) =>
            `• ${p.name}${p.source_year ? ` ('${String(p.source_year).slice(-2)})` : ''} (${p.pos}, OVR: ${p.ovr})`
        )
        .join('\n') || '• No players';
    const bPickList =
      teamBSendingPicks
        .map((pk) => `• ${pk.year} ${pk.round} Round Pick${pk.pickNumber ? ` (#${pk.pickNumber})` : ''}${pk.origAbbr ? ` (via ${pk.origAbbr})` : ''} (${pk.value} pts)`)
        .join('\n') || '• No draft picks';

    const teamAName = teamA?.team_name || 'Team A';
    const teamAAbbr = teamA?.abbreviation || 'TMA';
    const teamACoach = teamA?.coach_name || 'Front Office';
    const teamAMention = teamA?.discord_mention || `@${teamACoach}`;
    const teamALogo = teamA?.logo_url || '';

    const teamBName = teamB?.team_name || 'Team B';
    const teamBAbbr = teamB?.abbreviation || 'TMB';
    const teamBCoach = teamB?.coach_name || 'Front Office';
    const teamBMention = teamB?.discord_mention || `@${teamBCoach}`;
    const teamBLogo = teamB?.logo_url || '';

    const teamAHeader = teamALogo
      ? `[**${teamAName} (${teamAAbbr})**](${teamALogo})`
      : `**${teamAName} (${teamAAbbr})**`;
    const teamBHeader = teamBLogo
      ? `[**${teamBName} (${teamBAbbr})**](${teamBLogo})`
      : `**${teamBName} (${teamBAbbr})**`;

    const logoLinksLine =
      teamALogo || teamBLogo
        ? `\n🖼️ **Team Logos:** ${
            teamALogo ? `[${teamAAbbr} Logo](${teamALogo})` : teamAAbbr
          } ⇄ ${teamBLogo ? `[${teamBAbbr} Logo](${teamBLogo})` : teamBAbbr}`
        : '';

    const text = [
      `🏒 **NHL95 TRADE PROPOSAL [${activeLeagueName}]** 🏒`,
      `🔔 **Coaches Tagged:** Coach **${teamACoach}** (${teamAMention}) ⇄ Coach **${teamBCoach}** (${teamBMention})`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `📤 ${teamAHeader} • Coach **${teamACoach}** (${teamAMention}) **Sends:**`,
      aPlayerList,
      aPickList,
      `📊 *Package Value: ${teamATotalVal} pts*`,
      ``,
      `📥 ${teamBHeader} • Coach **${teamBCoach}** (${teamBMention}) **Sends:**`,
      bPlayerList,
      bPickList,
      `📊 *Package Value: ${teamBTotalVal} pts*`,
      ``,
      `⚖️ **Trade Verdict:** ${verdictBadge.text} (Margin: ${valDifference} pts)${logoLinksLine}`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Confirm & log trade directly into the league_trades database table
  const handleConfirmTrade = async () => {
    if (!isLoggedIn || !currentCoach) {
      openLoginModal('Trade Confirmation');
      return;
    }
    if (!teamA || !teamB) {
      alert('Please select both Team A and Team B.');
      return;
    }
    const hasSideA = teamASendingPlayers.length > 0 || teamASendingPicks.length > 0;
    const hasSideB = teamBSendingPlayers.length > 0 || teamBSendingPicks.length > 0;
    if (!hasSideA || !hasSideB) {
      alert('Both teams must include at least one player or draft pick in a confirmed trade.');
      return;
    }

    const formatLedgerAssets = (players: PlayerAsset[], picks: PickAsset[]) => {
      const pItems = players.map(p => `${p.pos || 'F'} ${p.name}`);
      const pkItems = picks.map(pk => `${pk.year} ${pk.round} RdPk`);
      return [...pItems, ...pkItems].join(', ');
    };

    const tradeAString = formatLedgerAssets(teamASendingPlayers, teamASendingPicks);
    const tradeBString = formatLedgerAssets(teamBSendingPlayers, teamBSendingPicks);
    const lgCode = activeSimConfig.currentSeasonName.split(' ')[0] || 'W18';

    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dd = String(now.getDate()).padStart(2, '0');
    const mmm = months[now.getMonth()];
    const yy = String(now.getFullYear()).slice(-2);
    const formattedDate = `${dd}-${mmm}-${yy}`;

    const confirmed = window.confirm(
      `Confirm and log this official trade in [${lgCode}]?\n\n` +
      `${teamA.abbreviation} sends: ${tradeAString}\n` +
      `${teamB.abbreviation} sends: ${tradeBString}`
    );
    if (!confirmed) return;

    setIsConfirmingTrade(true);
    try {
      const maxExistingId = trades.reduce((max, t) => Math.max(max, Number(t['trade id']) || 0), 0);
      const nextTradeId = maxExistingId + 1;

      const payload: Record<string, any> = {
        'trade id': nextTradeId,
        lg: lgCode,
        date: formattedDate,
        team: teamA.abbreviation,
        trade: tradeAString,
        team_1: teamB.abbreviation,
        trade_1: tradeBString
      };

      const roundToNum = (rd: string) => {
        if (rd.startsWith('1')) return 1;
        if (rd.startsWith('2')) return 2;
        if (rd.startsWith('3')) return 3;
        if (rd.startsWith('4')) return 4;
        if (rd.startsWith('5')) return 5;
        return 1;
      };

      const pickTransfers = [
        ...teamASendingPicks.map(pk => ({
          fromTeamId: Number(teamA.team_id),
          toTeamId: Number(teamB.team_id),
          year: Number(pk.year),
          round: roundToNum(pk.round),
          transactionType: `Traded from ${teamA.abbreviation}`
        })),
        ...teamBSendingPicks.map(pk => ({
          fromTeamId: Number(teamB.team_id),
          toTeamId: Number(teamA.team_id),
          year: Number(pk.year),
          round: roundToNum(pk.round),
          transactionType: `Traded from ${teamB.abbreviation}`
        }))
      ];

      const res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm_trade',
          tradePayload: payload,
          pickTransfers
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save trade');
      const insertedRows = json.data;

      const savedRow = (insertedRows && insertedRows[0]) || payload;
      setTrades(prev => [savedRow, ...prev]);
      playTradeSfx('confirm');
      triggerBurst();
      setConfirmTradeBanner(
        `✅ TRADE #${nextTradeId} CONFIRMED (${lgCode} • ${formattedDate}): ${teamA.abbreviation} (${tradeAString}) ⇄ ${teamB.abbreviation} (${tradeBString})`
      );
      setTimeout(() => setConfirmTradeBanner(null), 8000);
      handleResetTrade();
    } catch (err: any) {
      console.error('Failed to confirm trade:', err);
      alert(`Failed to save trade to league_trades: ${err?.message || 'unknown error'}`);
    } finally {
      setIsConfirmingTrade(false);
    }
  };

  // Helper to parse individual asset items (players vs draft picks) and resolve drafted players
  const parseDetailedAssets = (assetsString: string, teamAbbr?: string, draftsList: any[] = allDrafts) => {
    if (!assetsString || assetsString === '-' || assetsString === 'NULL') return { items: [], totalValue: 0 };
    const rawList = assetsString.split(/[,;\n]+/).map(i => i.trim()).filter(Boolean);
    let total = 0;

    const items = rawList.map((item) => {
      const lower = item.toLowerCase();
      const isPick = lower.includes('1st') || lower.includes('2nd') || lower.includes('3rd') || lower.includes('4th') || lower.includes('5th') || lower.includes('rdpk') || lower.includes('round') || lower.includes('pick');
      
      let itemVal = 75;
      let pickRound = 'Draft Pick';
      let pickYear = '';
      let pickNum: number | undefined = undefined;
      let rdNum = 1;
      let draftedPlayer: {
        name: string;
        pos?: string;
        ovr?: number;
        pickNumber?: number;
        round?: number;
        teamAbbr?: string;
        wasPassed?: boolean;
      } | null = null;
      let isDraftOccurred = false;

      if (isPick) {
        if (lower.includes('1st')) { pickRound = '1st Round'; rdNum = 1; }
        else if (lower.includes('2nd')) { pickRound = '2nd Round'; rdNum = 2; }
        else if (lower.includes('3rd')) { pickRound = '3rd Round'; rdNum = 3; }
        else if (lower.includes('4th')) { pickRound = '4th Round'; rdNum = 4; }
        else if (lower.includes('5th')) { pickRound = '5th Round'; rdNum = 5; }

        const yearMatch = item.match(/\b(19\d\d|20\d\d)\b/);
        if (yearMatch) pickYear = yearMatch[1];
        const numYear = pickYear ? parseInt(pickYear, 10) : 0;

        // Check for parenthetical notes like (26), (42), (1-1 F Vincent Lecavalier), (2-62 PASS), etc.
        const parenMatch = item.match(/\(([^)]+)\)/);
        const insideParen = parenMatch ? parenMatch[1].trim() : '';

        if (insideParen) {
          if (insideParen.toUpperCase().includes('PASS')) {
            const numM = insideParen.match(/(\d+)-(\d+)|#?(\d+)/);
            if (numM) pickNum = parseInt(numM[2] || numM[3] || numM[1], 10);
            draftedPlayer = {
              name: 'PASS',
              wasPassed: true,
              pickNumber: pickNum,
              round: rdNum
            };
            isDraftOccurred = true;
          } else {
            // Check if it's purely a pick number like (26) or (42) or (#8)
            const numOnly = insideParen.match(/^#?(\d+)$/);
            if (numOnly) {
              pickNum = parseInt(numOnly[1], 10);
            } else {
              const rdPkM = insideParen.match(/(\d+)-(\d+)/);
              if (rdPkM) {
                rdNum = parseInt(rdPkM[1], 10);
                pickNum = parseInt(rdPkM[2], 10);
              } else {
                const hashM = insideParen.match(/#(\d+)/);
                if (hashM) pickNum = parseInt(hashM[1], 10);
              }

              // Check if player name is explicitly embedded
              const pPattern = /(?:(?:from[A-Za-z0-9]+\s+)?(?:\d+-\d+|\#\d+)\s+)?([FfDdGg]\s+)?([A-Za-z\s.'-]+)/;
              const pM = insideParen.match(pPattern);
              if (pM) {
                const embeddedPos = pM[1] ? pM[1].trim().toUpperCase() : undefined;
                const embeddedName = pM[2] ? pM[2].trim() : '';
                if (embeddedName && !/^\d+$/.test(embeddedName) && embeddedName.length > 2 && !embeddedName.toUpperCase().startsWith('FROM')) {
                  const matchingDraft = (draftsList || []).find((d: any) => 
                    (numYear ? d.year === numYear : true) &&
                    d.league_player_database?.player_name?.toLowerCase().includes(embeddedName.toLowerCase())
                  );
                  const ovr = matchingDraft ? parsePlayerOvr(matchingDraft.league_player_database?.ratings) : undefined;
                  draftedPlayer = {
                    name: embeddedName,
                    pos: embeddedPos || matchingDraft?.league_player_database?.pos || 'F',
                    ovr: ovr || undefined,
                    pickNumber: pickNum || matchingDraft?.pick_number,
                    round: rdNum || matchingDraft?.round,
                    teamAbbr
                  };
                  isDraftOccurred = true;
                }
              }
            }
          }
        }

        // If not already resolved from embedded text, cross-reference draftsList
        if (!draftedPlayer && numYear > 0 && draftsList && draftsList.length > 0) {
          let matchedDraft: any = null;

          // A. Try matching by exact Year and Pick Number (e.g. 2012 1st RdPk (26) -> Year 2012, Pick 26)
          if (pickNum !== undefined) {
            matchedDraft = draftsList.find((d: any) => d.year === numYear && Number(d.pick_number) === pickNum);
          }

          // B. Try matching by Year + Round + Team Abbreviation
          if (!matchedDraft && teamAbbr) {
            const cleanTeam = teamAbbr.trim().toUpperCase();
            matchedDraft = draftsList.find((d: any) => 
              d.year === numYear && 
              Number(d.round) === rdNum && 
              (
                String(d.league_teams?.abbreviation || '').toUpperCase() === cleanTeam ||
                String(d.transaction_type || '').toUpperCase().includes(cleanTeam)
              )
            );
          }

          if (matchedDraft && matchedDraft.league_player_database?.player_name) {
            const p = matchedDraft.league_player_database;
            const pName = p.player_name;
            if (pName && pName !== 'N/A' && pName !== '-') {
              draftedPlayer = {
                name: pName,
                pos: p.pos || 'F',
                ovr: parsePlayerOvr(p.ratings) || undefined,
                pickNumber: Number(matchedDraft.pick_number) || pickNum,
                round: Number(matchedDraft.round) || rdNum,
                teamAbbr: matchedDraft.league_teams?.abbreviation || teamAbbr
              };
              isDraftOccurred = true;
            }
          }
        }

        if (numYear > 0 && numYear <= 2013) {
          isDraftOccurred = true;
        }

        // Value from the Draft Pick Value Chart (exact pick # when known, else mid-round estimate)
        itemVal = getDraftPickValueOrEstimate(pickNum ?? draftedPlayer?.pickNumber, rdNum);
      } else {
        itemVal = 75;
      }

      total += itemVal;

      return {
        raw: item,
        isPick,
        pickRound: pickRound || 'Draft Pick',
        pickYear,
        pickNumber: pickNum || draftedPlayer?.pickNumber,
        draftedPlayer,
        isDraftOccurred,
        value: itemVal
      };
    });

    return { items, totalValue: total };
  };

  // Comprehensive Outcome & Grade Evaluator for Past Trades
  const evaluateTradeOutcome = (trade: any) => {
    const sentByT1 = parseDetailedAssets(trade.trade, trade.team, allDrafts);
    const sentByT2 = parseDetailedAssets(trade.trade_1, trade.team_1, allDrafts);

    const receivedByT1 = sentByT2; // Value T1 gained
    const receivedByT2 = sentByT1; // Value T2 gained

    const netImpactT1 = receivedByT1.totalValue - sentByT1.totalValue;
    const netImpactT2 = receivedByT2.totalValue - sentByT2.totalValue;

    const totalVolume = receivedByT1.totalValue + receivedByT2.totalValue;
    const t1Share = totalVolume > 0 ? Math.round((receivedByT1.totalValue / totalVolume) * 100) : 50;
    const t2Share = totalVolume > 0 ? 100 - t1Share : 50;

    let verdict = {
      label: 'EVEN EXCHANGE',
      color: 'bg-neutral-100 text-black border-black',
      icon: Scale,
      winner: 'DRAW',
      summary: 'Balanced swap with equal strategic value.'
    };

    let gradeT1 = 'A';
    let gradeT2 = 'A';

    if (netImpactT1 >= 30) {
      verdict = {
        label: `${trade.team} CLEAR WINNER`,
        color: 'bg-emerald-100 text-emerald-950 border-emerald-700',
        icon: TrendingUp,
        winner: trade.team,
        summary: `${trade.team} secured a +${netImpactT1} pts surplus.`
      };
      gradeT1 = 'A+';
      gradeT2 = 'C';
    } else if (netImpactT1 >= 15) {
      verdict = {
        label: `${trade.team} SLIGHT EDGE`,
        color: 'bg-amber-100 text-amber-950 border-amber-600',
        icon: Sparkles,
        winner: trade.team,
        summary: `${trade.team} gained favorable point differential (+${netImpactT1} pts).`
      };
      gradeT1 = 'A-';
      gradeT2 = 'B';
    } else if (netImpactT2 >= 30) {
      verdict = {
        label: `${trade.team_1} CLEAR WINNER`,
        color: 'bg-blue-100 text-blue-950 border-blue-700',
        icon: TrendingUp,
        winner: trade.team_1,
        summary: `${trade.team_1} dominated the exchange (+${netImpactT2} pts).`
      };
      gradeT1 = 'C';
      gradeT2 = 'A+';
    } else if (netImpactT2 >= 15) {
      verdict = {
        label: `${trade.team_1} SLIGHT EDGE`,
        color: 'bg-amber-100 text-amber-950 border-amber-600',
        icon: Sparkles,
        winner: trade.team_1,
        summary: `${trade.team_1} secured favorable value (+${netImpactT2} pts).`
      };
      gradeT1 = 'B';
      gradeT2 = 'A-';
    }

    return {
      sentByT1,
      sentByT2,
      receivedByT1,
      receivedByT2,
      netImpactT1,
      netImpactT2,
      t1Share,
      t2Share,
      verdict,
      gradeT1,
      gradeT2
    };
  };

  // Filter Historical Trades for Active League Tab
  const filteredLeagueTrades = useMemo(() => {
    let result = trades.filter((t) => {
      const lg = String(t.lg || '').toUpperCase();

      // League Tab Filtering
      if (activeTab === 'W' && !lg.startsWith('W')) return false;
      if (activeTab === 'O' && !lg.startsWith('O')) return false;
      if (activeTab === 'Q' && !lg.startsWith('Q')) return false;
      if (activeTab === 'V' && !lg.startsWith('V')) return false;

      // Current Season Only Filter vs All Seasons in this league
      if (selectedSeasonFilter === 'CURRENT') {
        if (activeTab === 'W' && t.lg !== 'W18' && t.lg !== 'W17') return false;
        if (activeTab === 'O' && t.lg !== 'O01') return false;
        if (activeTab === 'Q' && t.lg !== 'Q19') return false;
        if (activeTab === 'V' && t.lg !== 'V01') return false;
      } else if (selectedSeasonFilter !== 'ALL') {
        if (t.lg !== selectedSeasonFilter) return false;
      }

      // Franchise specific filter
      if (selectedFranchiseFilter !== 'ALL') {
        const teamMatch = String(t.team || '').toUpperCase() === selectedFranchiseFilter.toUpperCase() ||
                          String(t.team_1 || '').toUpperCase() === selectedFranchiseFilter.toUpperCase();
        if (!teamMatch) return false;
      }

      // Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return [t.team, t.team_1, t.trade, t.trade_1, t.lg].some(v => String(v || '').toLowerCase().includes(q));
      }

      return true;
    });

    // Sort order
    if (ledgerSortOrder === 'BIGGEST') {
      result.sort((a, b) => {
        const vA = parseDetailedAssets(a.trade).totalValue + parseDetailedAssets(a.trade_1).totalValue;
        const vB = parseDetailedAssets(b.trade).totalValue + parseDetailedAssets(b.trade_1).totalValue;
        return vB - vA;
      });
    } else if (ledgerSortOrder === 'LOPSIDED') {
      result.sort((a, b) => {
        const diffA = Math.abs(parseDetailedAssets(a.trade).totalValue - parseDetailedAssets(a.trade_1).totalValue);
        const diffB = Math.abs(parseDetailedAssets(b.trade).totalValue - parseDetailedAssets(b.trade_1).totalValue);
        return diffB - diffA;
      });
    }

    return result;
  }, [trades, allDrafts, activeTab, selectedSeasonFilter, selectedFranchiseFilter, searchQuery, ledgerSortOrder]);

  // Helper to group picks by future season year for display
  const groupPicksByYear = (picks: PickAsset[]) => {
    const groups: Record<string, PickAsset[]> = {};
    picks.forEach(p => {
      const y = String(p.year);
      if (!groups[y]) groups[y] = [];
      groups[y].push(p);
    });
    return groups;
  };

  // Filter Roster by Search + Position helper
  const filterRosterList = (roster: PlayerAsset[], search: string, pos: string) => {
    return roster.filter(p => {
      const matchesPos = pos === 'ALL' || p.pos.toUpperCase().startsWith(pos.toUpperCase());
      const matchesSearch = !search.trim() || p.name.toLowerCase().includes(search.toLowerCase());
      return matchesPos && matchesSearch;
    });
  };

  // Rating color helper
  const getOvrColor = (ovr: number) => {
    if (ovr >= 90) return 'bg-emerald-600 text-white font-black';
    if (ovr >= 84) return 'bg-emerald-100 text-emerald-950 font-bold border border-emerald-400';
    if (ovr >= 76) return 'bg-blue-100 text-blue-950 font-bold border border-blue-300';
    return 'bg-neutral-100 text-neutral-800 border border-neutral-300';
  };

  return (
    <div className="min-h-screen bg-[#f4f1ea] text-black font-serif overflow-x-hidden pb-12">
      <div className="max-w-[1400px] mx-auto px-2 sm:px-4 py-2 sm:py-3">

        {/* 1. COMPACT HEADER & DROPDOWN CONTROLS BAR */}
        <div className="border-b-2 border-black pb-2.5 mb-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href="/"
              className="px-2.5 py-1 bg-white hover:bg-black hover:text-white border border-black font-mono text-[11px] font-black uppercase transition shrink-0"
            >
              &larr; Back
            </Link>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight leading-none">
              Trade Machine
            </h1>
            <span className="hidden sm:inline-block bg-black text-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
              {activeSimConfig.currentSeasonName} &bull; Draft {activeSimConfig.futureDraftYears.join(', ')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-sans text-xs">
            {/* Mode / History Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black uppercase text-black/60">View:</span>
              <select
                value={activeTab}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setActiveTab(val);
                  if (val === 'ALL') {
                    setSelectedSeasonFilter('ALL');
                    setSelectedFranchiseFilter('ALL');
                  } else if (val !== 'simulator') {
                    setSelectedSeasonFilter('CURRENT');
                    setSelectedFranchiseFilter('ALL');
                  }
                }}
                aria-label="Trade Machine View"
                className="bg-white border border-black px-2.5 py-1.5 text-xs font-black uppercase outline-none cursor-pointer"
              >
                <option value="simulator">⇄ Trade Simulator</option>
                <option value="W">W League History</option>
                <option value="O">Original 6 History</option>
                <option value="Q">The Q History</option>
                <option value="V">Vintage History</option>
                <option value="ALL">All Trades Archive</option>
              </select>
            </div>

            {/* League Scope Dropdown (in Simulator) */}
            {activeTab === 'simulator' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase text-black/60">League:</span>
                <select
                  value={simLeague}
                  onChange={(e) => setSimLeague(e.target.value as any)}
                  aria-label="Select League Scope"
                  className="bg-black text-amber-400 border border-black px-2.5 py-1.5 text-xs font-black uppercase outline-none cursor-pointer"
                >
                  {CURRENT_LEAGUES_CONFIG.map(cfg => (
                    <option key={cfg.id} value={cfg.id} className="bg-white text-black">
                      {cfg.name} — {cfg.currentSeasonName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: INTERACTIVE TRADE SIMULATOR                                        */}
        {/* ========================================================================= */}
        {activeTab === 'simulator' && (
          <div className="space-y-3">

            {/* DEAL ASSESSMENT VISUALIZER (WAR ROOM) */}
            <div className={`bg-white p-3 space-y-3 relative overflow-hidden transition-all duration-300 ${
              isBlockbuster
                ? 'border-2 border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.35)]'
                : 'border border-black/25 shadow-xs'
            }`}>
              {/* Celebration Confetti Burst Overlay */}
              {tradeBurst && (
                <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
                  <div className="flex justify-around items-start">
                    {['🏒', '🚨', '🏆', '💰', '🔥', '⚡', '🎉', '🏒', '🏆', '🚨'].map((emoji, i) => (
                      <span
                        key={`top-${i}`}
                        style={{ animationDelay: `${i * 55}ms` }}
                        className="text-2xl animate-bounce mt-2 drop-shadow"
                      >
                        {emoji}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-around items-center mt-4">
                    {['✨', '💥', '🥇', '🏒', '💎', '🔥', '🚨', '🎉', '⚡', '🏆'].map((emoji, i) => (
                      <span
                        key={`mid-${i}`}
                        style={{ animationDelay: `${(i + 2) * 65}ms` }}
                        className="text-xl animate-pulse drop-shadow"
                      >
                        {emoji}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Broadcast War Room Header & Controls */}
              <div className="bg-gradient-to-r from-neutral-950 via-[#121926] to-neutral-950 text-white p-2.5 flex flex-col md:flex-row items-center justify-between gap-2.5 border border-black">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1.5 text-[10px] font-mono font-black uppercase tracking-widest text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                    TRADE CENTRE
                  </span>

                  {/* Verdict Badge */}
                  <div className={`border px-2.5 py-1 text-xs font-black uppercase flex items-center gap-1.5 shadow-2xs transition-all ${verdictBadge.color} ${isBlockbuster ? 'animate-pulse ring-2 ring-amber-400' : ''}`}>
                    <verdictBadge.icon className="w-3.5 h-3.5" />
                    <span>{verdictBadge.text}</span>
                  </div>

                  {isBlockbuster && (
                    <span className="bg-amber-400 text-black border border-black px-2 py-0.5 text-[10px] font-mono font-black uppercase animate-bounce">
                      🚨 BLOCKBUSTER
                    </span>
                  )}

                  {/* Margin Differential Box */}
                  {valDifference > 0 && (teamATotalVal > 0 || teamBTotalVal > 0) && (
                    <div className="border border-white/30 bg-white/10 px-2 py-1 text-[11px] font-mono font-bold text-amber-300">
                      ±{valDifference} pts ({marginPercent}%)
                    </div>
                  )}
                </div>

                {/* Right Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRandomBlockbuster}
                    className="bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-black border border-black text-[11px] font-mono font-black uppercase px-2.5 py-1.5 transition hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
                    title="Generate a random blockbuster trade between these two clubs!"
                  >
                    🎲 Random Deal
                  </button>
                  <button
                    type="button"
                    onClick={() => setSfxEnabled(s => !s)}
                    className={`border border-white/30 text-[11px] font-mono font-black uppercase px-2.5 py-1.5 transition cursor-pointer ${
                      sfxEnabled ? 'bg-emerald-500 text-black' : 'bg-neutral-800 text-neutral-400'
                    }`}
                    title="Toggle 16-bit retro trade sound effects"
                  >
                    {sfxEnabled ? '🔊 SFX' : '🔇 MUTE'}
                  </button>
                  <button
                    onClick={handleConfirmTrade}
                    disabled={isConfirmingTrade}
                    className="flex items-center gap-1.5 bg-emerald-600 text-white border border-emerald-400 text-xs font-black uppercase px-3 py-1.5 hover:bg-emerald-500 hover:scale-[1.02] active:scale-95 disabled:opacity-50 transition cursor-pointer shadow-2xs"
                    title="Confirm trade and save to league_trades database table"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isConfirmingTrade ? "LOGGING..." : "CONFIRM & LOG"}</span>
                  </button>
                  <button
                    onClick={() => {
                      copyTradeForDiscord();
                      playTradeSfx(isBlockbuster ? 'blockbuster' : 'confirm');
                      triggerBurst();
                    }}
                    className="flex items-center gap-1.5 bg-[#5865F2] text-white border border-indigo-300 text-xs font-bold uppercase px-3 py-1.5 hover:bg-[#4752C4] hover:scale-[1.02] active:scale-95 transition cursor-pointer"
                    title="Copy formatted proposal for Discord"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? "COPIED!" : "DISCORD"}</span>
                  </button>
                  <button
                    onClick={handleResetTrade}
                    className="flex items-center gap-1 bg-white/10 text-white border border-white/30 text-xs font-bold uppercase px-2.5 py-1.5 hover:bg-white hover:text-black transition cursor-pointer"
                    title="Clear all selected assets"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>RESET</span>
                  </button>
                </div>
              </div>

              {/* Insider Wire Quote Strip */}
              <div className="bg-neutral-950 text-amber-300 px-3 py-1.5 text-[11px] font-mono font-bold flex items-center justify-between gap-2">
                <span className="truncate">{insiderQuote}</span>
                {totalTradeVolume > 0 && (
                  <span className="shrink-0 text-white">
                    {teamA?.abbreviation}: <strong className="text-emerald-400">{teamAGrade}</strong> | {teamB?.abbreviation}: <strong className="text-emerald-400">{teamBGrade}</strong>
                  </span>
                )}
              </div>

              {confirmTradeBanner && (
                <div className="border-2 border-emerald-700 bg-emerald-50 text-emerald-950 px-3 py-2 text-xs font-mono font-bold flex items-center justify-between gap-2">
                  <span>{confirmTradeBanner}</span>
                  <button onClick={() => setConfirmTradeBanner(null)} className="text-emerald-900 hover:text-black font-black cursor-pointer">✕</button>
                </div>
              )}

              {/* FIVE-SECTION HORIZONTAL DECK (AS SHOWN IN USER MOCKUP) */}
              <div className="border border-black bg-[#f4f1ea] p-3 md:p-4">
                <div className="flex flex-col lg:flex-row items-stretch gap-3">
                  
                  {/* 1. TEAM A SUMMARY CARD (LEFT) */}
                  <div className="w-full lg:w-[28%] bg-white border border-black p-3.5 flex flex-col justify-between shadow-2xs">
                    <div>
                      <div className="flex items-start gap-3">
                        {teamA?.logo_url ? (
                          <img
                            src={teamA.logo_url}
                            alt={teamA.team_name}
                            style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                            className="w-[100px] h-[100px] object-contain p-1 border border-black bg-white shrink-0"
                          />
                        ) : (
                          <div 
                            style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                            className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-xl shrink-0"
                          >
                            {teamA?.abbreviation || 'TM1'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span className="text-[10px] font-bold uppercase border border-black bg-white px-2 py-0.5 inline-block font-mono">
                              TEAM A
                            </span>
                            {totalTradeVolume > 0 && (
                              <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 border font-mono ${
                                teamAGrade.startsWith('A')
                                  ? 'bg-emerald-600 text-white border-emerald-800'
                                  : teamAGrade.startsWith('B')
                                    ? 'bg-amber-400 text-black border-black'
                                    : 'bg-red-600 text-white border-red-900'
                              }`}>
                                GRADE {teamAGrade}
                              </span>
                            )}
                          </div>
                          <h4 className="font-black text-sm md:text-base uppercase tracking-tight leading-snug text-black">
                            {teamA?.team_name || 'Team A'}
                          </h4>
                          <p className="text-[11px] text-neutral-700 font-sans font-bold mt-0.5 truncate">
                            Coach: {teamA?.coach_name || 'Front Office'}
                          </p>
                          {teamA?.discord_mention && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 bg-[#5865F2]/15 text-[#404EED] border border-[#5865F2]/40 text-[10px] font-mono font-bold">
                              Discord Tag: @{teamA.coach_name} ({teamA.discord_mention})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-black/15 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600">
                        <span>Players: {teamAPlayersVal} pts</span>
                        <span>Picks: {teamAPicksVal} pts</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-neutral-600 tracking-wider">OUTGOING TOTAL</span>
                        <div className="border border-black bg-white px-3 py-1 font-black font-mono text-base text-black shadow-2xs">
                          {teamATotalVal} PTS
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 2. TEAM A OUTGOING ASSET PACKAGE */}
                  <div className={`w-full lg:w-[22%] bg-[#fdfaf5] border border-black p-3 flex flex-col justify-between shadow-2xs transition-transform duration-200 ${pulseSide === 'A' ? 'scale-[1.02] ring-2 ring-amber-400' : ''}`}>
                    <div>
                      <div className="border border-black bg-white px-2.5 py-1.5 text-xs font-mono font-black uppercase flex items-center justify-center gap-2 mb-2.5 shadow-2xs">
                        {teamA?.logo_url && (
                          <img
                            src={teamA.logo_url}
                            alt={teamA.abbreviation}
                            className="w-5 h-5 object-contain shrink-0"
                          />
                        )}
                        <span className="truncate">
                          {teamA?.abbreviation || 'TEAM A'} ({teamA?.coach_name || 'Coach'}) SENDS ({teamATotalVal} PTS)
                        </span>
                      </div>

                      {teamASendingPlayers.length === 0 && teamASendingPicks.length === 0 ? (
                        <p className="text-[11px] italic text-neutral-500 py-4 text-center font-sans">
                          No assets selected from {teamA?.abbreviation || 'Team A'}.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {teamASendingPlayers.map(p => (
                            <button
                              type="button"
                              key={p.id}
                              onClick={() => togglePlayerA(p)}
                              title="Click to remove"
                              className="w-full border border-black bg-white hover:bg-red-50 px-2.5 py-1 text-xs font-bold flex items-center justify-between shadow-2xs cursor-pointer transition group"
                            >
                              <span className="truncate">{p.name}</span>
                              <span className="flex items-center gap-1 shrink-0 ml-1">
                                <span className="font-mono text-[10px] bg-neutral-100 border border-neutral-300 px-1.5 py-0.2 font-black">
                                  OVR {p.ovr}
                                </span>
                                <span className="text-red-600 opacity-0 group-hover:opacity-100 font-black text-[10px]">✕</span>
                              </span>
                            </button>
                          ))}
                          {teamASendingPicks.map(pk => (
                            <button
                              type="button"
                              key={pk.id}
                              onClick={() => togglePickA(pk)}
                              title="Click to remove"
                              className="w-full border border-black bg-white hover:bg-red-50 px-2.5 py-1 text-xs font-bold flex items-center justify-between shadow-2xs cursor-pointer transition group text-left"
                            >
                              <span className="truncate">{pk.year} {pk.round} Rd{pk.pickNumber ? ` (#${pk.pickNumber})` : ''}{pk.origAbbr ? ` (via ${pk.origAbbr})` : ''}</span>
                              <span className="flex items-center gap-1 shrink-0 ml-1">
                                <span className="font-mono text-[10px] bg-neutral-100 border border-neutral-300 px-1.5 py-0.2 font-black">
                                  {pk.value} pts
                                </span>
                                <span className="text-red-600 opacity-0 group-hover:opacity-100 font-black text-[10px]">✕</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex justify-end">
                      <div className="bg-black text-white px-3 py-1 text-[11px] font-mono font-bold flex items-center gap-1.5 shadow-2xs">
                        <span>Going to {teamB?.abbreviation || 'Team B'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>

                  {/* 3. CENTRAL BALANCE INDICATOR & SWAP */}
                  <div className="w-full lg:w-[6%] flex lg:flex-col items-center justify-center gap-1.5 py-2 lg:py-0">
                    <div className="bg-black text-white border border-black px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase flex items-center gap-1 shadow-2xs whitespace-nowrap">
                      <Scale className="w-3 h-3" />
                      <span>±{valDifference}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSwapSides}
                      title="Swap Team A & Team B"
                      className="bg-white hover:bg-amber-400 text-black border border-black px-2 py-1 text-[10px] font-mono font-black uppercase cursor-pointer transition hover:scale-105 active:scale-95"
                    >
                      ⇄ Swap
                    </button>
                  </div>

                  {/* 4. TEAM B OUTGOING ASSET PACKAGE */}
                  <div className={`w-full lg:w-[22%] bg-[#fdfaf5] border border-black p-3 flex flex-col justify-between shadow-2xs transition-transform duration-200 ${pulseSide === 'B' ? 'scale-[1.02] ring-2 ring-amber-400' : ''}`}>
                    <div>
                      <div className="border border-black bg-white px-2.5 py-1.5 text-xs font-mono font-black uppercase flex items-center justify-center gap-2 mb-2.5 shadow-2xs">
                        {teamB?.logo_url && (
                          <img
                            src={teamB.logo_url}
                            alt={teamB.abbreviation}
                            className="w-5 h-5 object-contain shrink-0"
                          />
                        )}
                        <span className="truncate">
                          {teamB?.abbreviation || 'TEAM B'} ({teamB?.coach_name || 'Coach'}) SENDS ({teamBTotalVal} PTS)
                        </span>
                      </div>

                      {teamBSendingPlayers.length === 0 && teamBSendingPicks.length === 0 ? (
                        <p className="text-[11px] italic text-neutral-500 py-4 text-center font-sans">
                          No assets selected from {teamB?.abbreviation || 'Team B'}.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {teamBSendingPlayers.map(p => (
                            <button
                              type="button"
                              key={p.id}
                              onClick={() => togglePlayerB(p)}
                              title="Click to remove"
                              className="w-full border border-black bg-white hover:bg-red-50 px-2.5 py-1 text-xs font-bold flex items-center justify-between shadow-2xs cursor-pointer transition group"
                            >
                              <span className="truncate">{p.name}</span>
                              <span className="flex items-center gap-1 shrink-0 ml-1">
                                <span className="font-mono text-[10px] bg-neutral-100 border border-neutral-300 px-1.5 py-0.2 font-black">
                                  OVR {p.ovr}
                                </span>
                                <span className="text-red-600 opacity-0 group-hover:opacity-100 font-black text-[10px]">✕</span>
                              </span>
                            </button>
                          ))}
                          {teamBSendingPicks.map(pk => (
                            <button
                              type="button"
                              key={pk.id}
                              onClick={() => togglePickB(pk)}
                              title="Click to remove"
                              className="w-full border border-black bg-white hover:bg-red-50 px-2.5 py-1 text-xs font-bold flex items-center justify-between shadow-2xs cursor-pointer transition group text-left"
                            >
                              <span className="truncate">{pk.year} {pk.round} Rd{pk.pickNumber ? ` (#${pk.pickNumber})` : ''}{pk.origAbbr ? ` (via ${pk.origAbbr})` : ''}</span>
                              <span className="flex items-center gap-1 shrink-0 ml-1">
                                <span className="font-mono text-[10px] bg-neutral-100 border border-neutral-300 px-1.5 py-0.2 font-black">
                                  {pk.value} pts
                                </span>
                                <span className="text-red-600 opacity-0 group-hover:opacity-100 font-black text-[10px]">✕</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex justify-start">
                      <div className="bg-black text-white px-3 py-1 text-[11px] font-mono font-bold flex items-center gap-1.5 shadow-2xs">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Going to {teamA?.abbreviation || 'Team A'}</span>
                      </div>
                    </div>
                  </div>

                  {/* 5. TEAM B SUMMARY CARD (RIGHT) */}
                  <div className="w-full lg:w-[28%] bg-white border border-black p-3.5 flex flex-col justify-between shadow-2xs">
                    <div>
                      <div className="flex items-start gap-3 justify-end text-right">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap mb-1">
                            {totalTradeVolume > 0 && (
                              <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 border font-mono ${
                                teamBGrade.startsWith('A')
                                  ? 'bg-emerald-600 text-white border-emerald-800'
                                  : teamBGrade.startsWith('B')
                                    ? 'bg-amber-400 text-black border-black'
                                    : 'bg-red-600 text-white border-red-900'
                              }`}>
                                GRADE {teamBGrade}
                              </span>
                            )}
                            <span className="text-[10px] font-bold uppercase border border-black bg-white px-2 py-0.5 inline-block font-mono">
                              TEAM B
                            </span>
                          </div>
                          <h4 className="font-black text-sm md:text-base uppercase tracking-tight leading-snug text-black">
                            {teamB?.team_name || 'Team B'}
                          </h4>
                          <p className="text-[11px] text-neutral-700 font-sans font-bold mt-0.5 truncate">
                            Coach: {teamB?.coach_name || 'Front Office'}
                          </p>
                          {teamB?.discord_mention && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 bg-[#5865F2]/15 text-[#404EED] border border-[#5865F2]/40 text-[10px] font-mono font-bold">
                              Discord Tag: @{teamB.coach_name} ({teamB.discord_mention})
                            </span>
                          )}
                        </div>
                        {teamB?.logo_url ? (
                          <img
                            src={teamB.logo_url}
                            alt={teamB.team_name}
                            style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                            className="w-[100px] h-[100px] object-contain p-1 border border-black bg-white shrink-0"
                          />
                        ) : (
                          <div 
                            style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                            className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-xl shrink-0"
                          >
                            {teamB?.abbreviation || 'TM2'}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-black/15 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600">
                        <span>Players: {teamBPlayersVal} pts</span>
                        <span>Picks: {teamBPicksVal} pts</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-neutral-600 tracking-wider">OUTGOING TOTAL</span>
                        <div className="border border-black bg-white px-3 py-1 font-black font-mono text-base text-black shadow-2xs">
                          {teamBTotalVal} PTS
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {/* DETAILED TRADE BREAKDOWN STRIP */}
              {totalTradeVolume > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono bg-[#faf8f5] border border-black/25 p-2.5">
                  <div className="border border-black/15 bg-white px-2.5 py-1.5">
                    <div className="text-[9px] font-black uppercase text-neutral-500">
                      {teamA?.abbreviation || 'TEAM A'} SENDING BREAKDOWN
                    </div>
                    <div className="font-bold text-black mt-0.5">
                      {posSummary(teamASendingPlayers)} &bull; Avg OVR {avgOvr(teamASendingPlayers)} &bull; {teamASendingPicks.length} Picks
                    </div>
                    <div className="text-[10px] text-amber-800 font-bold truncate">
                      ⭐ Top: {topPieceLabel(teamASendingPlayers, teamASendingPicks)}
                    </div>
                  </div>
                  <div className="border border-black/15 bg-white px-2.5 py-1.5 text-center flex flex-col justify-center">
                    <div className="text-[9px] font-black uppercase text-neutral-500">NET VALUE IMPACT</div>
                    <div className="font-black text-xs mt-0.5">
                      {teamA?.abbreviation || 'A'}:{' '}
                      <span className={teamBTotalVal - teamATotalVal >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                        {teamBTotalVal - teamATotalVal >= 0 ? `+${teamBTotalVal - teamATotalVal}` : teamBTotalVal - teamATotalVal}
                      </span>{' '}
                      | {teamB?.abbreviation || 'B'}:{' '}
                      <span className={teamATotalVal - teamBTotalVal >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                        {teamATotalVal - teamBTotalVal >= 0 ? `+${teamATotalVal - teamBTotalVal}` : teamATotalVal - teamBTotalVal}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-600">Total Volume: {totalTradeVolume} PTS</div>
                  </div>
                  <div className="border border-black/15 bg-white px-2.5 py-1.5 md:text-right">
                    <div className="text-[9px] font-black uppercase text-neutral-500">
                      {teamB?.abbreviation || 'TEAM B'} SENDING BREAKDOWN
                    </div>
                    <div className="font-bold text-black mt-0.5">
                      {posSummary(teamBSendingPlayers)} &bull; Avg OVR {avgOvr(teamBSendingPlayers)} &bull; {teamBSendingPicks.length} Picks
                    </div>
                    <div className="text-[10px] text-amber-800 font-bold truncate">
                      ⭐ Top: {topPieceLabel(teamBSendingPlayers, teamBSendingPicks)}
                    </div>
                  </div>
                </div>
              )}

              {/* PROPORTIONAL VOLUME BALANCE METER */}
              <div>
                <div className="flex justify-between text-[11px] font-mono font-bold text-black mb-1">
                  <span>{teamA?.abbreviation || 'Team A'}: {teamATotalVal} pts ({teamATotalVal + teamBTotalVal > 0 ? Math.round((teamATotalVal / (teamATotalVal + teamBTotalVal)) * 100) : 50}%)</span>
                  <span>{teamB?.abbreviation || 'Team B'}: {teamBTotalVal} pts ({teamATotalVal + teamBTotalVal > 0 ? Math.round((teamBTotalVal / (teamATotalVal + teamBTotalVal)) * 100) : 50}%)</span>
                </div>
                <div className="w-full bg-white h-3.5 border-2 border-black overflow-hidden flex">
                  <div
                    className="bg-gradient-to-r from-emerald-700 to-black h-full transition-all duration-500"
                    style={{ width: `${teamATotalVal + teamBTotalVal > 0 ? (teamATotalVal / (teamATotalVal + teamBTotalVal)) * 100 : 50}%` }}
                  />
                  <div
                    className="bg-gradient-to-r from-amber-300 to-amber-500 h-full transition-all duration-500"
                    style={{ width: `${teamATotalVal + teamBTotalVal > 0 ? (teamBTotalVal / (teamATotalVal + teamBTotalVal)) * 100 : 50}%` }}
                  />
                </div>
              </div>

            </div>

            {/* DUAL TEAMS SIDE BY SIDE ROSTER WORKBENCH (2-COLUMN GRID) */}
            {loadingLeagueTeams ? (
              <div className="p-12 text-center bg-white border border-black font-bold uppercase text-xs">
                Loading teams & blended player ratings for {activeSimConfig.currentSeasonName}...
              </div>
            ) : leagueTeams.length === 0 ? (
              <div className="p-12 text-center bg-white border border-black font-bold uppercase text-xs text-red-700">
                No teams found for {activeSimConfig.currentSeasonName}.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">

                {/* ===================== TEAM A (LEFT COLUMN) ===================== */}
                <div className="border border-black bg-white p-4 shadow-sm flex flex-col">
                  {/* Header with Selector and 100x100 Logo */}
                  <div className="border-b border-black pb-3 mb-3 flex items-center gap-3">
                    {teamA?.logo_url ? (
                      <img
                        src={teamA.logo_url}
                        alt={teamA.team_name}
                        style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                        className="w-[100px] h-[100px] object-contain p-1 border border-black bg-white shadow-2xs"
                      />
                    ) : (
                      <div 
                        style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                        className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-lg shrink-0"
                      >
                        {teamA?.abbreviation || 'TM1'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-black/70 block">
                        Team A (Sender)
                      </label>
                      <select
                        value={teamAId}
                        onChange={(e) => setTeamAId(e.target.value)}
                        className="font-black uppercase text-sm bg-[#f4f1ea] border border-black w-full p-1.5 focus:outline-none cursor-pointer block mt-1"
                      >
                        {leagueTeams.map(t => (
                          <option key={t.team_id} value={t.team_id} disabled={String(t.team_id) === String(teamBId)}>
                            {t.team_name} ({t.abbreviation})
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-neutral-600 mt-1 uppercase font-bold truncate">
                        Coach: {teamA?.coach_name}
                      </p>
                    </div>
                  </div>

                  {/* Team A Roster & Draft Capital */}
                  <div className="space-y-3">
                    {/* Active Roster */}
                    <div>
                      <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5 border-b border-black/15 pb-1">
                        <span className="text-xs font-black uppercase flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          Active Roster ({teamARoster.length})
                        </span>

                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          {(['ALL', 'F', 'D', 'G'] as const).map(pos => (
                            <button
                              key={pos}
                              onClick={() => setPosFilterA(pos)}
                              className={`px-1.5 py-0.5 border transition cursor-pointer ${
                                posFilterA === pos
                                  ? 'bg-black text-white border-black font-black'
                                  : 'bg-neutral-100 border-neutral-300 hover:bg-neutral-200'
                              }`}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Search */}
                      <div className="relative mb-2">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          placeholder="Filter Team A roster..."
                          value={searchRosterA}
                          onChange={(e) => setSearchRosterA(e.target.value)}
                          className="w-full pl-8 pr-3 py-1 text-xs bg-[#f4f1ea] border border-black/30 font-sans focus:outline-none focus:border-black"
                        />
                        {searchRosterA && (
                          <button onClick={() => setSearchRosterA('')} className="absolute right-2.5 top-1.5 text-neutral-400 hover:text-black">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Roster Scroll */}
                      <div className="max-h-48 overflow-y-auto border border-black/20 divide-y divide-neutral-100 text-xs">
                        {filterRosterList(teamARoster, searchRosterA, posFilterA).length === 0 ? (
                          <div className="p-3 text-center text-neutral-400 italic text-[11px]">No matching players.</div>
                        ) : (
                          filterRosterList(teamARoster, searchRosterA, posFilterA).map(p => {
                            const isSelected = teamASendingPlayers.some(item => item.id === p.id);
                            return (
                              <div
                                key={p.id}
                                onClick={() => togglePlayerA(p)}
                                className={`flex items-center justify-between p-1.5 cursor-pointer transition ${
                                  isSelected ? 'bg-neutral-200 font-black' : 'hover:bg-neutral-50'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-4 text-[10px] font-mono text-neutral-500 uppercase font-bold shrink-0">{p.pos}</span>
                                  <span className="truncate font-sans font-semibold text-xs">{p.name}</span>
                                  {p.source_year && (
                                    <span className="text-[9px] font-mono bg-neutral-100 border border-neutral-300 px-1 rounded-xs shrink-0">
                                      '{String(p.source_year).slice(-2)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`font-mono px-1.5 py-0.2 text-[10px] ${getOvrColor(p.ovr)}`}>
                                    OVR {p.ovr}
                                  </span>
                                  <span className="text-xs font-black">{isSelected ? '✓' : '+'}</span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Draft Capital */}
                    <div>
                      <h5 className="text-[11px] font-black uppercase tracking-wider text-black/70 mb-1 border-b border-black/15 pb-0.5 flex items-center justify-between">
                        <span>Draft Capital (3 Future Seasons)</span>
                        <span className="text-[9px] font-mono text-neutral-500">
                          {activeSimConfig.draftRounds.length === 3 ? 'Rounds 1–3' : 'Rounds 1–2'}
                        </span>
                      </h5>
                      <div className="space-y-1.5">
                        {Object.entries(groupPicksByYear(teamAPicks)).map(([yr, yearPicks]) => (
                          <div key={yr} className="bg-neutral-50 p-1.5 border border-neutral-200">
                            <div className="text-[10px] font-black uppercase text-neutral-700 mb-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              <span>{yr} Draft Picks</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                              {yearPicks.map(pk => {
                                const isSelected = teamASendingPicks.some(item => item.id === pk.id);
                                return (
                                  <button
                                    key={pk.id}
                                    onClick={() => togglePickA(pk)}
                                    className={`p-1 text-left border text-[10px] font-bold transition flex justify-between items-center cursor-pointer ${
                                      isSelected
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white border-neutral-300 hover:border-black'
                                    }`}
                                  >
                                    <span>{pk.round} Rd{pk.pickNumber ? ` #${pk.pickNumber}` : ''}{pk.origAbbr ? ` (via ${pk.origAbbr})` : ''}</span>
                                    <span className="opacity-75 font-mono">+{pk.value}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ===================== TEAM B (RIGHT COLUMN) ===================== */}
                <div className="border border-black bg-white p-4 shadow-sm flex flex-col">
                  {/* Header with Selector and 100x100 Logo */}
                  <div className="border-b border-black pb-3 mb-3 flex items-center gap-3">
                    {teamB?.logo_url ? (
                      <img
                        src={teamB.logo_url}
                        alt={teamB.team_name}
                        style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                        className="w-[100px] h-[100px] object-contain shrink-0 p-1 border border-black bg-white shadow-2xs"
                      />
                    ) : (
                      <div 
                        style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                        className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-lg shrink-0"
                      >
                        {teamB?.abbreviation || 'TM2'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-black/70 block">
                        Team B (Sender)
                      </label>
                      <select
                        value={teamBId}
                        onChange={(e) => setTeamBId(e.target.value)}
                        className="font-black uppercase text-sm bg-[#f4f1ea] border border-black w-full p-1.5 focus:outline-none cursor-pointer block mt-1"
                      >
                        {leagueTeams.map(t => (
                          <option key={t.team_id} value={t.team_id} disabled={String(t.team_id) === String(teamAId)}>
                            {t.team_name} ({t.abbreviation})
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-neutral-600 mt-1 uppercase font-bold truncate">
                        Coach: {teamB?.coach_name}
                      </p>
                    </div>
                  </div>

                  {/* Team B Roster & Draft Capital */}
                  <div className="space-y-3">
                    {/* Active Roster */}
                    <div>
                      <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5 border-b border-black/15 pb-1">
                        <span className="text-xs font-black uppercase flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          Active Roster ({teamBRoster.length})
                        </span>

                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          {(['ALL', 'F', 'D', 'G'] as const).map(pos => (
                            <button
                              key={pos}
                              onClick={() => setPosFilterB(pos)}
                              className={`px-1.5 py-0.5 border transition cursor-pointer ${
                                posFilterB === pos
                                  ? 'bg-black text-white border-black font-black'
                                  : 'bg-neutral-100 border-neutral-300 hover:bg-neutral-200'
                              }`}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Search */}
                      <div className="relative mb-2">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          placeholder="Filter Team B roster..."
                          value={searchRosterB}
                          onChange={(e) => setSearchRosterB(e.target.value)}
                          className="w-full pl-8 pr-3 py-1 text-xs bg-[#f4f1ea] border border-black/30 font-sans focus:outline-none focus:border-black"
                        />
                        {searchRosterB && (
                          <button onClick={() => setSearchRosterB('')} className="absolute right-2.5 top-1.5 text-neutral-400 hover:text-black">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Roster Scroll */}
                      <div className="max-h-48 overflow-y-auto border border-black/20 divide-y divide-neutral-100 text-xs">
                        {filterRosterList(teamBRoster, searchRosterB, posFilterB).length === 0 ? (
                          <div className="p-3 text-center text-neutral-400 italic text-[11px]">No matching players.</div>
                        ) : (
                          filterRosterList(teamBRoster, searchRosterB, posFilterB).map(p => {
                            const isSelected = teamBSendingPlayers.some(item => item.id === p.id);
                            return (
                              <div
                                key={p.id}
                                onClick={() => togglePlayerB(p)}
                                className={`flex items-center justify-between p-1.5 cursor-pointer transition ${
                                  isSelected ? 'bg-neutral-200 font-black' : 'hover:bg-neutral-50'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-4 text-[10px] font-mono text-neutral-500 uppercase font-bold shrink-0">{p.pos}</span>
                                  <span className="truncate font-sans font-semibold text-xs">{p.name}</span>
                                  {p.source_year && (
                                    <span className="text-[9px] font-mono bg-neutral-100 border border-neutral-300 px-1 rounded-xs shrink-0">
                                      '{String(p.source_year).slice(-2)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`font-mono px-1.5 py-0.2 text-[10px] ${getOvrColor(p.ovr)}`}>
                                    OVR {p.ovr}
                                  </span>
                                  <span className="text-xs font-black">{isSelected ? '✓' : '+'}</span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Draft Capital */}
                    <div>
                      <h5 className="text-[11px] font-black uppercase tracking-wider text-black/70 mb-1 border-b border-black/15 pb-0.5 flex items-center justify-between">
                        <span>Draft Capital (3 Future Seasons)</span>
                        <span className="text-[9px] font-mono text-neutral-500">
                          {activeSimConfig.draftRounds.length === 3 ? 'Rounds 1–3' : 'Rounds 1–2'}
                        </span>
                      </h5>
                      <div className="space-y-1.5">
                        {Object.entries(groupPicksByYear(teamBPicks)).map(([yr, yearPicks]) => (
                          <div key={yr} className="bg-neutral-50 p-1.5 border border-neutral-200">
                            <div className="text-[10px] font-black uppercase text-neutral-700 mb-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              <span>{yr} Draft Picks</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                              {yearPicks.map(pk => {
                                const isSelected = teamBSendingPicks.some(item => item.id === pk.id);
                                return (
                                  <button
                                    key={pk.id}
                                    onClick={() => togglePickB(pk)}
                                    className={`p-1 text-left border text-[10px] font-bold transition flex justify-between items-center cursor-pointer ${
                                      isSelected
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white border-neutral-300 hover:border-black'
                                    }`}
                                  >
                                    <span>{pk.round} Rd{pk.pickNumber ? ` #${pk.pickNumber}` : ''}{pk.origAbbr ? ` (via ${pk.origAbbr})` : ''}</span>
                                    <span className="opacity-75 font-mono">+{pk.value}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TABS 2-6: LEAGUE-SPECIFIC HISTORICAL TRADE LEDGER (GAZETTE STYLE)         */}
        {/* ========================================================================= */}
        {activeTab !== 'simulator' && (
          <div className="space-y-4">

            {/* SORT & FILTER CONTROLLER BAR (STANDINGS STYLE) */}
            <div className="bg-[#ebd9c0]/40 border border-black/20 rounded-xs p-3 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
              
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase bg-black text-white px-2.5 py-1">
                  {activeTab === 'ALL' ? 'All Leagues' : `${activeTab} League Ledger`}
                </span>

                {/* Season Filter Dropdown */}
                <select
                  value={selectedSeasonFilter}
                  onChange={(e) => setSelectedSeasonFilter(e.target.value)}
                  className="bg-white border border-black text-xs font-bold uppercase px-2 py-1 cursor-pointer focus:outline-none font-sans"
                >
                  <option value="CURRENT">⚡ Current Season Only</option>
                  <option value="ALL">📚 All Historical Seasons</option>
                  {seasons
                    .filter(s => activeTab === 'ALL' || String(s.season_name || '').startsWith(activeTab))
                    .map(s => <option key={s.league_id} value={s.season_name}>{s.season_name}</option>)}
                </select>

                {/* Team / Franchise Filter Dropdown */}
                <select
                  value={selectedFranchiseFilter}
                  onChange={(e) => setSelectedFranchiseFilter(e.target.value)}
                  className="bg-white border border-black text-xs font-bold uppercase px-2 py-1 cursor-pointer focus:outline-none font-sans"
                >
                  <option value="ALL">🏢 All Franchises</option>
                  {Array.from(new Set(trades.flatMap(t => [t.team, t.team_1]).filter(Boolean)))
                    .sort((a, b) => a.localeCompare(b))
                    .map(tm => <option key={tm} value={tm}>{tm}</option>)}
                </select>

                {/* Sort Order Selector */}
                <div className="flex items-center border border-black divide-x divide-black text-xs font-bold uppercase bg-white">
                  <button
                    onClick={() => setLedgerSortOrder('NEWEST')}
                    className={`px-2.5 py-1 transition cursor-pointer ${ledgerSortOrder === 'NEWEST' ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}
                  >
                    Newest
                  </button>
                  <button
                    onClick={() => setLedgerSortOrder('BIGGEST')}
                    className={`px-2.5 py-1 transition cursor-pointer ${ledgerSortOrder === 'BIGGEST' ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}
                  >
                    Blockbusters
                  </button>
                  <button
                    onClick={() => setLedgerSortOrder('LOPSIDED')}
                    className={`px-2.5 py-1 transition cursor-pointer ${ledgerSortOrder === 'LOPSIDED' ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}
                  >
                    Fleeces
                  </button>
                </div>

                <span className="text-xs font-mono font-bold text-neutral-600 bg-white px-2 py-1 border border-black/20">
                  {filteredLeagueTrades.length} Confirmed Trades
                </span>
              </div>

              {/* Instant Search Bar */}
              <div className="relative w-full lg:w-64">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
                <input
                  className="w-full border border-black pl-8 pr-7 py-1 text-xs font-sans focus:outline-none bg-white"
                  placeholder="Search team or player..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1.5 text-neutral-400 hover:text-black cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* FULL HISTORICAL LEDGER: RETRO GAZETTE STYLE CARDS */}
            <div className="space-y-4">
              {loadingArchive ? (
                <p className="p-12 text-center italic text-xs uppercase font-bold bg-white border border-black">
                  Loading Trade Ledger...
                </p>
              ) : filteredLeagueTrades.length === 0 ? (
                <div className="p-12 text-center bg-white border border-black">
                  <Clock className="w-8 h-8 mx-auto mb-2 text-neutral-400" />
                  <p className="italic text-xs uppercase font-bold text-neutral-500">
                    No trades found matching active season / franchise filter.
                  </p>
                </div>
              ) : (
                filteredLeagueTrades.map((t, i) => {
                  const m1 = teamMetadata[String(t.team).trim().toUpperCase()];
                  const m2 = teamMetadata[String(t.team_1).trim().toUpperCase()];
                  const outcome = evaluateTradeOutcome(t);

                  const team1Name = m1?.name || t.team;
                  const team2Name = m2?.name || t.team_1;

                  const formatAssetHeadline = (item: any) => {
                    if (item.draftedPlayer && !item.draftedPlayer.wasPassed) {
                      return `${item.raw} (→ ${item.draftedPlayer.pos ? item.draftedPlayer.pos + ' ' : ''}${item.draftedPlayer.name})`;
                    }
                    return item.raw;
                  };

                  const t1AcquiredText = outcome.receivedByT1.items.map(formatAssetHeadline).join(', ') || 'No assets';
                  const t2AcquiredText = outcome.receivedByT2.items.map(formatAssetHeadline).join(', ') || 'No assets';

                  return (
                    <div 
                      key={i} 
                      className="bg-white text-black border border-black shadow-sm overflow-hidden"
                    >
                      {/* Top Header Bar */}
                      <div className="bg-black text-white px-3 py-2 border-b border-black flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-mono font-bold">
                          <span className="text-white font-black tracking-wider flex items-center gap-1">
                            <ArrowLeftRight className="w-3 h-3" />
                            TRADE
                          </span>
                          <span className="text-neutral-500">•</span>
                          <span className="text-neutral-200">Season {t.lg}</span>
                          <span className="text-neutral-500">•</span>
                          <span className="text-neutral-400">ID #{t["trade id"]}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold uppercase border ${outcome.verdict.color}`}>
                            <outcome.verdict.icon className="w-3 h-3" />
                            {outcome.verdict.label}
                          </span>
                        </div>
                      </div>

                      {/* Summary Headline Block */}
                      <div className="bg-[#f5f2eb] px-4 py-2.5 border-b border-black flex flex-col md:flex-row md:items-center justify-between gap-2">
                        <p className="text-xs md:text-sm font-serif font-bold text-black leading-relaxed">
                          The <strong className="underline">{team1Name}</strong> acquired{' '}
                          <span className="text-red-800 font-sans font-bold">{t1AcquiredText}</span> from the{' '}
                          <strong className="underline">{team2Name}</strong> for{' '}
                          <span className="text-blue-900 font-sans font-bold">{t2AcquiredText}</span>.
                        </p>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="bg-white border border-black px-2 py-0.5 text-[10px] font-mono text-black flex items-center gap-1">
                            <BarChart3 className="w-3 h-3" />
                            <span>Volume: <strong>{outcome.sentByT1.totalValue + outcome.sentByT2.totalValue} PTS</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* Dual Team Exchange Cards with 100x100 Logos */}
                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-black">
                        
                        {/* ================= TEAM 1 COLUMN ================= */}
                        <div className="p-3 bg-white flex flex-col justify-between">
                          <div>
                            {/* Team Header: 100x100 LOGO + NET IMPACT STATS */}
                            <div className="flex items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-black/10">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {m1?.logo ? (
                                  <img 
                                    src={m1.logo} 
                                    alt={team1Name} 
                                    style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                                    className="w-[100px] h-[100px] object-contain p-1 border border-black bg-[#fdfaf5] shrink-0" 
                                  />
                                ) : (
                                  <div 
                                    style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                                    className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-lg text-neutral-700 shrink-0" 
                                  >
                                    {m1?.abbr || t.team}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <h3 className="font-black text-sm text-black uppercase tracking-tight truncate">{team1Name}</h3>
                                  <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold">{m1?.abbr || t.team}</span>
                                </div>
                              </div>

                              <div className="text-right shrink-0 space-y-0.5">
                                <div className="flex items-center justify-end gap-1">
                                  <span className="text-[9px] uppercase font-mono text-neutral-600 font-bold">NET:</span>
                                  <span className={`px-1.5 py-0.2 text-[11px] font-mono font-black border ${
                                    outcome.netImpactT1 >= 0 
                                      ? 'bg-emerald-100 text-emerald-950 border-emerald-600' 
                                      : 'bg-red-100 text-red-950 border-red-600'
                                  }`}>
                                    {outcome.netImpactT1 >= 0 ? `+${outcome.netImpactT1} PTS` : `${outcome.netImpactT1} PTS`}
                                  </span>
                                </div>
                                <div className="text-[9px] font-mono text-neutral-500">
                                  Grade: <strong className="text-black text-xs">{outcome.gradeT1}</strong> ({outcome.t1Share}%)
                                </div>
                              </div>
                            </div>

                            {/* Acquired Assets Sub-Cards */}
                            <div className="space-y-1.5">
                              <p className="text-[9px] font-mono uppercase font-black tracking-wider text-black flex items-center gap-1">
                                <span>📥 ACQUIRED ASSETS ({outcome.receivedByT1.totalValue} PTS)</span>
                              </p>
                              {outcome.receivedByT1.items.length === 0 ? (
                                <div className="p-2 bg-neutral-50 border border-dashed border-neutral-300 text-neutral-400 text-xs italic text-center">
                                  No assets acquired.
                                </div>
                              ) : (
                                outcome.receivedByT1.items.map((item, idx) => {
                                  if (item.isPick && item.draftedPlayer) {
                                    return (
                                      <div 
                                        key={idx} 
                                        className="bg-[#fdfaf5] border border-black/20 p-2.5 shadow-xs hover:border-black/40 transition-all group"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 bg-black text-white border border-black flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                              <Sparkles className="w-4 h-4 text-amber-400" />
                                            </div>
                                            
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-xs font-sans font-bold text-black">
                                                  {item.pickYear ? `${item.pickYear} ` : ''}{item.pickRound}
                                                  {item.draftedPlayer.pickNumber ? ` (#${item.draftedPlayer.pickNumber})` : ''}
                                                </span>
                                                <span className="text-[9px] font-mono font-bold bg-amber-200 text-amber-950 px-1.5 py-0.2 border border-amber-500 uppercase tracking-tight">
                                                  🎯 Selection Made
                                                </span>
                                              </div>

                                              <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                                                {item.draftedPlayer.wasPassed ? (
                                                  <span className="text-[11px] font-mono text-neutral-500 italic">
                                                    Pick Passed (No Selection)
                                                  </span>
                                                ) : (
                                                  <>
                                                    <Link 
                                                      href={`/players?q=${encodeURIComponent(item.draftedPlayer.name)}`}
                                                      className="text-xs font-sans font-black text-blue-900 group-hover:underline flex items-center gap-1 uppercase"
                                                    >
                                                      <span>{item.draftedPlayer.pos ? `${item.draftedPlayer.pos} ` : ''}{item.draftedPlayer.name}</span>
                                                      <ArrowUpRight className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                                                    </Link>
                                                    {item.draftedPlayer.ovr && (
                                                      <span className="text-[10px] font-mono font-black bg-black text-white px-1 py-0.2">
                                                        OVR {item.draftedPlayer.ovr}
                                                      </span>
                                                    )}
                                                  </>
                                                )}
                                              </div>
                                            </div>
                                          </div>

                                          <div className="text-right shrink-0">
                                            <span className="text-[10px] font-mono font-black text-black bg-neutral-100 px-1.5 py-0.5 border border-neutral-300">
                                              {item.value} PTS
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div 
                                      key={idx} 
                                      className="bg-[#fbf9f5] border border-black/20 hover:border-black p-2 flex items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-6 h-6 bg-black text-white flex items-center justify-center font-bold text-xs shrink-0">
                                          {item.isPick ? <Calendar className="w-3 h-3 text-white" /> : <UserCheck className="w-3 h-3 text-white" />}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-sans font-bold text-black truncate">{item.raw}</p>
                                          <p className="text-[9px] font-mono text-neutral-500">
                                            {item.isPick ? `${item.pickYear || 'Future'} Draft Pick (Pending Selection)` : 'Roster Asset'}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <span className="text-[10px] font-mono font-black text-black bg-neutral-100 px-1.5 py-0.5 border border-neutral-300">
                                          {item.value} PTS
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="mt-3 pt-1.5 border-t border-black/10 text-[9px] font-mono text-neutral-500 flex justify-between">
                            <span>Sent: <strong>{outcome.sentByT1.totalValue} pts</strong></span>
                            <span>Acquired: <strong>{outcome.receivedByT1.totalValue} pts</strong></span>
                          </div>
                        </div>

                        {/* ================= TEAM 2 COLUMN ================= */}
                        <div className="p-3 bg-white flex flex-col justify-between">
                          <div>
                            {/* Team Header: 100x100 LOGO + NET IMPACT STATS */}
                            <div className="flex items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-black/10">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {m2?.logo ? (
                                  <img 
                                    src={m2.logo} 
                                    alt={team2Name} 
                                    style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                                    className="w-[100px] h-[100px] object-contain p-1 border border-black bg-[#fdfaf5] shrink-0" 
                                  />
                                ) : (
                                  <div 
                                    style={{ width: '100px', height: '100px', minWidth: '100px', minHeight: '100px' }}
                                    className="w-[100px] h-[100px] bg-neutral-100 border border-black flex items-center justify-center font-black text-lg text-neutral-700 shrink-0" 
                                  >
                                    {m2?.abbr || t.team_1}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <h3 className="font-black text-sm text-black uppercase tracking-tight truncate">{team2Name}</h3>
                                  <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold">{m2?.abbr || t.team_1}</span>
                                </div>
                              </div>

                              <div className="text-right shrink-0 space-y-0.5">
                                <div className="flex items-center justify-end gap-1">
                                  <span className="text-[9px] uppercase font-mono text-neutral-600 font-bold">NET:</span>
                                  <span className={`px-1.5 py-0.2 text-[11px] font-mono font-black border ${
                                    outcome.netImpactT2 >= 0 
                                      ? 'bg-emerald-100 text-emerald-950 border-emerald-600' 
                                      : 'bg-red-100 text-red-950 border-red-600'
                                  }`}>
                                    {outcome.netImpactT2 >= 0 ? `+${outcome.netImpactT2} PTS` : `${outcome.netImpactT2} PTS`}
                                  </span>
                                </div>
                                <div className="text-[9px] font-mono text-neutral-500">
                                  Grade: <strong className="text-black text-xs">{outcome.gradeT2}</strong> ({outcome.t2Share}%)
                                </div>
                              </div>
                            </div>

                            {/* Acquired Assets Sub-Cards */}
                            <div className="space-y-1.5">
                              <p className="text-[9px] font-mono uppercase font-black tracking-wider text-black flex items-center gap-1">
                                <span>📥 ACQUIRED ASSETS ({outcome.receivedByT2.totalValue} PTS)</span>
                              </p>
                              {outcome.receivedByT2.items.length === 0 ? (
                                <div className="p-2 bg-neutral-50 border border-dashed border-neutral-300 text-neutral-400 text-xs italic text-center">
                                  No assets acquired.
                                </div>
                              ) : (
                                outcome.receivedByT2.items.map((item, idx) => {
                                  if (item.isPick && item.draftedPlayer) {
                                    return (
                                      <div 
                                        key={idx} 
                                        className="bg-[#fdfaf5] border border-black/20 p-2.5 shadow-xs hover:border-black/40 transition-all group"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 bg-black text-white border border-black flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                              <Sparkles className="w-4 h-4 text-amber-400" />
                                            </div>
                                            
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-xs font-sans font-bold text-black">
                                                  {item.pickYear ? `${item.pickYear} ` : ''}{item.pickRound}
                                                  {item.draftedPlayer.pickNumber ? ` (#${item.draftedPlayer.pickNumber})` : ''}
                                                </span>
                                                <span className="text-[9px] font-mono font-bold bg-amber-200 text-amber-950 px-1.5 py-0.2 border border-amber-500 uppercase tracking-tight">
                                                  🎯 Selection Made
                                                </span>
                                              </div>

                                              <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                                                {item.draftedPlayer.wasPassed ? (
                                                  <span className="text-[11px] font-mono text-neutral-500 italic">
                                                    Pick Passed (No Selection)
                                                  </span>
                                                ) : (
                                                  <>
                                                    <Link 
                                                      href={`/players?q=${encodeURIComponent(item.draftedPlayer.name)}`}
                                                      className="text-xs font-sans font-black text-blue-900 group-hover:underline flex items-center gap-1 uppercase"
                                                    >
                                                      <span>{item.draftedPlayer.pos ? `${item.draftedPlayer.pos} ` : ''}{item.draftedPlayer.name}</span>
                                                      <ArrowUpRight className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                                                    </Link>
                                                    {item.draftedPlayer.ovr && (
                                                      <span className="text-[10px] font-mono font-black bg-black text-white px-1 py-0.2">
                                                        OVR {item.draftedPlayer.ovr}
                                                      </span>
                                                    )}
                                                  </>
                                                )}
                                              </div>
                                            </div>
                                          </div>

                                          <div className="text-right shrink-0">
                                            <span className="text-[10px] font-mono font-black text-black bg-neutral-100 px-1.5 py-0.5 border border-neutral-300">
                                              {item.value} PTS
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div 
                                      key={idx} 
                                      className="bg-[#fbf9f5] border border-black/20 hover:border-black p-2 flex items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-6 h-6 bg-black text-white flex items-center justify-center font-bold text-xs shrink-0">
                                          {item.isPick ? <Calendar className="w-3 h-3 text-white" /> : <UserCheck className="w-3 h-3 text-white" />}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-sans font-bold text-black truncate">{item.raw}</p>
                                          <p className="text-[9px] font-mono text-neutral-500">
                                            {item.isPick ? `${item.pickYear || 'Future'} Draft Pick (Pending Selection)` : 'Roster Asset'}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <span className="text-[10px] font-mono font-black text-black bg-neutral-100 px-1.5 py-0.5 border border-neutral-300">
                                          {item.value} PTS
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="mt-3 pt-1.5 border-t border-black/10 text-[9px] font-mono text-neutral-500 flex justify-between">
                            <span>Sent: <strong>{outcome.sentByT2.totalValue} pts</strong></span>
                            <span>Acquired: <strong>{outcome.receivedByT2.totalValue} pts</strong></span>
                          </div>
                        </div>

                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}