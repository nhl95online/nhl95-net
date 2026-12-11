import { getLeagueCode } from '@/lib/seasons';

export interface GoogleSheetsGamePayload {
  game: any;
  seasonId: number;
  gameId: number;
  homeTeamCode: string;
  awayTeamCode: string;
  isPlayoffMode: boolean;
}

const SEASON_ID_TO_YEAR: Record<number, number> = {
  1: 1995, 2: 1996, 3: 1997, 4: 1998, 6: 1999, 9: 2000, 11: 2001, 14: 2002,
  18: 2003, 22: 2004, 24: 2005, 28: 2006, 31: 2007, 33: 2008, 35: 2009, 37: 2010,
  38: 2012, 39: 1927, 40: 2013, 41: 2014, 42: 2015, 43: 2016, 44: 2017, 45: 2018,
  46: 2019, 47: 2020, 48: 2021, 49: 2022, 50: 2023, 51: 2024, 52: 2025, 53: 2026,
  54: 1928, 55: 1929, 56: 1930,
};

function resolveSeasonYear(seasonId: number): number {
  if (SEASON_ID_TO_YEAR[seasonId]) return SEASON_ID_TO_YEAR[seasonId];
  if (seasonId >= 40 && seasonId <= 53) return 2013 + (seasonId - 40);
  if (seasonId >= 54) return 1928 + (seasonId - 54);
  return 2014;
}

export function buildGoogleSheetsPayload({
  game,
  seasonId,
  gameId,
  homeTeamCode,
  awayTeamCode,
  isPlayoffMode,
}: GoogleSheetsGamePayload) {
  const subLeague = getLeagueCode(seasonId);
  const seasonYear = resolveSeasonYear(seasonId);
  const gameType = isPlayoffMode ? 'Playoffs' : 'Season';
  const ht = game?.homeTeam || {};
  const at = game?.awayTeam || {};

  const rawDataRow = {
    GameID: gameId,
    League_ID: seasonId,
    SubLeague: subLeague,
    Season: seasonYear,
    Type: gameType,
    Matchup: `${homeTeamCode} / ${awayTeamCode}`,
    Home: homeTeamCode,
    Away: awayTeamCode,
    // Home team stats
    H_Sh: Number(ht.shots || 0),
    H_Pen: Number(ht.penalties || 0),
    H_Pim: Number(ht.pim || 0),
    H_Atk: String(ht.attackZoneTime || '0:00'),
    H_G: Number(ht.goals || 0),
    H_Fow: Number(ht.faceoffWins || 0),
    H_Chk: Number(ht.checks || 0),
    H_PsA: Number(ht.passTries || 0),
    H_PCm: Number(ht.passComps || 0),
    H_PPm: String(ht.ppTime || '0:00'),
    H_PPg: Number(ht.ppGoals || 0),
    H_PPa: Number(ht.ppTries || 0),
    H_PPs: Number(ht.ppShots || 0),
    H_SHg: Number(ht.shGoals || 0),
    H_BkA: Number(ht.breakawayTries || 0),
    H_BkAg: Number(ht.breakawayGoals || 0),
    H_1xA: Number(ht.oneTimerTries || 0),
    H_1xG: Number(ht.oneTimerGoals || 0),
    H_PnS: Number(ht.penaltyShotTries || 0),
    H_PnG: Number(ht.penaltyShotGoals || 0),
    H_1S: Number(ht.shotsP1 || 0),
    H_2S: Number(ht.shotsP2 || 0),
    H_3S: Number(ht.shotsP3 || 0),
    H_OS: Number(ht.shotsOT || 0),
    H_1G: Number(ht.goalsP1 || 0),
    H_2G: Number(ht.goalsP2 || 0),
    H_3G: Number(ht.goalsP3 || 0),
    H_OG: Number(ht.goalsOT || 0),
    // Away team stats
    A_Sh: Number(at.shots || 0),
    A_Pen: Number(at.penalties || 0),
    A_Pim: Number(at.pim || 0),
    A_Atk: String(at.attackZoneTime || '0:00'),
    A_G: Number(at.goals || 0),
    A_Fow: Number(at.faceoffWins || 0),
    A_Chk: Number(at.checks || 0),
    A_PsA: Number(at.passTries || 0),
    A_PCm: Number(at.passComps || 0),
    A_PPm: String(at.ppTime || '0:00'),
    A_PPg: Number(at.ppGoals || 0),
    A_PPa: Number(at.ppTries || 0),
    A_PPs: Number(at.ppShots || 0),
    A_SHg: Number(at.shGoals || 0),
    A_BkA: Number(at.breakawayTries || 0),
    A_BkAg: Number(at.breakawayGoals || 0),
    A_1xA: Number(at.oneTimerTries || 0),
    A_1xG: Number(at.oneTimerGoals || 0),
    A_PnS: Number(at.penaltyShotTries || 0),
    A_PnG: Number(at.penaltyShotGoals || 0),
    A_1S: Number(at.shotsP1 || 0),
    A_2S: Number(at.shotsP2 || 0),
    A_3S: Number(at.shotsP3 || 0),
    A_OS: Number(at.shotsOT || 0),
    A_1G: Number(at.goalsP1 || 0),
    A_2G: Number(at.goalsP2 || 0),
    A_3G: Number(at.goalsP3 || 0),
    A_OG: Number(at.goalsOT || 0),
    TFO: Number(game?.totalFaceoffs || 0),
    OT: game?.isOT ? 'Y' : 'N',
    Time: String(game?.gameLength || '15:00'),
  };

  const rawScoringRows = (game?.goals || []).map((g: any, idx: number) => ({
    League: seasonId,
    SubLeague: subLeague,
    Year: seasonYear,
    Type: gameType,
    GameID: gameId,
    GoalNum: idx + 1,
    Period: Number(g.period || 1),
    TIME: String(g.time || ''),
    TEAM: g.side === 'Home' ? homeTeamCode : awayTeamCode,
    GOALscorer: String(g.scorer || ''),
    ASSIST1: g.assist1 && g.assist1 !== '--' ? String(g.assist1) : '',
    ASSIST2: g.assist2 && g.assist2 !== '--' ? String(g.assist2) : '',
    TYPE: String(g.type || 'EV'),
  }));

  const rawPenaltyRows = (game?.penalties || []).map((p: any, idx: number) => ({
    League: seasonId,
    SubLeague: subLeague,
    Season: seasonYear,
    Type: gameType,
    GameID: gameId,
    PenNum: idx + 1,
    PERIOD: Number(p.period || 1),
    TIME: String(p.time || ''),
    TEAM: p.side === 'Home' ? homeTeamCode : awayTeamCode,
    Penalty: String(p.player || ''),
    PenType: String(p.type || ''),
  }));

  const rawPlayerRows: any[] = [];
  const pushPlayers = (list: any[], teamCode: string, isGoalie: boolean) => {
    (list || []).forEach((pl: any) => {
      const name = String(pl?.name || '').trim();
      if (!name || name === '--') return;
      const g = Number(pl.goals || 0);
      const a = Number(pl.assists || 0);
      rawPlayerRows.push({
        Playersem_ID: `${name}-${seasonYear}-${gameType}`,
        League: seasonId,
        SubLeague: subLeague,
        Season: seasonYear,
        Type: gameType,
        GameID: gameId,
        Team: teamCode,
        Name: name,
        Pos: isGoalie ? 'G' : String(pl.pos || 'F'),
        G: g,
        A: a,
        PTS: g + a,
        SO: isGoalie ? (Number(pl.ga || 0) === 0 && Number(pl.saves || 0) + Number(pl.ga || 0) > 0 ? 1 : 0) : '',
        GA: isGoalie ? Number(pl.ga || 0) : '',
        SV: isGoalie ? Number(pl.saves || 0) : '',
        SH: isGoalie ? Number(pl.shots || 0) : Number(pl.sog || 0),
        CHK: isGoalie ? '' : Number(pl.checks || 0),
        PIM: isGoalie ? '' : Number(pl.pim || 0),
        PP: isGoalie ? '' : Number(pl.ppp || 0),
        SH_PTS: isGoalie ? '' : Number(pl.shp || 0),
        W: isGoalie ? (pl.w ? 1 : 0) : '',
        L: isGoalie ? (pl.l ? 1 : 0) : '',
        T: isGoalie ? (pl.t ? 1 : 0) : '',
        OTL: isGoalie ? (pl.otl ? 1 : 0) : '',
        TOI: String(pl.toi || '0:00'),
      });
    });
  };

  pushPlayers(game?.awaySkaters, awayTeamCode, false);
  pushPlayers(game?.homeSkaters, homeTeamCode, false);
  pushPlayers(game?.awayGoalies, awayTeamCode, true);
  pushPlayers(game?.homeGoalies, homeTeamCode, true);

  return {
    action: 'append_game',
    rawData: rawDataRow,
    rawScoring: rawScoringRows,
    rawPenalty: rawPenaltyRows,
    rawPlayer: rawPlayerRows,
  };
}

export async function pushGameToGoogleSheets(
  params: GoogleSheetsGamePayload
): Promise<{ synced: boolean; skipped?: boolean; error?: string }> {
  const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return { synced: false, skipped: true };
  }

  try {
    const payload = buildGoogleSheetsPayload(params);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { synced: false, error: `HTTP ${res.status}: ${txt.slice(0, 200)}` };
    }
    return { synced: true };
  } catch (err: any) {
    return { synced: false, error: err?.message || String(err) };
  }
}
