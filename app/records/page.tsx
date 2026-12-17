"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';

// ==========================================
// 1. LEAGUE & SEASON MAPPINGS WITH LOGOS
// ==========================================

const LEAGUES: { id: string; name: string; shortName: string; logoUrl?: string; fallbackUrl?: string }[] = [
  {
    id: 'ALL',
    name: 'All Leagues',
    shortName: 'ALL',
    logoUrl: ''
  },
  {
    id: 'W',
    name: 'W League',
    shortName: 'W',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/WN95HL.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/WN95HL.png'
  },
  {
    id: 'Q',
    name: 'The Q',
    shortName: 'Q',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/TheQ.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/TheQ.png'
  },
  {
    id: 'O',
    name: 'Original 6',
    shortName: 'O6',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Original6.png'
  },
  {
    id: 'V',
    name: 'Vintage',
    shortName: 'V',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/Vintage.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/Vintage.png'
  },
  {
    id: 'G',
    name: 'Golden Era',
    shortName: 'G',
    logoUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/images%20for%20site/GoldenEra.png',
    fallbackUrl: 'https://prdfunbzqsvqlyiwmuqp.supabase.co/storage/v1/object/public/awards/Golden%20Era.png'
  }
];

const SEASON_TYPES: Record<number, string> = {
  1: 'W', 2: 'W', 3: 'W', 4: 'W', 5: 'Q', 6: 'W', 7: 'Q', 8: 'Q', 9: 'W', 10: 'Q',
  11: 'W', 12: 'Q', 13: 'Q', 14: 'W', 15: 'Q', 16: 'G', 17: 'Q', 18: 'W', 19: 'Q', 20: 'V',
  21: 'Q', 22: 'W', 23: 'Q', 24: 'W', 25: 'Q', 26: 'Q', 27: 'Q', 28: 'W', 29: 'Q', 30: 'Q',
  31: 'W', 32: 'Q', 33: 'W', 34: 'Q', 35: 'W', 36: 'Q', 37: 'W', 38: 'W', 39: 'O', 40: 'W',
  41: 'W', 42: 'W', 43: 'W', 44: 'W', 45: 'W', 46: 'W', 47: 'W', 48: 'W', 49: 'W', 50: 'W',
  51: 'W', 52: 'W', 53: 'W', 54: 'O', 55: 'O', 56: 'O', 57: 'O', 58: 'O', 59: 'O', 60: 'O'
};

const SEASON_LABELS: Record<number, string> = {
  1: 'W01', 2: 'W02', 3: 'W03', 4: 'W04', 5: 'Q01', 6: 'W05', 7: 'Q02', 8: 'Q03', 9: 'W06', 10: 'Q04',
  11: 'W07', 12: 'Q05', 13: 'Q06', 14: 'W08', 15: 'Q07', 16: 'G01', 17: 'Q08', 18: 'W09', 19: 'Q09', 20: 'V01',
  21: 'Q10', 22: 'W10', 23: 'Q11', 24: 'W11', 25: 'Q12', 26: 'Q13', 27: 'Q14', 28: 'W12', 29: 'Q15', 30: 'Q16',
  31: 'W13', 32: 'Q17', 33: 'W14', 34: 'Q18', 35: 'W15', 36: 'Q19', 37: 'W16', 38: 'W17', 39: 'O01', 40: 'W18',
  41: 'W19', 42: 'W20', 43: 'W21', 44: 'W22', 45: 'W23', 46: 'W24', 47: 'W25', 48: 'W26', 49: 'W27', 50: 'W28',
  51: 'W29', 52: 'W30', 53: 'W31', 54: 'O02', 55: 'O03', 56: 'O04', 57: 'O05', 58: 'O06', 59: 'O07', 60: 'O08'
};

const getLeaguePrefix = (seasonId: number | string, seasonName?: string): string => {
  if (seasonName) {
    const trimmed = String(seasonName).trim().toUpperCase();
    if (trimmed.includes('ORIGINAL') || trimmed.startsWith('O6') || trimmed.startsWith('O')) return 'O';
    if (trimmed.includes('THE Q') || trimmed.startsWith('Q')) return 'Q';
    if (trimmed.includes('VINTAGE') || trimmed.startsWith('V')) return 'V';
    if (trimmed.includes('GOLDEN') || trimmed.startsWith('G')) return 'G';
    if (trimmed.includes('W LEAGUE') || trimmed.startsWith('W')) return 'W';
    const match = trimmed.match(/^[A-Z]+/);
    if (match && match[0]) return match[0];
  }
  const numId = Number(seasonId);
  if (!isNaN(numId) && SEASON_TYPES[numId]) return SEASON_TYPES[numId];
  return 'W';
};

const formatSeasonBadge = (seasonId: number | string, seasonNameMap?: Map<number, string>): string => {
  const numId = Number(seasonId);
  if (isNaN(numId) || numId <= 0) return String(seasonId || 'Career');
  if (SEASON_LABELS[numId]) return SEASON_LABELS[numId];
  const rawName = seasonNameMap?.get(numId);
  if (rawName) {
    const trimmed = rawName.trim();
    const match = trimmed.match(/^([A-Za-z]+)\s*(\d+)$/);
    if (match) {
      return `${match[1].toUpperCase()}${match[2].padStart(2, '0')}`;
    }
    if (/^[A-Za-z]\d+$/i.test(trimmed)) {
      return trimmed.toUpperCase();
    }
  }
  const type = getLeaguePrefix(numId, rawName);
  return `${type}${String(numId).padStart(2, '0')}`;
};

const DISPLAY_NAME_OVERRIDES: Record<string, string> = {
  'Martin St.Louis': 'Martin St. Louis',
  'P.A. Parenteau': 'P.A. Parenteau',
  'P.K. Subban': 'P.K. Subban',
  'T.J. Oshie': 'T.J. Oshie',
  'T.J. Brodie': 'T.J. Brodie',
  'J.T. Miller': 'J.T. Miller'
};

// Normalize player name so all entries of the same player across all seasons/ROMs/IDs merge into one
const normalizePlayerKey = (name: string): string => {
  const cleaned = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[.'’`\-_,]/g, ' ')
    .replace(/\s+/g, ' ');

  if (!cleaned) return '';

  const fullOverride: Record<string, string> = {
    'p a parenteau': 'paparenteau',
    'pierre alexandre parenteau': 'paparenteau',
    'pa parenteau': 'paparenteau',
    't j brodie': 'tjbrodie',
    'tj brodie': 'tjbrodie',
    't j oshie': 'tjoshie',
    'tj oshie': 'tjoshie',
    'p k subban': 'pksubban',
    'pk subban': 'pksubban',
    'j t miller': 'jtmiller',
    'jt miller': 'jtmiller',
    'jean sebastien giguere': 'jsgiguere',
    'j s giguere': 'jsgiguere',
    'js giguere': 'jsgiguere',
    'marc andre fleury': 'marcandrefleury',
    'marc edouard vlasic': 'marcedouardvlasic',
    'john ross roach': 'johnrossroach',
    'charley mcveigh': 'charliemcveigh',
    'charlie mcveigh': 'charliemcveigh',
    'martin st louis': 'martinstlouis'
  };
  if (fullOverride[cleaned]) return fullOverride[cleaned];

  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length < 2) return cleaned.replace(/[^a-z0-9]/g, '');

  const firstMap: Record<string, string> = {
    alexander: 'alex',
    michael: 'mike',
    matthew: 'matt',
    christopher: 'chris',
    nicholas: 'nick',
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

const isInvalidPlayerName = (name: string): boolean => {
  const c = String(name || '').trim();
  if (!c || c === '--' || c === '-') return true;
  const low = c.toLowerCase();
  if (
    low === 'n/a' ||
    low === 'unknown' ||
    low === 'unknown player' ||
    low === 'goalie' ||
    low === 'skater' ||
    low === 'player' ||
    low === 'none' ||
    /^player\s*#?\d+$/i.test(c) ||
    /^skater\s*#?\d+$/i.test(c) ||
    /^goalie\s*#?\d+$/i.test(c)
  ) {
    return true;
  }
  return false;
};

const SUB_CATEGORIES: Record<string, { id: string; label: string; unit: string; group: string; isSeasonHigh?: boolean; isGameHigh?: boolean; isAsc?: boolean }[]> = {
  points: [
    { id: 'total_points', label: 'Most Career Points', unit: 'PTS', group: 'points' },
    { id: 'max_season_points', label: 'Most Points, Single Season', unit: 'PTS', group: 'points', isSeasonHigh: true },
    { id: 'max_game_points', label: 'Most Points, Single Game', unit: 'PTS', group: 'points', isGameHigh: true }
  ],
  goals: [
    { id: 'total_goals', label: 'Most Career Goals', unit: 'Goals', group: 'goals' },
    { id: 'max_season_goals', label: 'Most Goals, Single Season', unit: 'Goals', group: 'goals', isSeasonHigh: true },
    { id: 'max_game_goals', label: 'Most Goals, Single Game', unit: 'Goals', group: 'goals', isGameHigh: true }
  ],
  assists: [
    { id: 'total_assists', label: 'Most Career Assists', unit: 'Assists', group: 'assists' },
    { id: 'max_season_assists', label: 'Most Assists, Single Season', unit: 'Assists', group: 'assists', isSeasonHigh: true },
    { id: 'max_game_assists', label: 'Most Assists, Single Game', unit: 'Assists', group: 'assists', isGameHigh: true }
  ],
  dominance: [
    { id: 'two_pt_games', label: 'Most 2+ Point Games', unit: 'Games', group: 'dominance' },
    { id: 'three_pt_games', label: 'Most 3+ Point Games', unit: 'Games', group: 'dominance' },
    { id: 'four_pt_games', label: 'Most 4+ Point Games', unit: 'Games', group: 'dominance' },
    { id: 'five_pt_games', label: 'Most 5+ Point Games', unit: 'Games', group: 'dominance' }
  ],
  games: [
    { id: 'total_games', label: 'Most Games Played, Career', unit: 'GP', group: 'games' },
    { id: 'total_shots', label: 'Most Career Shots on Goal', unit: 'SOG', group: 'games' },
    { id: 'total_pim', label: 'Most Career Penalty Minutes', unit: 'PIM', group: 'games' }
  ],
  goalie: [
    { id: 'goalie_wins', label: 'Most Career Wins (Goalie)', unit: 'W', group: 'goalie' },
    { id: 'goalie_shutouts', label: 'Most Career Shutouts', unit: 'SO', group: 'goalie' },
    { id: 'goalie_saves', label: 'Most Career Saves', unit: 'SV', group: 'goalie' },
    { id: 'goalie_games', label: 'Most Career Games Played (Goalie)', unit: 'GP', group: 'goalie' },
    { id: 'goalie_gaa', label: 'Lowest Career GAA (Min 30 GP)', unit: 'GAA', group: 'goalie', isAsc: true },
    { id: 'goalie_sv_pct', label: 'Highest Career SV% (Min 30 GP)', unit: 'SV%', group: 'goalie' },
    { id: 'max_season_goalie_wins', label: 'Most Wins, Single Season', unit: 'W', group: 'goalie', isSeasonHigh: true },
    { id: 'max_season_goalie_shutouts', label: 'Most Shutouts, Single Season', unit: 'SO', group: 'goalie', isSeasonHigh: true },
    { id: 'min_season_goalie_gaa', label: 'Lowest GAA, Single Season (Min 15 GP)', unit: 'GAA', group: 'goalie', isSeasonHigh: true, isAsc: true },
    { id: 'max_season_goalie_sv_pct', label: 'Highest SV%, Single Season (Min 15 GP)', unit: 'SV%', group: 'goalie', isSeasonHigh: true }
  ]
};

// Summary metrics to display on the quick single-line summary section
const SUMMARY_METRICS = [
  { id: 'total_points', label: 'Most Career Points', unit: 'PTS', group: 'points' },
  { id: 'total_goals', label: 'Most Career Goals', unit: 'Goals', group: 'goals' },
  { id: 'total_assists', label: 'Most Career Assists', unit: 'Assists', group: 'assists' },
  { id: 'max_season_points', label: 'Most Points, Single Season', unit: 'PTS', group: 'points' },
  { id: 'max_season_goals', label: 'Most Goals, Single Season', unit: 'Goals', group: 'goals' },
  { id: 'max_game_points', label: 'Most Points, Single Game', unit: 'PTS', group: 'points' },
  { id: 'two_pt_games', label: 'Most 2+ Point Games', unit: 'Games', group: 'dominance' },
  { id: 'five_pt_games', label: 'Most 5+ Point Games', unit: 'Games', group: 'dominance' },
  { id: 'total_games', label: 'Most Games Played', unit: 'GP', group: 'games' },
  { id: 'goalie_wins', label: 'Most Career Wins (Goalie)', unit: 'W', group: 'goalie' },
  { id: 'goalie_shutouts', label: 'Most Career Shutouts', unit: 'SO', group: 'goalie' },
  { id: 'goalie_saves', label: 'Most Career Saves', unit: 'SV', group: 'goalie' },
  { id: 'goalie_gaa', label: 'Lowest Career GAA (Min 30 GP)', unit: 'GAA', group: 'goalie' },
  { id: 'goalie_sv_pct', label: 'Highest Career SV% (Min 30 GP)', unit: 'SV%', group: 'goalie' },
  { id: 'max_season_goalie_wins', label: 'Most Wins, Single Season (Goalie)', unit: 'W', group: 'goalie' },
  { id: 'max_season_goalie_shutouts', label: 'Most Shutouts, Single Season (Goalie)', unit: 'SO', group: 'goalie' }
];

// ==========================================
// TEAM RECORD BOOK DEFINITIONS
// ==========================================

type TeamRecordGroup = 'standings' | 'offense' | 'defense' | 'special' | 'pergame' | 'misc';

type TeamRecordDef = {
  id: string;
  label: string;
  unit: string;
  key: string;
  dir: 'desc' | 'asc';
  kind: 'int' | 'diff' | 'pct' | 'avg';
  group: TeamRecordGroup;
  fullOnly?: boolean;
  minGp?: number;
  homeOnly?: boolean;
};

type TeamRecordCard = {
  id: string;
  label: string;
  unit: string;
  group: TeamRecordGroup;
  top: { rank: number; name: string; abbr: string; logo: string; valueText: string; scope: string }[];
};

type TeamScope = 'single' | 'game' | 'franchise';

const TEAM_GROUP_LABELS: Record<TeamRecordGroup, string> = {
  standings: 'Standings',
  offense: 'Offense',
  defense: 'Defense & Goaltending',
  special: 'Special Teams',
  pergame: 'Per Game',
  misc: 'Streaks & Style'
};

// Compact field aliases pulled from league_gamestats JSON (keeps the payload small)
const TEAM_GAME_SELECT = [
  'game_id', 'league_id', 'home_team_id', 'away_team_id', 'home_score', 'away_score',
  'hs:home_stats->>home_shots', 'as:away_stats->>away_shots',
  'hpg:home_stats->>home_pp_goals', 'apg:away_stats->>away_pp_goals',
  'hpo:home_stats->>home_pp_opps', 'apo:away_stats->>away_pp_opps',
  'hsh:home_stats->>home_sh_goals', 'ash:away_stats->>away_sh_goals',
  'hck:home_stats->>home_bodychecks', 'ack:away_stats->>away_bodychecks',
  'hfo:home_stats->>home_faceoff_won', 'afo:away_stats->>away_faceoff_won',
  'hbg:home_stats->>home_breakaway_goals', 'abg:away_stats->>away_breakaway_goals',
  'hog:home_stats->>home_onetimer_goals', 'aog:away_stats->>away_onetimer_goals',
  'hpa:home_stats->>home_pass_attempts', 'apa:away_stats->>away_pass_attempts',
  'hpc:home_stats->>home_pass_completions', 'apc:away_stats->>away_pass_completions'
].join(',');

const TEAM_SINGLE_SEASON_DEFS: TeamRecordDef[] = [
  // Standings
  { id: 'ss_pts', label: 'Most Points', unit: 'PTS', key: 'pts', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_w', label: 'Most Wins', unit: 'W', key: 'w', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_pct', label: 'Best Points %', unit: 'PTS%', key: 'ptsPct', dir: 'desc', kind: 'pct', group: 'standings', fullOnly: true },
  { id: 'ss_homew', label: 'Most Home Wins', unit: 'W', key: 'homeW', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_roadw', label: 'Most Road Wins', unit: 'W', key: 'awayW', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_l', label: 'Most Losses', unit: 'L', key: 'l', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_fewpts', label: 'Fewest Points', unit: 'PTS', key: 'pts', dir: 'asc', kind: 'int', group: 'standings', fullOnly: true },
  { id: 'ss_t', label: 'Most Ties', unit: 'T', key: 't', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'ss_otl', label: 'Most OT Losses', unit: 'OTL', key: 'otl', dir: 'desc', kind: 'int', group: 'standings' },
  // Offense
  { id: 'ss_gf', label: 'Most Goals For', unit: 'GF', key: 'gf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'ss_sf', label: 'Most Shots For', unit: 'SOG', key: 'sf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'ss_shpct', label: 'Best Shooting %', unit: 'SH%', key: 'shPct', dir: 'desc', kind: 'pct', group: 'offense', fullOnly: true },
  { id: 'ss_gd', label: 'Best Goal Differential', unit: 'GD', key: 'gd', dir: 'desc', kind: 'diff', group: 'offense' },
  { id: 'ss_brk', label: 'Most Breakaway Goals', unit: 'BRK G', key: 'brkG', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'ss_1x', label: 'Most One-Timer Goals', unit: '1X G', key: 'oneG', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'ss_fewgf', label: 'Fewest Goals For', unit: 'GF', key: 'gf', dir: 'asc', kind: 'int', group: 'offense', fullOnly: true },
  // Defense
  { id: 'ss_ga', label: 'Fewest Goals Against', unit: 'GA', key: 'ga', dir: 'asc', kind: 'int', group: 'defense', fullOnly: true },
  { id: 'ss_so', label: 'Most Shutouts', unit: 'SO', key: 'shutouts', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'ss_svpct', label: 'Best Save %', unit: 'SV%', key: 'svPct', dir: 'desc', kind: 'pct', group: 'defense', fullOnly: true },
  { id: 'ss_fewsa', label: 'Fewest Shots Against', unit: 'SA', key: 'sa', dir: 'asc', kind: 'int', group: 'defense', fullOnly: true },
  { id: 'ss_mostga', label: 'Most Goals Against', unit: 'GA', key: 'ga', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'ss_worstgd', label: 'Worst Goal Differential', unit: 'GD', key: 'gd', dir: 'asc', kind: 'diff', group: 'defense', fullOnly: true },
  // Special teams
  { id: 'ss_ppg', label: 'Most Power Play Goals', unit: 'PPG', key: 'ppG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'ss_pppct', label: 'Best Power Play %', unit: 'PP%', key: 'ppPct', dir: 'desc', kind: 'pct', group: 'special', fullOnly: true },
  { id: 'ss_pkpct', label: 'Best Penalty Kill %', unit: 'PK%', key: 'pkPct', dir: 'desc', kind: 'pct', group: 'special', fullOnly: true },
  { id: 'ss_shg', label: 'Most Shorthanded Goals', unit: 'SHG', key: 'shG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'ss_ppopp', label: 'Most Power Play Chances', unit: 'PPO', key: 'ppOpp', dir: 'desc', kind: 'int', group: 'special' },
  // Per game
  { id: 'ss_ptspg', label: 'Most Points Per Game', unit: 'PTS/G', key: 'ptsPg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_gfpg', label: 'Most Goals Per Game', unit: 'GF/G', key: 'gfpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_gapg', label: 'Fewest Goals Against Per Game', unit: 'GA/G', key: 'gapg', dir: 'asc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_sfpg', label: 'Most Shots Per Game', unit: 'SOG/G', key: 'sfpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_sapg', label: 'Fewest Shots Against Per Game', unit: 'SA/G', key: 'sapg', dir: 'asc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_sdpg', label: 'Best Shot Differential Per Game', unit: 'SD/G', key: 'sdpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_chkpg', label: 'Most Checks Per Game', unit: 'CHK/G', key: 'chkpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_ppgpg', label: 'Most PP Goals Per Game', unit: 'PPG/G', key: 'ppgpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  { id: 'ss_gdpg', label: 'Best Goal Differential Per Game', unit: 'GD/G', key: 'gdpg', dir: 'desc', kind: 'avg', group: 'pergame', fullOnly: true },
  // Streaks & style
  { id: 'ss_wstreak', label: 'Longest Win Streak', unit: 'GAMES', key: 'winStreak', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'ss_unbeaten', label: 'Longest Point Streak', unit: 'GAMES', key: 'pointStreak', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'ss_lstreak', label: 'Longest Losing Streak', unit: 'GAMES', key: 'loseStreak', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'ss_chk', label: 'Most Body Checks', unit: 'CHK', key: 'chk', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'ss_fopct', label: 'Best Faceoff %', unit: 'FO%', key: 'foPct', dir: 'desc', kind: 'pct', group: 'misc', fullOnly: true },
  { id: 'ss_passpct', label: 'Best Pass Completion %', unit: 'PASS%', key: 'passPct', dir: 'desc', kind: 'pct', group: 'misc', fullOnly: true },
  { id: 'ss_blowouts', label: 'Most Wins by 4+ Goals', unit: 'W', key: 'blowouts', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'ss_onegoal', label: 'Most One-Goal Wins', unit: 'W', key: 'oneGoalW', dir: 'desc', kind: 'int', group: 'misc' }
];

const TEAM_SINGLE_GAME_DEFS: TeamRecordDef[] = [
  { id: 'sg_gf', label: 'Most Goals in a Game', unit: 'G', key: 'gf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'sg_margin', label: 'Largest Margin of Victory', unit: 'GOALS', key: 'margin', dir: 'desc', kind: 'diff', group: 'offense' },
  { id: 'sg_combined', label: 'Most Combined Goals (Both Teams)', unit: 'G', key: 'combined', dir: 'desc', kind: 'int', group: 'offense', homeOnly: true },
  { id: 'sg_sf', label: 'Most Shots in a Game', unit: 'SOG', key: 'sf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'sg_brk', label: 'Most Breakaway Goals in a Game', unit: 'BRK G', key: 'brkG', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'sg_1x', label: 'Most One-Timer Goals in a Game', unit: '1X G', key: 'oneG', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'sg_sa', label: 'Fewest Shots Allowed in a Game', unit: 'SA', key: 'sa', dir: 'asc', kind: 'int', group: 'defense' },
  { id: 'sg_saves', label: 'Most Saves in a Game', unit: 'SV', key: 'saves', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'sg_shotsw', label: 'Most Shots Faced in a Win', unit: 'SA', key: 'saInWin', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'sg_ppg', label: 'Most Power Play Goals in a Game', unit: 'PPG', key: 'ppG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'sg_shg', label: 'Most Shorthanded Goals in a Game', unit: 'SHG', key: 'shG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'sg_ppo', label: 'Most Power Play Chances in a Game', unit: 'PPO', key: 'ppOpp', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'sg_chk', label: 'Most Body Checks in a Game', unit: 'CHK', key: 'chk', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'sg_fo', label: 'Most Faceoffs Won in a Game', unit: 'FOW', key: 'fow', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'sg_pass', label: 'Most Completed Passes in a Game', unit: 'PASS', key: 'passC', dir: 'desc', kind: 'int', group: 'misc' }
];

const TEAM_FRANCHISE_DEFS: TeamRecordDef[] = [
  { id: 'fr_w', label: 'Most All-Time Wins', unit: 'W', key: 'w', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'fr_pts', label: 'Most All-Time Points', unit: 'PTS', key: 'pts', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'fr_pct', label: 'Best All-Time Points %', unit: 'PTS%', key: 'ptsPct', dir: 'desc', kind: 'pct', group: 'standings', minGp: 100 },
  { id: 'fr_seasons', label: 'Most Seasons Played', unit: 'SEASONS', key: 'seasons', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'fr_gp', label: 'Most Games Played', unit: 'GP', key: 'gp', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'fr_l', label: 'Most All-Time Losses', unit: 'L', key: 'l', dir: 'desc', kind: 'int', group: 'standings' },
  { id: 'fr_gf', label: 'Most All-Time Goals For', unit: 'GF', key: 'gf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'fr_sf', label: 'Most All-Time Shots', unit: 'SOG', key: 'sf', dir: 'desc', kind: 'int', group: 'offense' },
  { id: 'fr_gd', label: 'Best All-Time Goal Differential', unit: 'GD', key: 'gd', dir: 'desc', kind: 'diff', group: 'offense' },
  { id: 'fr_so', label: 'Most All-Time Shutouts', unit: 'SO', key: 'shutouts', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'fr_ga', label: 'Most All-Time Goals Against', unit: 'GA', key: 'ga', dir: 'desc', kind: 'int', group: 'defense' },
  { id: 'fr_svpct', label: 'Best All-Time Save %', unit: 'SV%', key: 'svPct', dir: 'desc', kind: 'pct', group: 'defense', minGp: 100 },
  { id: 'fr_ppg', label: 'Most All-Time PP Goals', unit: 'PPG', key: 'ppG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'fr_pppct', label: 'Best All-Time Power Play %', unit: 'PP%', key: 'ppPct', dir: 'desc', kind: 'pct', group: 'special', minGp: 100 },
  { id: 'fr_pkpct', label: 'Best All-Time Penalty Kill %', unit: 'PK%', key: 'pkPct', dir: 'desc', kind: 'pct', group: 'special', minGp: 100 },
  { id: 'fr_shg', label: 'Most All-Time Shorthanded Goals', unit: 'SHG', key: 'shG', dir: 'desc', kind: 'int', group: 'special' },
  { id: 'fr_ptspg', label: 'Most Points Per Game (All-Time)', unit: 'PTS/G', key: 'ptsPg', dir: 'desc', kind: 'avg', group: 'pergame', minGp: 100 },
  { id: 'fr_gfpg', label: 'Most Goals Per Game (All-Time)', unit: 'GF/G', key: 'gfpg', dir: 'desc', kind: 'avg', group: 'pergame', minGp: 100 },
  { id: 'fr_gapg', label: 'Fewest Goals Against Per Game (All-Time)', unit: 'GA/G', key: 'gapg', dir: 'asc', kind: 'avg', group: 'pergame', minGp: 100 },
  { id: 'fr_sfpg', label: 'Most Shots Per Game (All-Time)', unit: 'SOG/G', key: 'sfpg', dir: 'desc', kind: 'avg', group: 'pergame', minGp: 100 },
  { id: 'fr_chkpg', label: 'Most Checks Per Game (All-Time)', unit: 'CHK/G', key: 'chkpg', dir: 'desc', kind: 'avg', group: 'pergame', minGp: 100 },
  { id: 'fr_chk', label: 'Most All-Time Body Checks', unit: 'CHK', key: 'chk', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'fr_brk', label: 'Most All-Time Breakaway Goals', unit: 'BRK G', key: 'brkG', dir: 'desc', kind: 'int', group: 'misc' },
  { id: 'fr_1x', label: 'Most All-Time One-Timer Goals', unit: '1X G', key: 'oneG', dir: 'desc', kind: 'int', group: 'misc' }
];


export default function RecordsPage() {
  const [selectedLeague, setSelectedLeague] = useState<string>('W');
  const [recordType, setRecordType] = useState<string>('points');
  const [specificRecord, setSpecificRecord] = useState<string>('total_points');

  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [approachingPlayers, setApproachingPlayers] = useState<any[]>([]);
  const [leaderboardLimit, setLeaderboardLimit] = useState<10 | 50>(10);
  const [activeTeamRecordModal, setActiveTeamRecordModal] = useState<{ card: TeamRecordCard; limit: 10 | 50 } | null>(null);
  const [summaryList, setSummaryList] = useState<any[]>([]);
  const [teamRecordWatch, setTeamRecordWatch] = useState<any[]>([]);
  const [paceWatchFilter, setPaceWatchFilter] = useState<'all' | 'team' | 'skater' | 'goalie'>('all');
  const [teamRecords, setTeamRecords] = useState<Record<TeamScope, TeamRecordCard[]>>({ single: [], game: [], franchise: [] });
  const [teamRecordScope, setTeamRecordScope] = useState<TeamScope>('single');
  const [teamRecordGroup, setTeamRecordGroup] = useState<TeamRecordGroup | 'all'>('all');
  const [teamGamesLoaded, setTeamGamesLoaded] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [masterEnriched, setMasterEnriched] = useState<boolean>(false);

  const archiveCacheRef = useRef<{
    loaded: boolean;
    masterLoaded: boolean;
    teamGameRows: any[];
    masterLoadingPromise: Promise<void> | null;
    apiRows: any[];
    masterRows: any[];
    teamsData: any[];
    leaguesData: any[];
    coachesData: any[];
    standingsData: any[];
    playerNameById: Map<number, string>;
    seasonPidToMeta: Map<string, { name: string; teamId: number }>;
  } | null>(null);

  // Helper to switch main category
  const handleRecordTypeChange = (newType: string) => {
    setRecordType(newType);
    const firstSubCat = SUB_CATEGORIES[newType]?.[0]?.id || 'total_points';
    setSpecificRecord(firstSubCat);
  };

  // Helper to switch specific record directly
  const handleSelectSpecificRecord = (recordId: string) => {
    setSpecificRecord(recordId);
    for (const [group, subs] of Object.entries(SUB_CATEGORIES)) {
      if (subs.some(s => s.id === recordId)) {
        setRecordType(group);
        break;
      }
    }
  };

  // 2. Fetch or Calculate Records from Supabase across ALL seasons
  useEffect(() => {
    let cancelled = false;

    async function fetchAllPaginated(
      table: string,
      selectCols = '*',
      waveSize = 5,
      maxRows = 60000,
      applyFilter?: (q: any) => any
    ): Promise<any[]> {
      const all: any[] = [];
      const pageSize = 1000;
      let offset = 0;

      const fetchPageWithRetry = async (from: number, to: number): Promise<{ data: any[] | null; done: boolean }> => {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            let query: any = supabase.from(table).select(selectCols);
            if (applyFilter) {
              query = applyFilter(query);
            }
            const res = await query.range(from, to);
            if (!res.error && Array.isArray(res.data)) {
              return { data: res.data, done: res.data.length < pageSize };
            }
            const errCode = String((res.error as any)?.code || (res.error as any)?.status || '');
            const errMsg = String((res.error as any)?.message || '');
            if (errCode === '416' || errCode === 'PGRST103' || errMsg.includes('Range Not Satisfiable')) {
              return { data: [], done: true };
            }
          } catch {
            // retry on transient network error
          }
          await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        }
        return { data: [], done: true };
      };

      while (offset < maxRows) {
        const promises: Promise<{ data: any[] | null; done: boolean }>[] = [];
        for (let i = 0; i < waveSize && offset + i * pageSize < maxRows; i++) {
          const from = offset + i * pageSize;
          const to = from + pageSize - 1;
          promises.push(fetchPageWithRetry(from, to));
        }

        const results = await Promise.all(promises);
        let reachedEnd = false;
        for (const res of results) {
          if (res.data && res.data.length > 0) {
            all.push(...res.data);
          }
          if (res.done || !res.data || res.data.length < pageSize) {
            reachedEnd = true;
            break;
          }
        }
        if (reachedEnd) break;
        offset += waveSize * pageSize;
      }

      return all;
    }

    async function fetchApiStatsAllSeasons(): Promise<any[]> {
      // Group seasons into 3-season chunks so each chunk is < 900 rows (OFFSET 0)
      // and Postgres pushes league_id IN (...) down to the index, avoiding the anon 3s statement timeout
      const seasonChunks: number[][] = [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
        [10, 11, 12],
        [13, 14, 15],
        [16, 17, 18],
        [19, 20, 21],
        [22, 23, 24],
        [25, 26, 27],
        [28, 29, 30],
        [31, 32, 33],
        [34, 35, 36],
        [37, 38, 39],
        [40, 41, 42, 43, 44, 45, 54, 55]
      ];

      const fetchChunk = async (ids: number[]): Promise<any[]> => {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await supabase
              .from('api_stats_with_names')
              .select('*')
              .in('league_id', ids)
              .range(0, 999);
            if (!res.error && Array.isArray(res.data)) {
              return res.data;
            }
          } catch {
            // retry
          }
          await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        }
        // Fallback: fetch each seasonId individually if a 3-season chunk timed out
        const singleRows: any[] = [];
        for (const id of ids) {
          try {
            const r = await supabase
              .from('api_stats_with_names')
              .select('*')
              .eq('league_id', id)
              .range(0, 999);
            if (!r.error && Array.isArray(r.data)) {
              singleRows.push(...r.data);
            }
          } catch {
            // ignore
          }
        }
        return singleRows;
      };

      const all: any[] = [];
      const concurrency = 3;
      for (let i = 0; i < seasonChunks.length; i += concurrency) {
        const batch = seasonChunks.slice(i, i + concurrency);
        const batchRes = await Promise.all(batch.map((c) => fetchChunk(c)));
        for (const rows of batchRes) {
          if (rows && rows.length > 0) {
            all.push(...rows);
          }
        }
      }
      return all;
    }

    async function ensureArchiveLoaded() {
      if (archiveCacheRef.current?.loaded) {
        return archiveCacheRef.current;
      }

      const [
        apiRows,
        teamsRes,
        leaguesRes,
        coachesRes,
        standingsRows
      ] = await Promise.all([
        fetchApiStatsAllSeasons(),
        Promise.resolve(
          supabase
            .from('league_teams')
            .select('team_id, team_name, abbreviation, logo_url, coach_id, league_id')
            .range(0, 4999)
        ).catch(() => ({ data: [] })),
        Promise.resolve(
          supabase.from('leagues').select('league_id, league_name, status, playoff_teams').range(0, 999)
        ).catch(() => ({ data: [] })),
        Promise.resolve(
          supabase.from('league_coaches').select('coach_id, coach_name').range(0, 999)
        ).catch(() => ({ data: [] })),
        fetchAllPaginated(
          'league_standings',
          'season_id, team_id, gp, w, l, t, otl, pts, gf, ga, gd, league_teams(team_id, team_name, abbreviation, logo_url)',
          3,
          5000
        )
      ]);

      const playerNameById = new Map<number, string>();
      const seasonPidToMeta = new Map<string, { name: string; teamId: number }>();

      apiRows.forEach((r: any) => {
        const pid = Number(r.player_id || 0);
        const sid = Number(r.league_id ?? r.season_id ?? 0);
        const name = String(r.player_name || r.name || '').trim();
        if (pid > 1 && name && !isInvalidPlayerName(name)) {
          const clean = DISPLAY_NAME_OVERRIDES[name] || name;
          playerNameById.set(pid, clean);
          if (sid > 0) {
            seasonPidToMeta.set(`${sid}_${pid}`, {
              name: clean,
              teamId: Number(r.team_id || 0)
            });
          }
        }
      });

      const cacheObj = {
        loaded: true,
        masterLoaded: false,
        masterLoadingPromise: null as Promise<void> | null,
        apiRows,
        masterRows: [] as any[],
        teamGameRows: [] as any[],
        teamsData: teamsRes?.data || [],
        leaguesData: leaguesRes?.data || [],
        coachesData: coachesRes?.data || [],
        standingsData: standingsRows || [],
        playerNameById,
        seasonPidToMeta
      };
      archiveCacheRef.current = cacheObj;

      // Kick off background fetch of multi-point games from league_player_stats_master per season chunk
      // so Single-Game Highs and 2+/3+/4+/5+ Point Game records populate without hitting statement timeouts
      cacheObj.masterLoadingPromise = (async () => {
        try {
          const allMultiPt: any[] = [];
          const mChunks: number[][] = [
            [1, 2], [4, 5], [6, 7], [8, 9], [10, 11], [12, 13], [14, 15],
            [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28],
            [29, 30], [31, 32], [33, 34], [35, 36], [37, 38], [39, 40]
          ];
          for (let i = 0; i < mChunks.length; i += 3) {
            const slice = mChunks.slice(i, i + 3);
            const batch = await Promise.all(
              slice.map(async (ids) => {
                const rows = await fetchAllPaginated(
                  'league_player_stats_master',
                  'game_id, league_id, team_id, player_id, pos_played, goals, assists',
                  3,
                  5000,
                  (q) =>
                    q
                      .in('league_id', ids)
                      .or('goals.gte.2,assists.gte.2,and(goals.gte.1,assists.gte.1)')
                );
                return rows;
              })
            );
            for (const r of batch) {
              if (r && r.length > 0) allMultiPt.push(...r);
            }
          }
          cacheObj.masterRows = allMultiPt;
          cacheObj.masterLoaded = true;
          setMasterEnriched(true);
        } catch {
          cacheObj.masterLoaded = true;
        }
      })();

      // Background fetch of every regular-season boxscore's team stats (shots, PP, checks, faceoffs...)
      // for the Team Records section: single-game records, per-game rates, streaks & special teams.
      (async () => {
        try {
          const rows = await fetchAllPaginated('league_gamestats', TEAM_GAME_SELECT, 4, 40000, (q) => q.order('game_id', { ascending: true }));
          cacheObj.teamGameRows = rows;
        } catch {
          cacheObj.teamGameRows = [];
        }
        setTeamGamesLoaded(true);
      })();

      return cacheObj;
    }

    async function loadRecordsData() {
      if (!archiveCacheRef.current?.loaded) {
        setLoading(true);
      }

      try {
        const archive = await ensureArchiveLoaded();
        const needsMasterImmediately =
          specificRecord.startsWith('max_game_') ||
          specificRecord.endsWith('_pt_games');
        if (needsMasterImmediately && !archive.masterLoaded && archive.masterLoadingPromise) {
          await archive.masterLoadingPromise;
        }
        if (cancelled) return;

        // Build season label & league prefix maps combining static maps + DB leagues table
        const dynamicSeasonLabels = new Map<number, string>();
        const dynamicSeasonPrefix = new Map<number, string>();
        Object.entries(SEASON_LABELS).forEach(([k, v]) => {
          const sid = Number(k);
          dynamicSeasonLabels.set(sid, v);
          dynamicSeasonPrefix.set(sid, getLeaguePrefix(sid));
        });
        archive.leaguesData.forEach((l: any) => {
          const sid = Number(l.league_id);
          if (!Number.isFinite(sid) || sid <= 0) return;
          const label = String(l.season_label || l.league_name || l.name || '').trim();
          if (label && !dynamicSeasonLabels.has(sid)) {
            dynamicSeasonLabels.set(sid, formatSeasonBadge(sid, new Map([[sid, label]])));
          }
          const lType = String(l.league_type || '').trim().toUpperCase();
          if (lType && ['W', 'Q', 'O', 'V', 'G'].includes(lType)) {
            dynamicSeasonPrefix.set(sid, lType);
          } else if (!dynamicSeasonPrefix.has(sid)) {
            dynamicSeasonPrefix.set(sid, getLeaguePrefix(sid, label));
          }
        });

        const getSeasonBadgeLocal = (seasonId: number | string | null | undefined): string => {
          if (seasonId === null || seasonId === undefined || seasonId === '') return 'Career';
          const num = Number(seasonId);
          if (!isNaN(num) && dynamicSeasonLabels.has(num)) return dynamicSeasonLabels.get(num)!;
          return formatSeasonBadge(seasonId);
        };

        const matchesSelectedLeague = (seasonId: number): boolean => {
          if (selectedLeague === 'ALL') return true;
          if (!Number.isFinite(seasonId) || seasonId <= 0) return false;
          const pref = dynamicSeasonPrefix.get(seasonId) || getLeaguePrefix(seasonId);
          return pref === selectedLeague;
        };

        // Team metadata lookup by team_id
        const teamById = new Map<number, { name: string; abbr: string; logo: string; seasonId: number }>();
        archive.teamsData.forEach((t: any) => {
          const tid = Number(t.team_id || 0);
          if (tid > 0) {
            teamById.set(tid, {
              name: String(t.team_name || `Team ${tid}`).trim(),
              abbr: String(t.abbreviation || '').trim(),
              logo: String(t.logo_url || '').trim(),
              seasonId: Number(t.league_id || 0)
            });
          }
        });

        // Build per-(season, team) GP map from standings to exclude teams that didn't play games
        const seasonsWithStandings = new Set<number>();
        const standingsGpBySeasonTeam = new Map<string, number>();
        (archive.standingsData || []).forEach((r: any) => {
          const sid = Number(r.season_id || 0);
          const tid = Number(r.team_id || 0);
          if (sid > 0 && tid > 0) {
            seasonsWithStandings.add(sid);
            standingsGpBySeasonTeam.set(`${sid}_${tid}`, Number(r.gp || 0));
          }
        });

        const isExcludedTeamSeason = (
          sid: number,
          tid: number,
          rawName?: string,
          rawAbbr?: string
        ): boolean => {
          if (!sid) return false;
          const sBadge = getSeasonBadgeLocal(sid);
          const tm = tid > 0 ? teamById.get(tid) : undefined;
          const name = String(rawName || tm?.name || '').trim().toLowerCase();
          const abbr = String(rawAbbr || tm?.abbr || '').trim().toUpperCase();

          if (sBadge === 'W01' || sid === 1) {
            if (
              tid === 20 ||
              tid === 3 ||
              name.includes('sugar valley') ||
              name.includes('binghamton') ||
              name.includes('binghampton') ||
              abbr === 'SVF' ||
              abbr === 'BGM'
            ) {
              return true;
            }
          }

          if (tid > 0 && seasonsWithStandings.has(sid)) {
            const gp = standingsGpBySeasonTeam.get(`${sid}_${tid}`);
            if (gp === undefined || gp <= 0) {
              return true;
            }
          }

          return false;
        };

        // Canonical display name per normalized player key (prefer clean full names)
        const canonicalNameByKey = new Map<string, string>();
        const registerDisplayName = (rawName: string) => {
          const clean = DISPLAY_NAME_OVERRIDES[rawName.trim()] || rawName.trim();
          if (!clean || isInvalidPlayerName(clean)) return '';
          const pKey = normalizePlayerKey(clean);
          if (!pKey) return '';
          const existing = canonicalNameByKey.get(pKey);
          if (!existing || (clean.length > existing.length && !clean.includes('.'))) {
            canonicalNameByKey.set(pKey, clean);
          }
          return pKey;
        };

        // STAGE 1A: Aggregate api_stats_with_names per (pKey, seasonId) across all teams & positions
        type SeasonTeamBucket = {
          gp: number;
          goals: number;
          assists: number;
          points: number;
          shots: number;
          pim: number;
          twoPt: number;
          threePt: number;
          fourPt: number;
          fivePt: number;
          teamName: string;
          teamLogo: string;
        };

        const apiPerPlayerSeasonTeam = new Map<string, Map<string, SeasonTeamBucket>>();
        const goaliePerPlayerSeason = new Map<string, {
          pKey: string;
          seasonId: number;
          gp: number;
          wins: number;
          shutouts: number;
          saves: number;
          shotsAgainst: number;
          toiMinutes: number;
          gaaWeighted: number;
          svPctWeighted: number;
          teams: string[];
          logos: string[];
        }>();

        archive.apiRows.forEach((row: any) => {
          const sid = Number(row.league_id ?? row.season_id ?? 0);
          if (!sid || !matchesSelectedLeague(sid)) return;
          const rowTid = Number(row.team_id || 0);
          if (isExcludedTeamSeason(sid, rowTid, row.team_name)) return;

          const pos = String(row.pos ?? row.position ?? row.pos_played ?? '').trim().toUpperCase();

          const pid = Number(row.player_id || 0);
          let rawName = String(row.player_name || row.name || '').trim();
          if ((!rawName || isInvalidPlayerName(rawName)) && pid > 1) {
            rawName =
              archive.seasonPidToMeta.get(`${sid}_${pid}`)?.name ||
              archive.playerNameById.get(pid) ||
              '';
          }
          if (!rawName || isInvalidPlayerName(rawName)) return;

          if (pos === 'G') {
            const gGp = Number(row.gp ?? row.games_played ?? 0);
            if (gGp <= 0) return;
            const gKey = registerDisplayName(rawName);
            if (!gKey) return;
            const gsKey = `${gKey}__${sid}`;
            const tmMeta = rowTid > 0 ? teamById.get(rowTid) : undefined;
            const tName = String(tmMeta?.abbr || row.team_name || tmMeta?.name || '').trim();
            const tLogo = String(row.logo_url || tmMeta?.logo || '').trim();
            const gWins = Number(row.wins || 0);
            const gSo = Number(row.shutouts || 0);
            const gSaves = Number(row.total_saves || 0);
            const gSa = Number(row.total_shots_against || 0);
            const gToi = Number(row.toi_minutes || 0);
            const gGaa = Number(row.gaa || 0);
            const gSv = Number(row.sv_pct || 0);
            const curG = goaliePerPlayerSeason.get(gsKey) || {
              pKey: gKey,
              seasonId: sid,
              gp: 0,
              wins: 0,
              shutouts: 0,
              saves: 0,
              shotsAgainst: 0,
              toiMinutes: 0,
              gaaWeighted: 0,
              svPctWeighted: 0,
              teams: [],
              logos: []
            };
            curG.gp += gGp;
            curG.wins += gWins;
            curG.shutouts += gSo;
            curG.saves += gSaves;
            curG.shotsAgainst += gSa;
            curG.toiMinutes += gToi;
            curG.gaaWeighted += gGaa * gGp;
            curG.svPctWeighted += gSv * gGp;
            if (tName && !curG.teams.includes(tName)) curG.teams.push(tName);
            if (tLogo && !curG.logos.includes(tLogo)) curG.logos.push(tLogo);
            goaliePerPlayerSeason.set(gsKey, curG);
            return;
          }

          const gp = Number(row.gp ?? row.games_played ?? 0);
          const goals = Number(row.total_goals ?? row.goals ?? 0);
          const assists = Number(row.total_assists ?? row.assists ?? 0);
          const points = Number(row.total_points ?? row.points ?? goals + assists);
          const shots = Number(row.total_sog ?? row.shots ?? row.sog ?? 0);
          const pim = Number(row.total_pim ?? row.pim ?? 0);
          const twoPt = Number(row.two_pt_games ?? 0);
          const threePt = Number(row.three_pt_games ?? 0);
          const fourPt = Number(row.four_pt_games ?? 0);
          const fivePt = Number(row.five_pt_games ?? 0);

          // Ignore placeholder player_id 25000 (Jay Mazur 0-stat dummy bench entries across 19 teams)
          if (pid === 25000 && points <= 0 && goals <= 0 && assists <= 0) {
            return;
          }
          if (gp <= 0 && goals <= 0 && assists <= 0 && points <= 0 && shots <= 0 && pim <= 0) {
            return;
          }

          const pKey = registerDisplayName(rawName);
          if (!pKey) return;

          const tid = Number(row.team_id || 0);
          const tmMeta = tid > 0 ? teamById.get(tid) : undefined;
          const tName = String(tmMeta?.abbr || row.team_name || tmMeta?.name || '').trim();
          const tLogo = String(row.logo_url || tmMeta?.logo || '').trim();
          // Include position in bucket key so a player who played both F and D on the same team has both rows summed
          const teamPosKey = `${(tName || (tid > 0 ? `tid_${tid}` : 'default')).toLowerCase()}__${pos || 'S'}`;

          const psKey = `${pKey}__${sid}`;
          if (!apiPerPlayerSeasonTeam.has(psKey)) {
            apiPerPlayerSeasonTeam.set(psKey, new Map());
          }
          const teamMap = apiPerPlayerSeasonTeam.get(psKey)!;
          const existing = teamMap.get(teamPosKey);
          if (!existing) {
            teamMap.set(teamPosKey, {
              gp,
              goals,
              assists,
              points,
              shots,
              pim,
              twoPt,
              threePt,
              fourPt,
              fivePt,
              teamName: tName,
              teamLogo: tLogo
            });
          } else {
            existing.gp = Math.max(existing.gp, gp);
            existing.goals = Math.max(existing.goals, goals);
            existing.assists = Math.max(existing.assists, assists);
            existing.points = Math.max(existing.points, points, existing.goals + existing.assists);
            existing.shots = Math.max(existing.shots, shots);
            existing.pim = Math.max(existing.pim, pim);
            existing.twoPt = Math.max(existing.twoPt, twoPt);
            existing.threePt = Math.max(existing.threePt, threePt);
            existing.fourPt = Math.max(existing.fourPt, fourPt);
            existing.fivePt = Math.max(existing.fivePt, fivePt);
            if (!existing.teamName && tName) existing.teamName = tName;
            if (!existing.teamLogo && tLogo) existing.teamLogo = tLogo;
          }
        });

        type SeasonAgg = {
          pKey: string;
          seasonId: number;
          gp: number;
          goals: number;
          assists: number;
          points: number;
          shots: number;
          pim: number;
          twoPt: number;
          threePt: number;
          fourPt: number;
          fivePt: number;
          maxGamePoints: number;
          maxGameGoals: number;
          maxGameAssists: number;
          teams: string[];
          logos: string[];
        };

        const mergedPlayerSeasons = new Map<string, SeasonAgg>();

        apiPerPlayerSeasonTeam.forEach((teamMap, psKey) => {
          const [pKey, sidStr] = psKey.split('__');
          const seasonId = Number(sidStr);
          let gp = 0;
          let goals = 0;
          let assists = 0;
          let points = 0;
          let shots = 0;
          let pim = 0;
          let twoPt = 0;
          let threePt = 0;
          let fourPt = 0;
          let fivePt = 0;
          const teams: string[] = [];
          const logos: string[] = [];

          teamMap.forEach((b) => {
            gp += b.gp;
            goals += b.goals;
            assists += b.assists;
            points += Math.max(b.points, b.goals + b.assists);
            shots += b.shots;
            pim += b.pim;
            twoPt += b.twoPt;
            threePt += b.threePt;
            fourPt += b.fourPt;
            fivePt += b.fivePt;
            if (b.teamName && !teams.includes(b.teamName)) teams.push(b.teamName);
            if (b.teamLogo && !logos.includes(b.teamLogo)) logos.push(b.teamLogo);
          });

          mergedPlayerSeasons.set(psKey, {
            pKey,
            seasonId,
            gp,
            goals,
            assists,
            points,
            shots,
            pim,
            twoPt,
            threePt,
            fourPt,
            fivePt,
            maxGamePoints: 0,
            maxGameGoals: 0,
            maxGameAssists: 0,
            teams,
            logos
          });
        });

        // STAGE 1B: Enrich multi-point game counts & single-game highs from league_player_stats_master
        // Deduplicate by (pKey, seasonId, gameId) so duplicate boxscore entries aren't counted twice
        const masterGamesByPlayerSeason = new Map<
          string,
          {
            pKey: string;
            seasonId: number;
            seenGames: Set<string>;
            twoPt: number;
            threePt: number;
            fourPt: number;
            fivePt: number;
            maxGamePoints: number;
            maxGameGoals: number;
            maxGameAssists: number;
            teams: string[];
            logos: string[];
          }
        >();

        archive.masterRows.forEach((row: any, idx: number) => {
          const sid = Number(row.league_id ?? row.season_id ?? 0);
          if (!sid || !matchesSelectedLeague(sid)) return;

          const pos = String(row.pos_played ?? row.pos ?? '').trim().toUpperCase();
          if (pos === 'G') return;

          const pid = Number(row.player_id || 0);
          const rowTid = Number(row.team_id || archive.seasonPidToMeta.get(`${sid}_${pid}`)?.teamId || 0);
          if (isExcludedTeamSeason(sid, rowTid, row.team_name)) return;
          let rawName = String(row.player_name || '').trim();
          if ((!rawName || isInvalidPlayerName(rawName)) && pid > 1) {
            rawName =
              archive.seasonPidToMeta.get(`${sid}_${pid}`)?.name ||
              archive.playerNameById.get(pid) ||
              '';
          }
          if (!rawName || isInvalidPlayerName(rawName)) return;

          const pKey = registerDisplayName(rawName);
          if (!pKey) return;

          const psKey = `${pKey}__${sid}`;
          const gId = row.game_id != null ? String(row.game_id) : `row_${idx}`;

          if (!masterGamesByPlayerSeason.has(psKey)) {
            masterGamesByPlayerSeason.set(psKey, {
              pKey,
              seasonId: sid,
              seenGames: new Set<string>(),
              twoPt: 0,
              threePt: 0,
              fourPt: 0,
              fivePt: 0,
              maxGamePoints: 0,
              maxGameGoals: 0,
              maxGameAssists: 0,
              teams: [],
              logos: []
            });
          }

          const bucket = masterGamesByPlayerSeason.get(psKey)!;
          if (bucket.seenGames.has(gId)) return;
          bucket.seenGames.add(gId);

          const gGoals = Number(row.goals || 0);
          const gAssists = Number(row.assists || 0);
          const gPoints = Number(row.points ?? gGoals + gAssists);

          if (gPoints >= 2) bucket.twoPt += 1;
          if (gPoints >= 3) bucket.threePt += 1;
          if (gPoints >= 4) bucket.fourPt += 1;
          if (gPoints >= 5) bucket.fivePt += 1;

          if (gPoints > bucket.maxGamePoints) bucket.maxGamePoints = gPoints;
          if (gGoals > bucket.maxGameGoals) bucket.maxGameGoals = gGoals;
          if (gAssists > bucket.maxGameAssists) bucket.maxGameAssists = gAssists;

          const tid = Number(row.team_id || archive.seasonPidToMeta.get(`${sid}_${pid}`)?.teamId || 0);
          const tmMeta = tid > 0 ? teamById.get(tid) : undefined;
          const tAbbrOrName = tmMeta?.abbr || tmMeta?.name;
          if (tAbbrOrName && !bucket.teams.includes(tAbbrOrName)) {
            bucket.teams.push(tAbbrOrName);
          }
          if (tmMeta?.logo && !bucket.logos.includes(tmMeta.logo)) {
            bucket.logos.push(tmMeta.logo);
          }
        });

        // Merge Stage 1B (multi-point & single-game highs) into Stage 1A (api season rows)
        masterGamesByPlayerSeason.forEach((mBucket, psKey) => {
          const existing = mergedPlayerSeasons.get(psKey);
          if (existing) {
            existing.twoPt = Math.max(existing.twoPt, mBucket.twoPt);
            existing.threePt = Math.max(existing.threePt, mBucket.threePt);
            existing.fourPt = Math.max(existing.fourPt, mBucket.fourPt);
            existing.fivePt = Math.max(existing.fivePt, mBucket.fivePt);
            existing.maxGamePoints = Math.max(existing.maxGamePoints, mBucket.maxGamePoints);
            existing.maxGameGoals = Math.max(existing.maxGameGoals, mBucket.maxGameGoals);
            existing.maxGameAssists = Math.max(existing.maxGameAssists, mBucket.maxGameAssists);
            mBucket.teams.forEach((t) => {
              if (t && !existing.teams.includes(t)) existing.teams.push(t);
            });
            mBucket.logos.forEach((l) => {
              if (l && !existing.logos.includes(l)) existing.logos.push(l);
            });
          }
        });

        // STAGE 2: Combine all seasons for each player (pKey) into ONE unified career entry
        const playerAggMap = new Map<string, any>();

        // Sort seasons chronologically so team history & season badges accumulate in order
        const sortedSeasonEntries = Array.from(mergedPlayerSeasons.values()).sort(
          (a, b) => a.seasonId - b.seasonId
        );

        sortedSeasonEntries.forEach((sRow) => {
          const { pKey, seasonId } = sRow;
          const displayName = canonicalNameByKey.get(pKey) || pKey;
          const sBadge = getSeasonBadgeLocal(seasonId);

          if (!playerAggMap.has(pKey)) {
            playerAggMap.set(pKey, {
              player_key: pKey,
              player_name: displayName,
              teams: [...sRow.teams],
              team_logos: [...sRow.logos],
              first_season: sBadge,
              last_season: sBadge,
              seasons_played: [seasonId],
              total_points: sRow.points,
              total_goals: sRow.goals,
              total_assists: sRow.assists,
              total_games: sRow.gp,
              total_shots: sRow.shots,
              total_pim: sRow.pim,
              two_pt_games: sRow.twoPt,
              three_pt_games: sRow.threePt,
              four_pt_games: sRow.fourPt,
              five_pt_games: sRow.fivePt,
              max_season_points: sRow.points,
              max_season_points_season: sBadge,
              max_season_goals: sRow.goals,
              max_season_goals_season: sBadge,
              max_season_assists: sRow.assists,
              max_season_assists_season: sBadge,
              max_game_points: sRow.maxGamePoints,
              max_game_points_season: sRow.maxGamePoints > 0 ? sBadge : '',
              max_game_goals: sRow.maxGameGoals,
              max_game_goals_season: sRow.maxGameGoals > 0 ? sBadge : '',
              max_game_assists: sRow.maxGameAssists,
              max_game_assists_season: sRow.maxGameAssists > 0 ? sBadge : ''
            });
          } else {
            const cur = playerAggMap.get(pKey);
            cur.player_name = canonicalNameByKey.get(pKey) || cur.player_name;

            sRow.teams.forEach((t) => {
              if (t && !cur.teams.includes(t)) cur.teams.push(t);
            });
            sRow.logos.forEach((l) => {
              if (l && !cur.team_logos.includes(l)) cur.team_logos.push(l);
            });

            cur.total_points += sRow.points;
            cur.total_goals += sRow.goals;
            cur.total_assists += sRow.assists;
            cur.total_games += sRow.gp;
            cur.total_shots += sRow.shots;
            cur.total_pim += sRow.pim;
            cur.two_pt_games += sRow.twoPt;
            cur.three_pt_games += sRow.threePt;
            cur.four_pt_games += sRow.fourPt;
            cur.five_pt_games += sRow.fivePt;

            if (sRow.points > cur.max_season_points) {
              cur.max_season_points = sRow.points;
              cur.max_season_points_season = sBadge;
            }
            if (sRow.goals > cur.max_season_goals) {
              cur.max_season_goals = sRow.goals;
              cur.max_season_goals_season = sBadge;
            }
            if (sRow.assists > cur.max_season_assists) {
              cur.max_season_assists = sRow.assists;
              cur.max_season_assists_season = sBadge;
            }

            if (sRow.maxGamePoints > cur.max_game_points) {
              cur.max_game_points = sRow.maxGamePoints;
              cur.max_game_points_season = sBadge;
            }
            if (sRow.maxGameGoals > cur.max_game_goals) {
              cur.max_game_goals = sRow.maxGameGoals;
              cur.max_game_goals_season = sBadge;
            }
            if (sRow.maxGameAssists > cur.max_game_assists) {
              cur.max_game_assists = sRow.maxGameAssists;
              cur.max_game_assists_season = sBadge;
            }

            if (!cur.seasons_played.includes(seasonId)) {
              cur.seasons_played.push(seasonId);
            }
            const minS = Math.min(...cur.seasons_played);
            const maxS = Math.max(...cur.seasons_played);
            cur.first_season = getSeasonBadgeLocal(minS);
            cur.last_season = getSeasonBadgeLocal(maxS);
          }
        });

        // Convert Map to array
        const aggregatedList = Array.from(playerAggMap.values());

        // STAGE 2B: Combine all seasons for each goalie (pKey) into career + single-season highs
        const goalieAggMap = new Map<string, any>();
        Array.from(goaliePerPlayerSeason.values())
          .sort((a, b) => a.seasonId - b.seasonId)
          .forEach((gRow) => {
            const { pKey, seasonId } = gRow;
            const displayName = canonicalNameByKey.get(pKey) || pKey;
            const sBadge = getSeasonBadgeLocal(seasonId);
            const seasonGaa =
              gRow.toiMinutes > 0 && gRow.shotsAgainst > 0
                ? ((gRow.shotsAgainst - gRow.saves) * 15) / gRow.toiMinutes
                : gRow.gp > 0
                  ? gRow.gaaWeighted / gRow.gp
                  : 0;
            const seasonSv =
              gRow.shotsAgainst > 0
                ? gRow.saves / gRow.shotsAgainst
                : gRow.gp > 0
                  ? gRow.svPctWeighted / gRow.gp
                  : 0;

            const cur = goalieAggMap.get(pKey) || {
              player_key: pKey,
              player_name: displayName,
              teams: [] as string[],
              team_logos: [] as string[],
              first_season: sBadge,
              last_season: sBadge,
              seasons_played: [] as number[],
              goalie_games: 0,
              goalie_wins: 0,
              goalie_shutouts: 0,
              goalie_saves: 0,
              goalie_sa: 0,
              goalie_toi: 0,
              goalie_gaa_weighted: 0,
              goalie_sv_weighted: 0,
              max_season_goalie_wins: 0,
              max_season_goalie_wins_season: '',
              max_season_goalie_shutouts: 0,
              max_season_goalie_shutouts_season: '',
              min_season_goalie_gaa: 0,
              min_season_goalie_gaa_season: '',
              max_season_goalie_sv_pct: 0,
              max_season_goalie_sv_pct_season: ''
            };

            cur.player_name = canonicalNameByKey.get(pKey) || cur.player_name;
            gRow.teams.forEach((t) => { if (t && !cur.teams.includes(t)) cur.teams.push(t); });
            gRow.logos.forEach((l) => { if (l && !cur.team_logos.includes(l)) cur.team_logos.push(l); });

            cur.goalie_games += gRow.gp;
            cur.goalie_wins += gRow.wins;
            cur.goalie_shutouts += gRow.shutouts;
            cur.goalie_saves += gRow.saves;
            cur.goalie_sa += gRow.shotsAgainst;
            cur.goalie_toi += gRow.toiMinutes;
            cur.goalie_gaa_weighted += gRow.gaaWeighted;
            cur.goalie_sv_weighted += gRow.svPctWeighted;

            if (gRow.wins > cur.max_season_goalie_wins) {
              cur.max_season_goalie_wins = gRow.wins;
              cur.max_season_goalie_wins_season = sBadge;
            }
            if (gRow.shutouts > cur.max_season_goalie_shutouts) {
              cur.max_season_goalie_shutouts = gRow.shutouts;
              cur.max_season_goalie_shutouts_season = sBadge;
            }
            if (gRow.gp >= 15 && seasonGaa > 0 && (cur.min_season_goalie_gaa === 0 || seasonGaa < cur.min_season_goalie_gaa)) {
              cur.min_season_goalie_gaa = Number(seasonGaa.toFixed(2));
              cur.min_season_goalie_gaa_season = sBadge;
            }
            if (gRow.gp >= 15 && seasonSv > 0 && seasonSv > cur.max_season_goalie_sv_pct) {
              cur.max_season_goalie_sv_pct = Number(seasonSv.toFixed(3));
              cur.max_season_goalie_sv_pct_season = sBadge;
            }

            if (!cur.seasons_played.includes(seasonId)) cur.seasons_played.push(seasonId);
            const minS = Math.min(...cur.seasons_played);
            const maxS = Math.max(...cur.seasons_played);
            cur.first_season = getSeasonBadgeLocal(minS);
            cur.last_season = getSeasonBadgeLocal(maxS);
            goalieAggMap.set(pKey, cur);
          });

        const goalieAggList = Array.from(goalieAggMap.values()).map((g) => {
          const careerGaa =
            g.goalie_games >= 30
              ? (g.goalie_toi > 0 && g.goalie_sa > 0
                  ? ((g.goalie_sa - g.goalie_saves) * 15) / g.goalie_toi
                  : g.goalie_gaa_weighted / g.goalie_games)
              : 0;
          const careerSv =
            g.goalie_games >= 30
              ? (g.goalie_sa > 0 ? g.goalie_saves / g.goalie_sa : g.goalie_sv_weighted / g.goalie_games)
              : 0;
          return {
            ...g,
            goalie_gaa: careerGaa > 0 ? Number(careerGaa.toFixed(2)) : 0,
            goalie_sv_pct: careerSv > 0 ? Number(careerSv.toFixed(3)) : 0
          };
        });

        // Determine latest active season in scope so we can flag active players approaching Top 10 / Top 50
        let latestActiveSeasonId = 0;
        archive.apiRows.forEach((row: any) => {
          const sid = Number(row.league_id ?? row.season_id ?? 0);
          if (sid > latestActiveSeasonId && matchesSelectedLeague(sid)) {
            latestActiveSeasonId = sid;
          }
        });

        // Helper to get formatted value & record season for any metric
        const getMetricRecordList = (metricKey: string) => {
          const isGoalieMetric = metricKey.includes('goalie_');
          const isSeasonStat = metricKey.startsWith('max_season_') || metricKey.startsWith('min_season_');
          const isGameStat = metricKey.startsWith('max_game_');
          const isAscMetric = metricKey === 'goalie_gaa' || metricKey === 'min_season_goalie_gaa';
          const isGaaMetric = metricKey.endsWith('_gaa');
          const isSvMetric = metricKey.endsWith('_sv_pct');

          const baseSource = isGoalieMetric ? goalieAggList : aggregatedList;
          const list = [...baseSource].filter(p => (Number(p[metricKey]) || 0) > 0);

          list.sort((a, b) => {
            const av = Number(a[metricKey]) || 0;
            const bv = Number(b[metricKey]) || 0;
            const diff = isAscMetric ? av - bv : bv - av;
            if (diff !== 0) return diff;
            return isGoalieMetric
              ? (Number(b.goalie_games) || 0) - (Number(a.goalie_games) || 0)
              : (Number(b.total_points) || 0) - (Number(a.total_points) || 0);
          });

          return list.map((row, idx) => {
            const seasonsCount = Array.isArray(row.seasons_played) ? row.seasons_played.length : 1;
            let recordSeason = 'Career';
            if (isSeasonStat) {
              recordSeason = row[`${metricKey}_season`] || row.last_season || 'Season';
            } else if (isGameStat) {
              recordSeason = row[`${metricKey}_season`] || row.last_season || 'Single Game';
            } else {
              const spanText =
                row.first_season === row.last_season
                  ? row.first_season
                  : `${row.first_season} - ${row.last_season}`;
              recordSeason = `${seasonsCount} ${seasonsCount === 1 ? 'Season' : 'Seasons'} (${spanText})`;
            }

            const rawVal = Number(row[metricKey] ?? 0);
            const displayVal = isGaaMetric
              ? rawVal.toFixed(2)
              : isSvMetric
                ? rawVal.toFixed(3).replace(/^0/, '')
                : rawVal;

            return {
              rank: idx + 1,
              player_name: row.player_name,
              teams:
                Array.isArray(row.teams) && row.teams.length > 0
                  ? row.teams.join(', ')
                  : 'League Alumni',
              team_logo: row.team_logos?.[row.team_logos.length - 1] || row.team_logos?.[0] || '',
              value: displayVal,
              raw_value: rawVal,
              is_active: Array.isArray(row.seasons_played) && latestActiveSeasonId > 0 && row.seasons_played.includes(latestActiveSeasonId),
              is_asc: isAscMetric,
              is_gaa: isGaaMetric,
              is_sv: isSvMetric,
              record_season: recordSeason,
              first_season: row.first_season,
              last_season: row.last_season,
              seasons_count: seasonsCount
            };
          });
        };

        // D. Build Leaderboard for Current Specific Record (store up to Top 50 + active approaching players)
        const fullRanked = getMetricRecordList(specificRecord);
        setLeaderboard(fullRanked.slice(0, 50));
        setApproachingPlayers(fullRanked.filter((r) => r.is_active));

        // E. Build Summary Cards across all key metrics
        const summaries = SUMMARY_METRICS.map(m => {
          const topList = getMetricRecordList(m.id);
          const topOne = topList[0] || null;

          return {
            id: m.id,
            label: m.label,
            unit: m.unit,
            group: m.group,
            holder: topOne?.player_name || 'No Record',
            teams: topOne?.teams || '-',
            team_logo: topOne?.team_logo || '',
            value: topOne?.value ?? 0,
            record_season: topOne?.record_season || 'Career'
          };
        });

        setSummaryList(summaries);

        // F. Compute Team Record Book Watch (Active Season Teams on Track to Beat Single-Season Records)
        try {
          const targetSeasonIds: number[] = [];
          dynamicSeasonPrefix.forEach((pref, sid) => {
            if (selectedLeague === 'ALL' || pref === selectedLeague) {
              targetSeasonIds.push(sid);
            }
          });

          const allStandings = archive.standingsData || [];
          const allTeams = archive.teamsData || [];
          const coachById = new Map<number, string>();
          (archive.coachesData || []).forEach((c: any) => {
            if (c.coach_id != null && c.coach_name) {
              coachById.set(Number(c.coach_id), String(c.coach_name).trim());
            }
          });

          const standingsSeasonsInScope = Array.from(
            new Set(
              allStandings
                .map((r: any) => Number(r.season_id || 0))
                .filter((sid: number) => sid > 0 && matchesSelectedLeague(sid))
            )
          ).sort((a, b) => b - a);

          const activeSeasonId =
            standingsSeasonsInScope[0] ||
            (targetSeasonIds.length > 0 ? Math.max(...targetSeasonIds) : 40);

          const resolveTeamMeta = (row: any) => {
            const tid = Number(row?.team_id || 0);
            const lt = Array.isArray(row?.league_teams) ? row.league_teams[0] : row?.league_teams;
            const tm = allTeams.find((t: any) => Number(t.team_id) === tid);
            const name = lt?.team_name || tm?.team_name || `Team ${tid}`;
            const abbr = lt?.abbreviation || tm?.abbreviation || `TM${tid}`;
            const logo = lt?.logo_url || tm?.logo_url || '';
            const coach = (tm?.coach_id && coachById.get(Number(tm.coach_id))) || 'Assigned Coach';
            return { tid, name, abbr, logo, coach };
          };

          const curRows = allStandings.filter((r: any) => {
            const sid = Number(r.season_id || 0);
            const lt = Array.isArray(r?.league_teams) ? r.league_teams[0] : r?.league_teams;
            return (
              sid === activeSeasonId &&
              Number(r.gp || 0) >= 5 &&
              !isExcludedTeamSeason(sid, Number(r.team_id || 0), lt?.team_name, lt?.abbreviation)
            );
          });
          const histRows = allStandings.filter((r: any) => {
            const sid = Number(r.season_id || 0);
            const lt = Array.isArray(r?.league_teams) ? r.league_teams[0] : r?.league_teams;
            return (
              sid !== activeSeasonId &&
              Number(r.gp || 0) >= 20 &&
              matchesSelectedLeague(sid) &&
              !isExcludedTeamSeason(sid, Number(r.team_id || 0), lt?.team_name, lt?.abbreviation)
            );
          });

          const maxGpCur = curRows.reduce((m: number, r: any) => Math.max(m, Number(r.gp || 0)), 0);
          const targetGp = Math.max(maxGpCur, 56);

          let recPts = { val: 92, holder: 'Historical Record', season: 'W17' };
          let recWins = { val: 45, holder: 'Historical Record', season: 'W17' };
          let recGf = { val: 218, holder: 'Historical Record', season: 'W17' };
          let recGd = { val: 112, holder: 'Historical Record', season: 'W17' };
          let recGag = { val: 1.62, holder: 'Historical Record', season: 'W17' };

          if (histRows.length > 0) {
            const topPts = [...histRows].sort((a, b) => Number(b.pts || 0) - Number(a.pts || 0))[0];
            if (topPts && Number(topPts.pts) > 0) {
              const m = resolveTeamMeta(topPts);
              recPts = { val: Number(topPts.pts), holder: `${m.name} (${m.abbr})`, season: getSeasonBadgeLocal(topPts.season_id) };
            }
            const topW = [...histRows].sort((a, b) => Number(b.w || 0) - Number(a.w || 0))[0];
            if (topW && Number(topW.w) > 0) {
              const m = resolveTeamMeta(topW);
              recWins = { val: Number(topW.w), holder: `${m.name} (${m.abbr})`, season: getSeasonBadgeLocal(topW.season_id) };
            }
            const topGf = [...histRows].sort((a, b) => Number(b.gf || 0) - Number(a.gf || 0))[0];
            if (topGf && Number(topGf.gf) > 0) {
              const m = resolveTeamMeta(topGf);
              recGf = { val: Number(topGf.gf), holder: `${m.name} (${m.abbr})`, season: getSeasonBadgeLocal(topGf.season_id) };
            }
            const topGd = [...histRows].sort(
              (a, b) => (Number(b.gf || 0) - Number(b.ga || 0)) - (Number(a.gf || 0) - Number(a.ga || 0))
            )[0];
            if (topGd && Number(topGd.gf || 0) - Number(topGd.ga || 0) > 0) {
              const m = resolveTeamMeta(topGd);
              recGd = {
                val: Number(topGd.gf || 0) - Number(topGd.ga || 0),
                holder: `${m.name} (${m.abbr})`,
                season: getSeasonBadgeLocal(topGd.season_id)
              };
            }
            const topGag = [...histRows]
              .filter((r: any) => Number(r.gp || 0) >= 25 && Number(r.ga || 0) > 0)
              .sort((a, b) => Number(a.ga) / Number(a.gp) - Number(b.ga) / Number(b.gp))[0];
            if (topGag) {
              const m = resolveTeamMeta(topGag);
              recGag = {
                val: Number((Number(topGag.ga) / Number(topGag.gp)).toFixed(2)),
                holder: `${m.name} (${m.abbr})`,
                season: getSeasonBadgeLocal(topGag.season_id)
              };
            }
          }

          const watchList: any[] = [];
          const activeSeasonBadge = getSeasonBadgeLocal(activeSeasonId);

          if (curRows.length > 0) {
            const byPts = [...curRows].sort(
              (a, b) => Number(b.pts || 0) / Number(b.gp || 1) - Number(a.pts || 0) / Number(a.gp || 1)
            )[0];
            if (byPts) {
              const m = resolveTeamMeta(byPts);
              const gp = Math.max(1, Number(byPts.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const curVal = Number(byPts.pts || 0);
              const projVal = Math.round((curVal / gp) * tGp);
              watchList.push({
                category: 'Most Points, Single Season (Team)',
                season: activeSeasonBadge,
                teamName: m.name,
                teamAbbr: m.abbr,
                teamLogo: m.logo,
                coach: m.coach,
                currentText: `${curVal} PTS (${gp} GP)`,
                paceText: `${projVal} PTS (${tGp} GP)`,
                recordText: `${recPts.val} PTS`,
                holderText: `${recPts.holder} • ${recPts.season}`,
                onTrack: projVal >= recPts.val,
                broken: curVal > recPts.val
              });
            }

            const byWins = [...curRows].sort(
              (a, b) => Number(b.w || 0) / Number(b.gp || 1) - Number(a.w || 0) / Number(a.gp || 1)
            )[0];
            if (byWins) {
              const m = resolveTeamMeta(byWins);
              const gp = Math.max(1, Number(byWins.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const curVal = Number(byWins.w || 0);
              const projVal = Math.round((curVal / gp) * tGp);
              watchList.push({
                category: 'Most Wins, Single Season (Team)',
                season: activeSeasonBadge,
                teamName: m.name,
                teamAbbr: m.abbr,
                teamLogo: m.logo,
                coach: m.coach,
                currentText: `${curVal} W (${gp} GP)`,
                paceText: `${projVal} W (${tGp} GP)`,
                recordText: `${recWins.val} W`,
                holderText: `${recWins.holder} • ${recWins.season}`,
                onTrack: projVal >= recWins.val,
                broken: curVal > recWins.val
              });
            }

            const byGd = [...curRows].sort(
              (a, b) =>
                (Number(b.gf || 0) - Number(b.ga || 0)) / Number(b.gp || 1) -
                (Number(a.gf || 0) - Number(a.ga || 0)) / Number(a.gp || 1)
            )[0];
            if (byGd) {
              const m = resolveTeamMeta(byGd);
              const gp = Math.max(1, Number(byGd.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const curVal = Number(byGd.gf || 0) - Number(byGd.ga || 0);
              const projVal = Math.round((curVal / gp) * tGp);
              watchList.push({
                category: 'Best Goal Differential, Single Season',
                season: activeSeasonBadge,
                teamName: m.name,
                teamAbbr: m.abbr,
                teamLogo: m.logo,
                coach: m.coach,
                currentText: `+${curVal} GD (${gp} GP)`,
                paceText: `+${projVal} GD (${tGp} GP)`,
                recordText: `+${recGd.val} GD`,
                holderText: `${recGd.holder} • ${recGd.season}`,
                onTrack: projVal >= recGd.val,
                broken: curVal > recGd.val
              });
            }

            const byGf = [...curRows].sort(
              (a, b) => Number(b.gf || 0) / Number(b.gp || 1) - Number(a.gf || 0) / Number(a.gp || 1)
            )[0];
            if (byGf) {
              const m = resolveTeamMeta(byGf);
              const gp = Math.max(1, Number(byGf.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const curVal = Number(byGf.gf || 0);
              const projVal = Math.round((curVal / gp) * tGp);
              watchList.push({
                category: 'Most Goals For, Single Season (Team)',
                season: activeSeasonBadge,
                teamName: m.name,
                teamAbbr: m.abbr,
                teamLogo: m.logo,
                coach: m.coach,
                currentText: `${curVal} GF (${(curVal / gp).toFixed(2)}/G)`,
                paceText: `${projVal} GF (${tGp} GP)`,
                recordText: `${recGf.val} GF`,
                holderText: `${recGf.holder} • ${recGf.season}`,
                onTrack: projVal >= recGf.val,
                broken: curVal > recGf.val
              });
            }

            const byGag = [...curRows].sort(
              (a, b) => Number(a.ga || 0) / Number(a.gp || 1) - Number(b.ga || 0) / Number(b.gp || 1)
            )[0];
            if (byGag) {
              const m = resolveTeamMeta(byGag);
              const gp = Math.max(1, Number(byGag.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const curGa = Number(byGag.ga || 0);
              const curGagVal = Number((curGa / gp).toFixed(2));
              const projGa = Math.round((curGa / gp) * tGp);
              watchList.push({
                category: 'Lowest Goals Against / Game (Team)',
                season: activeSeasonBadge,
                teamName: m.name,
                teamAbbr: m.abbr,
                teamLogo: m.logo,
                coach: m.coach,
                currentText: `${curGagVal.toFixed(2)} GA/G (${curGa} GA)`,
                paceText: `${projGa} GA (${tGp} GP)`,
                recordText: `${recGag.val.toFixed(2)} GA/G`,
                holderText: `${recGag.holder} • ${recGag.season}`,
                onTrack: curGagVal <= recGag.val,
                broken: false
              });
            }
          }

          // Tag team entries and append Skater + Goalie active-season pace watch
          watchList.forEach((w) => {
            w.kind = 'team';
          });

          const curSkaters = sortedSeasonEntries.filter(
            (s) => s.seasonId === activeSeasonId && s.gp >= 3
          );
          const histSkaters = sortedSeasonEntries.filter(
            (s) => s.seasonId !== activeSeasonId && s.gp >= 15
          );
          const skaterCategories: {
            label: string;
            unit: string;
            getValue: (s: any) => number;
          }[] = [
            { label: 'Most Points (Skater)', unit: 'PTS', getValue: (s) => Number(s.points || 0) },
            { label: 'Most Goals (Skater)', unit: 'G', getValue: (s) => Number(s.goals || 0) },
            { label: 'Most Assists (Skater)', unit: 'A', getValue: (s) => Number(s.assists || 0) },
            { label: 'Most Shots (Skater)', unit: 'SOG', getValue: (s) => Number(s.shots || 0) },
            { label: 'Most PIM (Skater)', unit: 'PIM', getValue: (s) => Number(s.pim || 0) },
          ];
          if (curSkaters.length > 0 && histSkaters.length > 0) {
            skaterCategories.forEach((cat) => {
              const histTop = [...histSkaters].sort((a, b) => cat.getValue(b) - cat.getValue(a))[0];
              const curTop = [...curSkaters].sort(
                (a, b) => cat.getValue(b) / Math.max(1, b.gp) - cat.getValue(a) / Math.max(1, a.gp)
              )[0];
              if (!histTop || !curTop) return;
              const recVal = cat.getValue(histTop);
              const curVal = cat.getValue(curTop);
              if (recVal <= 0 || curVal <= 0) return;
              const gp = Math.max(1, Number(curTop.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const projVal = Math.round((curVal / gp) * tGp);
              const curName = canonicalNameByKey.get(curTop.pKey) || curTop.pKey;
              const histName = canonicalNameByKey.get(histTop.pKey) || histTop.pKey;
              const histAbbr = histTop.teams[0] || 'LG';
              const curAbbr = curTop.teams[curTop.teams.length - 1] || curTop.teams[0] || 'LG';
              const curLogo = curTop.logos[curTop.logos.length - 1] || curTop.logos[0] || '';
              watchList.push({
                kind: 'skater',
                category: cat.label,
                season: activeSeasonBadge,
                teamName: curName,
                teamAbbr: curAbbr,
                teamLogo: curLogo,
                coach: `${gp} GP`,
                currentText: `${curVal} ${cat.unit} (${gp} GP)`,
                paceText: `${projVal} ${cat.unit} (${tGp} GP)`,
                recordText: `${recVal} ${cat.unit}`,
                holderText: `${histName} (${histAbbr}) • ${getSeasonBadgeLocal(histTop.seasonId)}`,
                onTrack: projVal >= recVal,
                broken: curVal > recVal
              });
            });
          }

          const allGoalieSeasons = Array.from(goaliePerPlayerSeason.values());
          const curGoalies = allGoalieSeasons.filter(
            (g) => g.seasonId === activeSeasonId && g.gp >= 3
          );
          const histGoalies = allGoalieSeasons.filter(
            (g) => g.seasonId !== activeSeasonId && g.gp >= 15
          );
          if (curGoalies.length > 0 && histGoalies.length > 0) {
            const goalieCountCats: { label: string; unit: string; getValue: (g: any) => number }[] = [
              { label: 'Most Wins (Goalie)', unit: 'W', getValue: (g) => Number(g.wins || 0) },
              { label: 'Most Shutouts (Goalie)', unit: 'SO', getValue: (g) => Number(g.shutouts || 0) },
              { label: 'Most Saves (Goalie)', unit: 'SV', getValue: (g) => Number(g.saves || 0) },
            ];
            goalieCountCats.forEach((cat) => {
              const histTop = [...histGoalies].sort((a, b) => cat.getValue(b) - cat.getValue(a))[0];
              const curTop = [...curGoalies].sort(
                (a, b) => cat.getValue(b) / Math.max(1, b.gp) - cat.getValue(a) / Math.max(1, a.gp)
              )[0];
              if (!histTop || !curTop) return;
              const recVal = cat.getValue(histTop);
              const curVal = cat.getValue(curTop);
              if (recVal <= 0 || curVal <= 0) return;
              const gp = Math.max(1, Number(curTop.gp || 1));
              const tGp = Math.max(gp, targetGp);
              const projVal = Math.round((curVal / gp) * tGp);
              const curName = canonicalNameByKey.get(curTop.pKey) || curTop.pKey;
              const histName = canonicalNameByKey.get(histTop.pKey) || histTop.pKey;
              const histAbbr = histTop.teams[0] || 'LG';
              const curAbbr = curTop.teams[curTop.teams.length - 1] || curTop.teams[0] || 'LG';
              const curLogo = curTop.logos[curTop.logos.length - 1] || curTop.logos[0] || '';
              watchList.push({
                kind: 'goalie',
                category: cat.label,
                season: activeSeasonBadge,
                teamName: curName,
                teamAbbr: curAbbr,
                teamLogo: curLogo,
                coach: `${gp} GP`,
                currentText: `${curVal} ${cat.unit} (${gp} GP)`,
                paceText: `${projVal} ${cat.unit} (${tGp} GP)`,
                recordText: `${recVal} ${cat.unit}`,
                holderText: `${histName} (${histAbbr}) • ${getSeasonBadgeLocal(histTop.seasonId)}`,
                onTrack: projVal >= recVal,
                broken: curVal > recVal
              });
            });

            const calcGaa = (g: any) =>
              g.toiMinutes > 0 && g.shotsAgainst > 0
                ? ((g.shotsAgainst - g.saves) * 15) / g.toiMinutes
                : g.gp > 0
                  ? g.gaaWeighted / g.gp
                  : 0;
            const calcSv = (g: any) =>
              g.shotsAgainst > 0
                ? g.saves / g.shotsAgainst
                : g.gp > 0
                  ? g.svPctWeighted / g.gp
                  : 0;

            const histBestGaa = [...histGoalies]
              .filter((g) => calcGaa(g) > 0)
              .sort((a, b) => calcGaa(a) - calcGaa(b))[0];
            const curBestGaa = [...curGoalies]
              .filter((g) => calcGaa(g) > 0)
              .sort((a, b) => calcGaa(a) - calcGaa(b))[0];
            if (histBestGaa && curBestGaa) {
              const recGaa = calcGaa(histBestGaa);
              const curGaa = calcGaa(curBestGaa);
              const curName = canonicalNameByKey.get(curBestGaa.pKey) || curBestGaa.pKey;
              const histName = canonicalNameByKey.get(histBestGaa.pKey) || histBestGaa.pKey;
              watchList.push({
                kind: 'goalie',
                category: 'Lowest GAA (Goalie)',
                season: activeSeasonBadge,
                teamName: curName,
                teamAbbr: curBestGaa.teams[curBestGaa.teams.length - 1] || curBestGaa.teams[0] || 'LG',
                teamLogo: curBestGaa.logos[curBestGaa.logos.length - 1] || curBestGaa.logos[0] || '',
                coach: `${curBestGaa.gp} GP`,
                currentText: `${curGaa.toFixed(2)} GAA (${curBestGaa.gp} GP)`,
                paceText: `${curGaa.toFixed(2)} GAA pace`,
                recordText: `${recGaa.toFixed(2)} GAA`,
                holderText: `${histName} (${histBestGaa.teams[0] || 'LG'}) • ${getSeasonBadgeLocal(histBestGaa.seasonId)}`,
                onTrack: curGaa <= recGaa,
                broken: false
              });
            }

            const histBestSv = [...histGoalies]
              .filter((g) => calcSv(g) > 0)
              .sort((a, b) => calcSv(b) - calcSv(a))[0];
            const curBestSv = [...curGoalies]
              .filter((g) => calcSv(g) > 0)
              .sort((a, b) => calcSv(b) - calcSv(a))[0];
            if (histBestSv && curBestSv) {
              const recSv = calcSv(histBestSv);
              const curSv = calcSv(curBestSv);
              const curName = canonicalNameByKey.get(curBestSv.pKey) || curBestSv.pKey;
              const histName = canonicalNameByKey.get(histBestSv.pKey) || histBestSv.pKey;
              watchList.push({
                kind: 'goalie',
                category: 'Highest SV% (Goalie)',
                season: activeSeasonBadge,
                teamName: curName,
                teamAbbr: curBestSv.teams[curBestSv.teams.length - 1] || curBestSv.teams[0] || 'LG',
                teamLogo: curBestSv.logos[curBestSv.logos.length - 1] || curBestSv.logos[0] || '',
                coach: `${curBestSv.gp} GP`,
                currentText: `${curSv.toFixed(3).replace(/^0/, '')} (${curBestSv.gp} GP)`,
                paceText: `${curSv.toFixed(3).replace(/^0/, '')} SV% pace`,
                recordText: `${recSv.toFixed(3).replace(/^0/, '')} SV%`,
                holderText: `${histName} (${histBestSv.teams[0] || 'LG'}) • ${getSeasonBadgeLocal(histBestSv.seasonId)}`,
                onTrack: curSv >= recSv,
                broken: false
              });
            }
          }

          setTeamRecordWatch(watchList);
        } catch {
          setTeamRecordWatch([]);
        }

        // G. Team Record Book (single season, single game, franchise) from league_standings + league_gamestats
        try {
          const teamsLookup = new Map<number, any>();
          (archive.teamsData || []).forEach((t: any) => teamsLookup.set(Number(t.team_id), t));
          const teamMeta = (tid: number, lt?: any) => {
            const tm = teamsLookup.get(tid);
            return {
              name: String(lt?.team_name || tm?.team_name || `Team ${tid}`).trim(),
              abbr: String(lt?.abbreviation || tm?.abbreviation || '').trim().toUpperCase(),
              logo: String(lt?.logo_url || tm?.logo_url || '').trim()
            };
          };
          const num = (v: any) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
          };
          const ratio = (a: number, b: number, minDen = 1) => (b >= minDen ? a / b : NaN);

          // --- 1. Game-level aggregates per team-season + single-game rows ---
          type GameAgg = {
            gp: number; gf: number; ga: number; sf: number; sa: number; ppG: number; ppOpp: number; oppPpG: number; oppPpOpp: number;
            shG: number; chk: number; fow: number; foTotal: number; brkG: number; oneG: number; passA: number; passC: number;
            shutouts: number; homeW: number; awayW: number; blowouts: number; oneGoalW: number;
            winStreak: number; pointStreak: number; loseStreak: number;
            curW: number; curP: number; curL: number;
          };
          const newAgg = (): GameAgg => ({
            gp: 0, gf: 0, ga: 0, sf: 0, sa: 0, ppG: 0, ppOpp: 0, oppPpG: 0, oppPpOpp: 0, shG: 0, chk: 0, fow: 0, foTotal: 0,
            brkG: 0, oneG: 0, passA: 0, passC: 0, shutouts: 0, homeW: 0, awayW: 0, blowouts: 0, oneGoalW: 0,
            winStreak: 0, pointStreak: 0, loseStreak: 0, curW: 0, curP: 0, curL: 0
          });
          const gameAgg = new Map<string, GameAgg>();
          const gameRows: any[] = [];
          const gamesInScope = (archive.teamGameRows || [])
            .filter((g: any) => {
              const sid = num(g.league_id);
              const h = num(g.home_team_id);
              const a = num(g.away_team_id);
              return sid > 0 && h > 0 && a > 0 && h !== a && matchesSelectedLeague(sid);
            })
            .sort((x: any, y: any) => num(x.game_id) - num(y.game_id));

          for (const g of gamesInScope) {
            const sid = num(g.league_id);
            const season = getSeasonBadgeLocal(sid);
            const sides = [
              { tid: num(g.home_team_id), oid: num(g.away_team_id), isHome: true, gf: num(g.home_score), ga: num(g.away_score), sf: num(g.hs), sa: num(g.as), ppG: num(g.hpg), ppOpp: num(g.hpo), oppPpG: num(g.apg), oppPpOpp: num(g.apo), shG: num(g.hsh), chk: num(g.hck), fow: num(g.hfo), ofow: num(g.afo), brkG: num(g.hbg), oneG: num(g.hog), passA: num(g.hpa), passC: num(g.hpc) },
              { tid: num(g.away_team_id), oid: num(g.home_team_id), isHome: false, gf: num(g.away_score), ga: num(g.home_score), sf: num(g.as), sa: num(g.hs), ppG: num(g.apg), ppOpp: num(g.apo), oppPpG: num(g.hpg), oppPpOpp: num(g.hpo), shG: num(g.ash), chk: num(g.ack), fow: num(g.afo), ofow: num(g.hfo), brkG: num(g.abg), oneG: num(g.aog), passA: num(g.apa), passC: num(g.apc) }
            ];
            for (const s of sides) {
              if (isExcludedTeamSeason(sid, s.tid)) continue;
              const key = `${sid}_${s.tid}`;
              const ag = gameAgg.get(key) || newAgg();
              const won = s.gf > s.ga;
              const lost = s.gf < s.ga;
              ag.gp += 1; ag.gf += s.gf; ag.ga += s.ga; ag.sf += s.sf; ag.sa += s.sa;
              ag.ppG += s.ppG; ag.ppOpp += s.ppOpp; ag.oppPpG += s.oppPpG; ag.oppPpOpp += s.oppPpOpp;
              ag.shG += s.shG; ag.chk += s.chk; ag.fow += s.fow; ag.foTotal += s.fow + s.ofow;
              ag.brkG += s.brkG; ag.oneG += s.oneG; ag.passA += s.passA; ag.passC += s.passC;
              if (s.ga === 0) ag.shutouts += 1;
              if (won && s.isHome) ag.homeW += 1;
              if (won && !s.isHome) ag.awayW += 1;
              if (won && s.gf - s.ga >= 4) ag.blowouts += 1;
              if (won && s.gf - s.ga === 1) ag.oneGoalW += 1;
              // Streaks (game_id order). A "point" = any result that isn't a regulation-style loss by score.
              ag.curW = won ? ag.curW + 1 : 0;
              ag.curL = lost ? ag.curL + 1 : 0;
              ag.curP = !lost ? ag.curP + 1 : 0;
              ag.winStreak = Math.max(ag.winStreak, ag.curW);
              ag.loseStreak = Math.max(ag.loseStreak, ag.curL);
              ag.pointStreak = Math.max(ag.pointStreak, ag.curP);
              gameAgg.set(key, ag);

              const me = teamMeta(s.tid);
              const opp = teamMeta(s.oid);
              const oppTag = opp.abbr || opp.name;
              gameRows.push({
                ...me,
                isHome: s.isHome,
                gf: s.gf,
                sf: s.sf,
                sa: s.sf > 0 || s.sa > 0 ? s.sa : NaN,
                saves: s.sa > 0 ? s.sa - s.ga : NaN,
                saInWin: won ? s.sa : NaN,
                margin: won ? s.gf - s.ga : NaN,
                combined: s.gf + s.ga,
                ppG: s.ppG,
                shG: s.shG,
                ppOpp: s.ppOpp,
                chk: s.chk,
                fow: s.fow,
                brkG: s.brkG,
                oneG: s.oneG,
                passC: s.passC,
                scope: s.isHome
                  ? `${season} • ${oppTag} ${s.ga} @ ${me.abbr || me.name} ${s.gf}`
                  : `${season} • ${me.abbr || me.name} ${s.gf} @ ${oppTag} ${s.ga}`
              });
            }
          }

          // --- 2. Single-season rows (standings base + game aggregates) ---
          const scopedRows = (archive.standingsData || []).filter((r: any) => {
            const sid = Number(r.season_id || 0);
            const tid = Number(r.team_id || 0);
            const lt = Array.isArray(r.league_teams) ? r.league_teams[0] : r.league_teams;
            return (
              sid > 0 &&
              Number(r.gp || 0) > 0 &&
              matchesSelectedLeague(sid) &&
              !isExcludedTeamSeason(sid, tid, lt?.team_name, lt?.abbreviation)
            );
          });
          const seasonMaxGp = new Map<number, number>();
          scopedRows.forEach((r: any) => {
            const sid = Number(r.season_id);
            seasonMaxGp.set(sid, Math.max(seasonMaxGp.get(sid) || 0, Number(r.gp || 0)));
          });

          const seasonRows = scopedRows.map((r: any) => {
            const tid = Number(r.team_id || 0);
            const lt = Array.isArray(r.league_teams) ? r.league_teams[0] : r.league_teams;
            const sid = Number(r.season_id);
            const gp = num(r.gp), w = num(r.w), l = num(r.l), t = num(r.t), otl = num(r.otl);
            const pts = r.pts != null ? num(r.pts) : w * 2 + t + otl;
            const gf = num(r.gf), ga = num(r.ga);
            const maxGp = seasonMaxGp.get(sid) || 0;
            const ag = gameAgg.get(`${sid}_${tid}`);
            const agOk = !!ag && ag.gp >= 10;
            const g = ag || newAgg();
            const hasShots = agOk && g.sf > 0;
            return {
              ...teamMeta(tid, lt),
              tid, sid,
              season: getSeasonBadgeLocal(sid),
              gp, w, l, t, otl, pts, gf, ga,
              gd: gf - ga,
              ptsPct: gp > 0 ? pts / (gp * 2) : 0,
              ptsPg: ratio(pts, gp),
              gfpg: ratio(gf, gp),
              gapg: ratio(ga, gp),
              gdpg: ratio(gf - ga, gp),
              full: maxGp >= 20 && gp >= 0.9 * maxGp,
              // game-derived (NaN when no game data so the card skips the team)
              sf: hasShots ? g.sf : NaN,
              sa: hasShots ? g.sa : NaN,
              sfpg: hasShots ? g.sf / g.gp : NaN,
              sapg: hasShots ? g.sa / g.gp : NaN,
              sdpg: hasShots ? (g.sf - g.sa) / g.gp : NaN,
              shPct: hasShots ? ratio(g.gf, g.sf, 50) : NaN,
              svPct: hasShots ? ratio(g.sa - g.ga, g.sa, 50) : NaN,
              ppG: agOk ? g.ppG : NaN,
              ppOpp: agOk ? g.ppOpp : NaN,
              ppPct: agOk ? ratio(g.ppG, g.ppOpp, 20) : NaN,
              pkPct: agOk ? 1 - ratio(g.oppPpG, g.oppPpOpp, 20) : NaN,
              ppgpg: agOk ? g.ppG / g.gp : NaN,
              shG: agOk ? g.shG : NaN,
              shutouts: agOk ? g.shutouts : NaN,
              chk: agOk ? g.chk : NaN,
              chkpg: agOk ? g.chk / g.gp : NaN,
              foPct: agOk ? ratio(g.fow, g.foTotal, 100) : NaN,
              passPct: agOk ? ratio(g.passC, g.passA, 100) : NaN,
              brkG: agOk ? g.brkG : NaN,
              oneG: agOk ? g.oneG : NaN,
              homeW: agOk ? g.homeW : NaN,
              awayW: agOk ? g.awayW : NaN,
              blowouts: agOk ? g.blowouts : NaN,
              oneGoalW: agOk ? g.oneGoalW : NaN,
              winStreak: agOk ? g.winStreak : NaN,
              pointStreak: agOk ? g.pointStreak : NaN,
              loseStreak: agOk ? g.loseStreak : NaN
            };
          });

          const fmt = (v: number, kind: TeamRecordDef['kind']) => {
            if (kind === 'pct') return v >= 1 ? '1.000' : v.toFixed(3).replace(/^0/, '');
            if (kind === 'avg') return v.toFixed(2);
            if (kind === 'diff') return v > 0 ? `+${Number.isInteger(v) ? v : v.toFixed(2)}` : String(v);
            return String(v);
          };

          const buildCards = (
            defs: TeamRecordDef[],
            source: any[],
            scopeOf: (row: any) => string,
            eligible: (row: any, def: TeamRecordDef) => boolean
          ): TeamRecordCard[] =>
            defs.map((def) => {
              const ranked = source
                .filter((row) => eligible(row, def) && Number.isFinite(Number(row[def.key])))
                .sort((a, b) => {
                  const av = Number(a[def.key]);
                  const bv = Number(b[def.key]);
                  return def.dir === 'asc' ? av - bv : bv - av;
                })
                .slice(0, 50);
              return {
                id: def.id,
                label: def.label,
                unit: def.unit,
                group: def.group,
                top: ranked.map((row, idx) => ({
                  rank: idx + 1,
                  name: row.name,
                  abbr: row.abbr,
                  logo: row.logo,
                  valueText: fmt(Number(row[def.key]), def.kind),
                  scope: scopeOf(row)
                }))
              };
            });

          const singleCards = buildCards(
            TEAM_SINGLE_SEASON_DEFS,
            seasonRows,
            (row) => `${row.season} • ${row.w}-${row.l}-${row.t}${row.otl ? `-${row.otl}` : ''}`,
            (row, def) => (def.fullOnly ? row.full : row.gp >= 10)
          );

          const gameCards = buildCards(
            TEAM_SINGLE_GAME_DEFS,
            gameRows,
            (row) => row.scope,
            (row, def) => (def.homeOnly ? row.isHome : true)
          );

          // --- 3. Franchise all-time: group every season by team abbreviation ---
          const franchiseMap = new Map<string, any>();
          [...seasonRows]
            .sort((a, b) => a.sid - b.sid)
            .forEach((row) => {
              const key = row.abbr || row.name.toUpperCase();
              const fr = franchiseMap.get(key) || {
                name: row.name, abbr: row.abbr, logo: row.logo, seasons: 0, firstSeason: row.season, lastSeason: row.season,
                gp: 0, w: 0, l: 0, t: 0, otl: 0, pts: 0, gf: 0, ga: 0,
                gGp: 0, gGf: 0, sf: 0, sa: 0, gGa: 0, ppG: 0, ppOpp: 0, oppPpG: 0, oppPpOpp: 0, shG: 0, shutouts: 0, chk: 0, brkG: 0, oneG: 0
              };
              fr.seasons += 1;
              fr.gp += row.gp; fr.w += row.w; fr.l += row.l; fr.t += row.t; fr.otl += row.otl;
              fr.pts += row.pts; fr.gf += row.gf; fr.ga += row.ga;
              const ag = gameAgg.get(`${row.sid}_${row.tid}`);
              if (ag) {
                fr.gGp += ag.gp; fr.gGf += ag.gf; fr.gGa += ag.ga; fr.sf += ag.sf; fr.sa += ag.sa;
                fr.ppG += ag.ppG; fr.ppOpp += ag.ppOpp; fr.oppPpG += ag.oppPpG; fr.oppPpOpp += ag.oppPpOpp;
                fr.shG += ag.shG; fr.shutouts += ag.shutouts; fr.chk += ag.chk; fr.brkG += ag.brkG; fr.oneG += ag.oneG;
              }
              fr.name = row.name || fr.name;
              if (row.logo) fr.logo = row.logo;
              fr.lastSeason = row.season;
              franchiseMap.set(key, fr);
            });

          const hasGameData = gameAgg.size > 0;
          const franchiseRows = Array.from(franchiseMap.values()).map((fr) => ({
            ...fr,
            gd: fr.gf - fr.ga,
            ptsPct: fr.gp > 0 ? fr.pts / (fr.gp * 2) : 0,
            ptsPg: ratio(fr.pts, fr.gp),
            gfpg: ratio(fr.gf, fr.gp),
            gapg: ratio(fr.ga, fr.gp),
            sf: hasGameData && fr.sf > 0 ? fr.sf : NaN,
            sfpg: fr.sf > 0 ? ratio(fr.sf, fr.gGp) : NaN,
            chkpg: fr.chk > 0 ? ratio(fr.chk, fr.gGp) : NaN,
            svPct: fr.sa > 0 ? ratio(fr.sa - fr.gGa, fr.sa, 200) : NaN,
            ppPct: ratio(fr.ppG, fr.ppOpp, 50),
            pkPct: 1 - ratio(fr.oppPpG, fr.oppPpOpp, 50),
            ppG: hasGameData ? fr.ppG : NaN,
            shG: hasGameData ? fr.shG : NaN,
            shutouts: hasGameData ? fr.shutouts : NaN,
            chk: hasGameData && fr.chk > 0 ? fr.chk : NaN,
            brkG: hasGameData ? fr.brkG : NaN,
            oneG: hasGameData ? fr.oneG : NaN
          }));

          const franchiseCards = buildCards(
            TEAM_FRANCHISE_DEFS,
            franchiseRows,
            (fr) =>
              `${fr.seasons} ${fr.seasons === 1 ? 'Season' : 'Seasons'} (${fr.firstSeason === fr.lastSeason ? fr.firstSeason : `${fr.firstSeason} - ${fr.lastSeason}`})`,
            (fr, def) => (def.minGp ? fr.gp >= def.minGp : true)
          );

          setTeamRecords({ single: singleCards, game: gameCards, franchise: franchiseCards });
        } catch (teamErr) {
          console.error('Team records error:', teamErr);
          setTeamRecords({ single: [], game: [], franchise: [] });
        }

      } catch (err) {
        console.error("Error loading records:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadRecordsData();
    return () => {
      cancelled = true;
    };
  }, [selectedLeague, specificRecord, masterEnriched, teamGamesLoaded]);

  // Current active sub-category definition
  const currentCategoryDef = useMemo(() => {
    for (const group of Object.values(SUB_CATEGORIES)) {
      const match = group.find(s => s.id === specificRecord);
      if (match) return match;
    }
    return { id: specificRecord, label: 'League Record', unit: 'PTS', group: 'points' };
  }, [specificRecord]);

  // Top #1 Record Holder for the active specific record
  const topRecordHolder = useMemo(() => {
    if (leaderboard.length === 0) return null;
    return leaderboard[0];
  }, [leaderboard]);

  const activeLeagueObj = useMemo(() => {
    return LEAGUES.find(l => l.id === selectedLeague) || LEAGUES[0];
  }, [selectedLeague]);

  const leagueName = activeLeagueObj.name || `${selectedLeague} League`;

  return (
    <div className="min-h-screen bg-[#f4f1ea] text-black font-serif p-4 sm:p-8">

      {/* 1. Header & League Switcher */}
      <header className="border-b-4 border-black pb-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tighter">
                League Record Book
              </h1>
              <span className="bg-black text-white px-2.5 py-0.5 text-xs font-black uppercase rounded">
                {selectedLeague === 'ALL' ? 'ALL-TIME' : `${selectedLeague} LEAGUE`}
              </span>
            </div>
            <p className="text-xs font-bold uppercase italic text-gray-700 mt-1">
              Official Historical Gazette Record Archive & All-Time Top 10 Leaderboards{' '}
              <a href="#team-records" className="not-italic ml-1 bg-black text-yellow-400 px-2 py-0.5 border border-black hover:bg-neutral-800">
                Team Records ↓
              </a>
            </p>
          </div>

          {/* League Selector Tabs with League Logos */}
          <div className="flex items-center gap-2 bg-white border border-black/20 p-1.5 shadow-xs self-start md:self-center rounded-sm overflow-x-auto max-w-full no-scrollbar">
            {LEAGUES.map((l) => {
              const isSelected = selectedLeague === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedLeague(l.id)}
                  title={l.name}
                  className={`h-10 sm:h-12 px-2.5 sm:px-3 flex items-center justify-center transition cursor-pointer border-2 rounded-xs shrink-0 ${
                    isSelected
                      ? 'bg-black text-white border-black shadow-sm ring-2 ring-yellow-400'
                      : 'bg-[#faf8f5] text-black border-neutral-300 hover:border-black hover:bg-neutral-100'
                  }`}
                >
                  {l.logoUrl ? (
                    <img
                      src={l.logoUrl}
                      alt={l.name}
                      className="h-6 sm:h-8 max-w-[40px] sm:max-w-[48px] object-contain"
                      onError={(e) => {
                        if (l.fallbackUrl && (e.currentTarget as HTMLImageElement).src !== l.fallbackUrl) {
                          (e.currentTarget as HTMLImageElement).src = l.fallbackUrl;
                        }
                      }}
                    />
                  ) : (
                    <span className={`text-xs font-black uppercase tracking-wider px-1 ${
                      isSelected ? 'text-yellow-400 font-black' : 'text-black'
                    }`}>
                      ALL
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Category Buttons & Selectors */}
        <div className="mt-4 sm:mt-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4 bg-white border border-black/20 rounded-sm p-3 sm:p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-xs font-black uppercase text-gray-600 mr-1 sm:mr-2">Category:</span>
            {[
              { id: 'points', label: 'Points' },
              { id: 'goals', label: 'Goals' },
              { id: 'assists', label: 'Assists' },
              { id: 'dominance', label: 'Dominance (Multi-Pt)' },
              { id: 'games', label: 'Games & Milestones' },
              { id: 'goalie', label: 'Goaltending' }
            ].map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleRecordTypeChange(cat.id)}
                className={`px-3 py-1 text-xs font-black uppercase border border-black rounded transition cursor-pointer ${
                  recordType === cat.id
                    ? 'bg-black text-white'
                    : 'bg-[#faf8f5] text-black hover:bg-gray-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-grow max-w-sm">
            <label className="text-xs font-black uppercase text-gray-600 shrink-0">Stat Record:</label>
            <select
              value={specificRecord}
              onChange={(e) => handleSelectSpecificRecord(e.target.value)}
              className="bg-[#f4f1ea] border-2 border-black text-xs p-1.5 font-black uppercase flex-grow cursor-pointer outline-none"
            >
              {SUB_CATEGORIES[recordType]?.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.label}</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* ==================================================== */}
      {/* 2. TOP RECORD: SINGLE-LINE SUMMARY BANNER            */}
      {/* ==================================================== */}
      <section className="mb-8">
        <div className="bg-black text-white border-4 border-black p-4 sm:p-6 shadow-md rounded-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Left: Stat & Holder Details */}
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-yellow-400 text-black border-2 border-black flex flex-col items-center justify-center font-black rounded shrink-0 shadow-inner">
                <span className="text-[9px] uppercase tracking-widest leading-none">RANK</span>
                <span className="text-xl sm:text-2xl font-mono leading-none mt-0.5">#1</span>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-black uppercase text-yellow-300 tracking-wider">
                  {activeLeagueObj.logoUrl && (
                    <img
                      src={activeLeagueObj.logoUrl}
                      alt={activeLeagueObj.name}
                      className="h-4 w-auto object-contain bg-white/20 p-0.5 rounded"
                    />
                  )}
                  <span>{currentCategoryDef.label} • {leagueName}</span>
                </div>
                <div className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
                  {topRecordHolder ? topRecordHolder.player_name : (loading ? 'Loading Record...' : 'No Record Established')}
                </div>
                <div className="text-xs font-bold text-gray-300 uppercase mt-0.5 flex flex-wrap items-center gap-2">
                  <span>Teams: {topRecordHolder?.teams || '-'}</span>
                  <span>•</span>
                  <span className="text-yellow-200">Scope: {topRecordHolder?.record_season || 'Career'}</span>
                </div>
              </div>
            </div>

            {/* Right: Record Value Badge */}
            <div className="text-left md:text-right bg-neutral-900 border border-neutral-700 px-5 py-3 rounded self-start md:self-center">
              <div className="text-[10px] font-black uppercase text-gray-400 tracking-widest">
                ALL-TIME HIGH RECORD
              </div>
              <div className="text-3xl sm:text-4xl font-mono font-black text-yellow-400">
                {topRecordHolder ? topRecordHolder.value : 0}{' '}
                <span className="text-base font-sans font-black text-white">{currentCategoryDef.unit}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 2.5 RECORD BOOK WATCH: TEAMS ON TRACK TO BEAT RECORD */}
      {/* ==================================================== */}
      {teamRecordWatch.length > 0 && (
        <section className="mb-5">
          <div className="bg-neutral-950 text-white border border-black/30 rounded-sm px-3 py-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                  Record Book Watch — {leagueName} Pace Tracker
                </h2>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  {([
                    { id: 'all', label: `All (${teamRecordWatch.length})` },
                    { id: 'team', label: `Teams (${teamRecordWatch.filter(w => w.kind === 'team').length})` },
                    { id: 'skater', label: `Skaters (${teamRecordWatch.filter(w => w.kind === 'skater').length})` },
                    { id: 'goalie', label: `Goalies (${teamRecordWatch.filter(w => w.kind === 'goalie').length})` },
                  ] as const).map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPaceWatchFilter(f.id)}
                      className={`font-mono font-black text-[10px] uppercase px-2 py-0.5 rounded-xs cursor-pointer transition ${
                        paceWatchFilter === f.id
                          ? 'bg-emerald-400 text-black'
                          : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-neutral-800/80 max-h-[320px] overflow-y-auto">
              {teamRecordWatch
                .filter((item) => paceWatchFilter === 'all' || item.kind === paceWatchFilter)
                .map((item, idx) => (
                <div
                  key={idx}
                  className="py-1.5 px-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs font-mono hover:bg-neutral-900/80 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-xs shrink-0 ${
                        item.broken || item.onTrack
                          ? 'bg-emerald-400 text-black'
                          : 'bg-amber-400 text-black'
                      }`}
                    >
                      {item.broken ? 'NEW 🏆' : item.onTrack ? 'ON PACE 🔥' : 'CHASING ⚡'}
                    </span>
                    <span className="text-[10px] font-black uppercase text-amber-400 shrink-0">
                      {item.category}
                    </span>
                    <span className="text-neutral-600">•</span>
                    {item.teamLogo && (
                      <img
                        src={item.teamLogo}
                        alt={item.teamAbbr}
                        className="w-4 h-4 object-contain shrink-0"
                      />
                    )}
                    <span className="font-sans font-bold text-white truncate">
                      {item.teamName} <span className="font-mono text-amber-300 text-[11px]">({item.teamAbbr})</span>
                    </span>
                    <span className="hidden md:inline text-[10px] text-neutral-400">
                      • {item.coach} ({item.season})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] shrink-0">
                    <span>
                      <span className="text-neutral-400">NOW:</span>{' '}
                      <span className="text-white font-bold">{item.currentText}</span>
                    </span>
                    <span>
                      <span className="text-emerald-400 font-bold">PACE:</span>{' '}
                      <span className="text-emerald-300 font-black">{item.paceText}</span>
                    </span>
                    <span>
                      <span className="text-amber-400">REC:</span>{' '}
                      <span className="text-amber-300 font-bold">{item.recordText}</span>{' '}
                      <span className="text-neutral-500 text-[10px]">({item.holderText})</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ==================================================== */}
      {/* 3 & 4. 2-COLUMN: SELECTED LEADERBOARD + SUMMARY      */}
      {/* ==================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start mb-10">
        {/* LEFT COLUMN (7 COLS): SELECTED RECORD LEADERBOARD + APPROACHING PLAYERS */}
        <section className="xl:col-span-7 space-y-4">
          <div className="bg-white border border-black/20 rounded-sm shadow-xs p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b-2 border-black pb-3 mb-3 gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight flex items-center gap-2">
                  {activeLeagueObj.logoUrl && (
                    <img
                      src={activeLeagueObj.logoUrl}
                      alt={activeLeagueObj.name}
                      className="h-5 w-auto object-contain"
                    />
                  )}
                  <span>{currentCategoryDef.label} — Top {leaderboardLimit} ({leagueName})</span>
                </h2>
                <p className="text-[11px] font-bold uppercase italic text-gray-600 mt-0.5">
                  All-time top {leaderboardLimit} record holders in {leagueName}.
                </p>
              </div>
              <div className="flex items-center border border-black rounded overflow-hidden shrink-0">
                {([10, 50] as const).map((lim) => (
                  <button
                    key={lim}
                    type="button"
                    onClick={() => setLeaderboardLimit(lim)}
                    className={`px-3 py-1 text-xs font-black uppercase cursor-pointer transition ${
                      leaderboardLimit === lim
                        ? 'bg-yellow-300 text-black'
                        : 'bg-white text-black hover:bg-neutral-100'
                    }`}
                  >
                    Top {lim}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto -mx-2 sm:mx-0">
              <table className="w-full text-left text-xs border-collapse min-w-[460px]">
                <thead>
                  <tr className="bg-black text-white uppercase text-[10px] font-black">
                    <th className="py-2.5 px-2.5 border-r border-neutral-800 w-12 text-center">Rank</th>
                    <th className="py-2.5 px-2.5 border-r border-neutral-800">Player</th>
                    <th className="py-2.5 px-2.5 border-r border-neutral-800">Teams</th>
                    <th className="py-2.5 px-2.5 text-center bg-neutral-900 border-r border-neutral-800 w-20">
                      {currentCategoryDef.unit}
                    </th>
                    <th className="py-2.5 px-2.5 text-center w-36">Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs font-bold uppercase italic text-neutral-500 animate-pulse">
                        Retrieving all-time record archives...
                      </td>
                    </tr>
                  ) : leaderboard.length > 0 ? (
                    leaderboard.slice(0, leaderboardLimit).map((r, index) => {
                      const isFirst = r.rank === 1;
                      return (
                        <tr
                          key={index}
                          className={`transition font-bold ${
                            isFirst
                              ? 'bg-yellow-100 font-black hover:bg-yellow-200'
                              : index % 2 === 0 ? 'bg-gray-50 hover:bg-yellow-50' : 'bg-white hover:bg-yellow-50'
                          }`}
                        >
                          <td className="py-2 px-2.5 border-r border-black/15 text-center font-mono font-black">
                            {isFirst ? (
                              <span className="bg-black text-white px-1.5 py-0.5 rounded text-[11px]">
                                #1
                              </span>
                            ) : (
                              <span className="text-gray-700">#{r.rank}</span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 border-r border-black/15 uppercase font-black text-black">
                            <div className="flex items-center gap-1.5">
                              {r.team_logo && (
                                <img src={r.team_logo} alt="Team" className="w-4 h-4 object-contain flex-shrink-0" />
                              )}
                              <span className={isFirst ? 'text-black font-black' : 'text-blue-900'}>
                                {r.player_name}
                              </span>
                              {r.is_active && (
                                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-1 py-0 text-[8px] font-mono font-black rounded-xs">
                                  ACT
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 border-r border-black/15 text-[11px] font-mono truncate max-w-[160px] text-gray-700" title={r.teams}>
                            {r.teams}
                          </td>
                          <td className="py-2 px-2.5 text-center font-mono font-black border-r border-black/15 bg-blue-50/60 text-red-700 text-sm">
                            {r.value}
                          </td>
                          <td className="py-2 px-2.5 text-center font-bold text-[11px] font-mono bg-neutral-50 text-gray-700">
                            {r.record_season}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs font-bold uppercase italic text-neutral-500">
                        No records found for {leagueName}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ACTIVE PLAYERS APPROACHING TOP 10 / TOP 50 */}
          {(() => {
            const thresholdRow = leaderboard[Math.min(leaderboardLimit, leaderboard.length) - 1];
            const approaching = approachingPlayers
              .filter((r) => r.rank > leaderboardLimit)
              .slice(0, 8);
            if (!approaching.length) return null;
            return (
              <div className="bg-white border border-black/20 rounded-sm shadow-xs p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2 border-b border-black/15 pb-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight">
                      Active Players Approaching Top {leaderboardLimit}
                    </h3>
                  </div>
                  {thresholdRow && (
                    <span className="text-[10px] font-mono font-bold uppercase text-gray-600">
                      #{leaderboardLimit} Cutoff: {thresholdRow.value} {currentCategoryDef.unit}
                    </span>
                  )}
                </div>
                <div className="divide-y divide-black/10 text-xs">
                  {approaching.map((ap) => {
                    let gapText = '';
                    if (thresholdRow) {
                      if (ap.is_asc) {
                        const diff = Math.max(0, ap.raw_value - thresholdRow.raw_value);
                        gapText = `${diff.toFixed(2)} above #${leaderboardLimit}`;
                      } else if (ap.is_sv) {
                        const diff = Math.max(0, thresholdRow.raw_value - ap.raw_value);
                        gapText = `${diff.toFixed(3).replace(/^0/, '')} behind #${leaderboardLimit}`;
                      } else {
                        const diff = Math.max(0, Math.ceil(thresholdRow.raw_value - ap.raw_value));
                        gapText = diff === 0 ? `Tied for #${leaderboardLimit}` : `${diff} away from #${leaderboardLimit}`;
                      }
                    }
                    return (
                      <div key={ap.rank} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-gray-500 w-8 shrink-0">#{ap.rank}</span>
                          {ap.team_logo && (
                            <img src={ap.team_logo} alt="Team" className="w-4 h-4 object-contain shrink-0" />
                          )}
                          <span className="font-black uppercase text-black truncate">{ap.player_name}</span>
                          <span className="text-[10px] font-mono text-gray-500 truncate hidden sm:inline">
                            ({ap.teams})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono">
                          <span className="font-black text-blue-900">{ap.value} {currentCategoryDef.unit}</span>
                          {gapText && (
                            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold rounded-xs">
                              {gapText}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>

        {/* RIGHT COLUMN (5 COLS): ALL-TIME SINGLE-LINE SUMMARY (CATEGORIES LEADERS) */}
        <section className="xl:col-span-5">
          <div className="bg-white border border-black/20 rounded-sm shadow-xs p-4 sm:p-5">
            <div className="border-b-2 border-black pb-2.5 mb-3">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight flex items-center gap-2">
                {activeLeagueObj.logoUrl && (
                  <img
                    src={activeLeagueObj.logoUrl}
                    alt={activeLeagueObj.name}
                    className="h-5 w-auto object-contain"
                  />
                )}
                <span>Category Leaders ({leagueName})</span>
              </h2>
              <p className="text-[11px] font-bold uppercase italic text-gray-600 mt-0.5">
                Click any category to load Top 10 or Top 50 on the left.
              </p>
            </div>

            <div className="divide-y divide-black/15 border border-black/15">
              {summaryList.map((item, idx) => {
                const isSelected = item.id === specificRecord;
                return (
                  <div
                    key={idx}
                    onClick={() => handleSelectSpecificRecord(item.id)}
                    className={`flex items-center justify-between p-2.5 transition cursor-pointer gap-2 ${
                      isSelected ? 'bg-yellow-200 font-black' : 'hover:bg-yellow-50 bg-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-black uppercase text-[11px] text-black flex items-center gap-1.5 truncate">
                        {isSelected && <span className="text-red-700 font-black">&bull;</span>}
                        <span className="truncate">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        {item.team_logo && (
                          <img src={item.team_logo} alt="Logo" className="w-3.5 h-3.5 object-contain shrink-0" />
                        )}
                        <span className="font-bold text-gray-800 text-xs uppercase truncate">
                          {item.holder}
                        </span>
                        <span className="bg-black text-yellow-400 px-1.5 py-0 font-mono font-black text-[10px] rounded-xs shrink-0">
                          {item.value} {item.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSpecificRecord(item.id);
                          setLeaderboardLimit(10);
                        }}
                        className={`font-black uppercase cursor-pointer px-1.5 py-0.5 border border-black/20 rounded-xs ${
                          isSelected && leaderboardLimit === 10 ? 'bg-black text-yellow-400' : 'bg-white text-blue-700 hover:bg-neutral-100'
                        }`}
                      >
                        10
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSpecificRecord(item.id);
                          setLeaderboardLimit(50);
                        }}
                        className={`font-black uppercase cursor-pointer px-1.5 py-0.5 border border-black/20 rounded-xs ${
                          isSelected && leaderboardLimit === 50 ? 'bg-black text-yellow-400' : 'bg-white text-emerald-800 hover:bg-neutral-100'
                        }`}
                      >
                        50
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* ==================================================== */}
      {/* 5. TEAM RECORD BOOK: SEASON, GAME & FRANCHISE        */}
      {/* ==================================================== */}
      <section id="team-records" className="mb-10 scroll-mt-4">
        <div className="bg-white border border-black/20 rounded-sm shadow-xs p-4 sm:p-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b-2 border-black pb-3 mb-3 gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight flex items-center gap-2">
                {activeLeagueObj.logoUrl && (
                  <img src={activeLeagueObj.logoUrl} alt={activeLeagueObj.name} className="h-6 w-auto object-contain" />
                )}
                <span>Team Records ({leagueName})</span>
              </h2>
              <p className="text-xs font-bold uppercase italic text-gray-600 mt-0.5">
                {teamRecordScope === 'single'
                  ? 'Best & worst single-season club marks (fewest/lowest & rate marks count full seasons only).'
                  : teamRecordScope === 'game'
                  ? 'Best single-game club performances across every recorded regular-season boxscore.'
                  : 'All-time franchise totals & per-game rates combined across every season the club has played.'}
              </p>
            </div>
            <div className="flex items-center border-2 border-black shrink-0">
              {([
                { id: 'single', label: 'Single Season' },
                { id: 'game', label: 'Single Game' },
                { id: 'franchise', label: 'Franchise All-Time' }
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTeamRecordScope(opt.id);
                    setTeamRecordGroup('all');
                  }}
                  className={`px-3 py-1.5 text-xs font-black uppercase cursor-pointer transition ${
                    teamRecordScope === opt.id ? 'bg-black text-yellow-400' : 'bg-[#faf8f5] text-black hover:bg-gray-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const cards = teamRecords[teamRecordScope].filter((c) => c.top.length > 0);
            const groupsPresent = (Object.keys(TEAM_GROUP_LABELS) as TeamRecordGroup[]).filter((g) => cards.some((c) => c.group === g));
            const visible = teamRecordGroup === 'all' ? cards : cards.filter((c) => c.group === teamRecordGroup);
            const needsGameData = teamRecordScope === 'game' && !teamGamesLoaded;
            return (
              <>
                {groupsPresent.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-4">
                    <span className="text-[10px] font-black uppercase text-gray-600 mr-1">Show:</span>
                    {(['all', ...groupsPresent] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setTeamRecordGroup(g)}
                        className={`px-2.5 py-1 text-[11px] font-black uppercase border border-black rounded cursor-pointer transition ${
                          teamRecordGroup === g ? 'bg-black text-white' : 'bg-[#faf8f5] text-black hover:bg-gray-100'
                        }`}
                      >
                        {g === 'all' ? `All (${cards.length})` : TEAM_GROUP_LABELS[g]}
                      </button>
                    ))}
                    {!teamGamesLoaded && (
                      <span className="text-[10px] font-mono italic text-gray-500 ml-2 animate-pulse">
                        Loading boxscore stats (shots, PP, checks, streaks)…
                      </span>
                    )}
                  </div>
                )}

                {loading || needsGameData ? (
                  <div className="py-10 text-center text-xs font-bold uppercase italic text-neutral-500 animate-pulse">
                    {needsGameData ? 'Crunching every recorded boxscore for single-game records...' : 'Retrieving team record archives...'}
                  </div>
                ) : visible.length === 0 ? (
                  <div className="py-8 text-center text-xs font-bold uppercase italic text-neutral-500">
                    No team records available for {leagueName}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                    {visible.map((card) => {
                      const leader = card.top[0];
                      return (
                        <div
                          key={card.id}
                          onClick={() => setActiveTeamRecordModal({ card, limit: 10 })}
                          className="border border-black/20 rounded-sm bg-[#faf8f5] flex flex-col cursor-pointer hover:border-black/50 hover:shadow-sm transition"
                          title={`Click to view Top 10 / Top 50 for ${card.label}`}
                        >
                          <div className="bg-black text-white px-3 py-1.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wide truncate">{card.label}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[9px] font-mono font-black uppercase text-yellow-400">{card.unit}</span>
                              {card.top.length > 5 && (
                                <span className="text-[8px] font-mono font-black uppercase bg-white/15 text-white px-1 py-0 rounded-xs">
                                  Top {Math.min(50, card.top.length)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 px-3 py-2 bg-yellow-100 border-b border-black/20">
                            {leader.logo ? (
                              <img src={leader.logo} alt={leader.abbr} className="w-9 h-9 object-contain shrink-0" />
                            ) : (
                              <span className="w-9 h-9 bg-black text-yellow-400 text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                                {leader.abbr || '—'}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="font-black uppercase text-sm leading-tight truncate">{leader.name}</div>
                              <div className="text-[10px] font-mono text-gray-700 truncate">{leader.scope}</div>
                            </div>
                            <div className="text-2xl font-mono font-black text-red-700 shrink-0">{leader.valueText}</div>
                          </div>
                          <ol className="divide-y divide-black/10 text-xs">
                            {card.top.slice(1, 5).map((row) => (
                              <li key={row.rank} className="flex items-center gap-2 px-3 py-1">
                                <span className="w-5 font-mono font-bold text-gray-500">#{row.rank}</span>
                                {row.logo ? (
                                  <img src={row.logo} alt={row.abbr} className="w-4 h-4 object-contain shrink-0" />
                                ) : (
                                  <span className="w-4 h-4 shrink-0" />
                                )}
                                <span className="font-bold uppercase truncate flex-1 min-w-0" title={row.scope}>
                                  {row.abbr || row.name}
                                  <span className="ml-1.5 text-[9px] font-mono font-normal text-gray-500">{row.scope}</span>
                                </span>
                                <span className="font-mono font-black shrink-0">{row.valueText}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </section>


      {/* Team Record Top 10 / Top 50 Modal */}
      {activeTeamRecordModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setActiveTeamRecordModal(null)}
        >
          <div
            className="bg-white border border-black/30 rounded-sm w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-black text-white px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wide">
                  {activeTeamRecordModal.card.label} ({leagueName})
                </h3>
                <p className="text-[10px] font-mono text-yellow-300 uppercase">
                  Showing Top {Math.min(activeTeamRecordModal.limit, activeTeamRecordModal.card.top.length)} ({activeTeamRecordModal.card.unit})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center border border-white/30 rounded overflow-hidden">
                  {([10, 50] as const).map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => setActiveTeamRecordModal(prev => prev ? { ...prev, limit: lim } : null)}
                      className={`px-2.5 py-1 text-[11px] font-black uppercase cursor-pointer ${
                        activeTeamRecordModal.limit === lim ? 'bg-yellow-400 text-black' : 'bg-neutral-900 text-white hover:bg-neutral-800'
                      }`}
                    >
                      Top {lim}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTeamRecordModal(null)}
                  className="text-xs font-black uppercase border border-white/40 px-2 py-1 hover:bg-white hover:text-black cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="overflow-y-auto divide-y divide-black/10 text-xs">
              {activeTeamRecordModal.card.top.slice(0, activeTeamRecordModal.limit).map((row) => (
                <div key={row.rank} className={`flex items-center gap-3 px-4 py-2 ${row.rank === 1 ? 'bg-yellow-50 font-black' : ''}`}>
                  <span className="w-7 font-mono font-black text-gray-500">#{row.rank}</span>
                  {row.logo ? (
                    <img src={row.logo} alt={row.abbr} className="w-5 h-5 object-contain shrink-0" />
                  ) : (
                    <span className="w-5 h-5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold uppercase truncate">{row.name}</div>
                    <div className="text-[10px] font-mono text-gray-600 truncate">{row.scope}</div>
                  </div>
                  <span className="font-mono font-black text-sm text-red-700 shrink-0">{row.valueText}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer Return Link */}
      <div className="pt-4 border-t-2 border-black flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-bold uppercase text-gray-600">
        <Link href="/team" className="bg-black text-white px-4 py-2 font-black uppercase hover:bg-neutral-800 transition">
          &larr; Return to Teams
        </Link>
        <span className="italic">
          Official NHL95 Gazette Record Book Archive
        </span>
      </div>

    </div>
  );
}