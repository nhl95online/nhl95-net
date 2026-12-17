/**
 * NHL95.net <-> Google Sheets Two-Way Sync (Apps Script Web App)
 * Paste into your Google Sheet: Extensions -> Apps Script -> Deploy -> Manage deployments -> Edit (New version) -> Deploy
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action === 'sync_all_games' && Array.isArray(payload.games)) {
      var count = 0;
      for (var i = 0; i < payload.games.length; i++) {
        var g = payload.games[i];
        writeSingleGame(ss, g);
        count++;
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true, gamesSynced: count }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (payload.action !== 'append_game') {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown action' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    writeSingleGame(ss, payload);
    var gameId = payload.rawData && payload.rawData.GameID;

    return ContentService.createTextOutput(JSON.stringify({ ok: true, gameId: gameId }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function writeSingleGame(ss, payload) {
  if (payload.rawData) {
    appendRawDataRow(ss.getSheetByName('RawData'), payload.rawData);
  }
  if (Array.isArray(payload.rawScoring) && payload.rawScoring.length > 0) {
    appendRawScoringRows(ss.getSheetByName('RawScoring'), payload.rawScoring);
  }
  if (Array.isArray(payload.rawPenalty) && payload.rawPenalty.length > 0) {
    appendRawPenaltyRows(ss.getSheetByName('RawPenalty'), payload.rawPenalty);
  }
  if (Array.isArray(payload.rawPlayer) && payload.rawPlayer.length > 0) {
    appendRawPlayerRows(ss.getSheetByName('RawPlayer'), payload.rawPlayer);
  }
}

function findFirstEmptyRow(sheet, checkCol, startRow) {
  var lastRow = Math.max(sheet.getLastRow(), startRow);
  if (lastRow < startRow) return startRow;
  var vals = sheet.getRange(startRow, checkCol, lastRow - startRow + 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    var v = String(vals[i][0] || '').trim();
    if (!v || v === '#N/A' || v === '/') {
      return startRow + i;
    }
  }
  return lastRow + 1;
}

function hasGameIdInCol(sheet, col, startRow, gameId) {
  if (!gameId) return false;
  var lastRow = sheet.getLastRow();
  if (lastRow < startRow) return false;
  var vals = sheet.getRange(startRow, col, lastRow - startRow + 1, 1).getValues();
  var target = String(gameId);
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0] || '').trim() === target) return true;
  }
  return false;
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || '';
  if (action === 'get_coaches') {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Coaches') || ss.getSheetByName('Active');
    if (!sheet) {
      return ContentService.createTextOutput(JSON.stringify({ coaches: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return ContentService.createTextOutput(JSON.stringify({ coaches: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var headers = values[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
    var teamIdx = headers.findIndex(function (h) { return h === 'team' || h === 'abbr' || h === 'abbreviation' || h === 'team_abbr'; });
    var coachIdx = headers.findIndex(function (h) { return h === 'coach' || h === 'coach_name' || h === 'gm' || h === 'owner'; });
    var discordIdx = headers.findIndex(function (h) { return h.indexOf('discord') !== -1; });

    var coaches = [];
    if (teamIdx !== -1 && coachIdx !== -1) {
      for (var r = 1; r < values.length; r++) {
        var abbr = String(values[r][teamIdx] || '').trim().toUpperCase();
        var cname = String(values[r][coachIdx] || '').trim();
        if (abbr && cname && abbr.length <= 4) {
          coaches.push({
            teamAbbr: abbr,
            coachName: cname,
            discordHandle: discordIdx !== -1 ? String(values[r][discordIdx] || '').trim() : ''
          });
        }
      }
    }
    return ContentService.createTextOutput(JSON.stringify({ coaches: coaches }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function appendRawDataRow(sheet, d) {
  if (!sheet) return;
  if (hasGameIdInCol(sheet, 1, 2, d.GameID)) return;
  // Column 8 (H = Home) is empty on template rows
  var targetRow = findFirstEmptyRow(sheet, 8, 2);
  var row = [
    d.GameID, d.League_ID, d.SubLeague, d.Season, d.Type, d.Matchup, d.Home, d.Away,
    d.H_Sh, d.H_Pen, d.H_Pim, d.H_Atk, d.H_G, d.H_Fow, d.H_Chk, d.H_PsA, d.H_PCm,
    d.H_PPm, d.H_PPg, d.H_PPa, d.H_PPs, d.H_SHg, d.H_BkA, d.H_BkAg, d.H_1xA, d.H_1xG,
    d.H_PnS, d.H_PnG, d.H_1S, d.H_2S, d.H_3S, d.H_OS, d.H_1G, d.H_2G, d.H_3G, d.H_OG,
    d.A_Sh, d.A_Pen, d.A_Pim, d.A_Atk, d.A_G, d.A_Fow, d.A_Chk, d.A_PsA, d.A_PCm,
    d.A_PPm, d.A_PPg, d.A_PPa, d.A_PPs, d.A_SHg, d.A_BkA, d.A_BkAg, d.A_1xA, d.A_1xG,
    d.A_PnS, d.A_PnG, d.A_1S, d.A_2S, d.A_3S, d.A_OS, d.A_1G, d.A_2G, d.A_3G, d.A_OG,
    d.TFO, d.OT, d.Time
  ];
  sheet.getRange(targetRow, 1, 1, row.length).setValues([row]);
}

function appendRawScoringRows(sheet, rows) {
  if (!sheet || !rows.length) return;
  if (hasGameIdInCol(sheet, 6, 2, rows[0].GameID)) return;
  // Column 11 (K = GOALscorer) is empty on template rows
  var startRow = findFirstEmptyRow(sheet, 11, 2);
  var values = rows.map(function (r, idx) {
    return [
      startRow + idx - 1, r.League, r.SubLeague, r.Year, r.Type, r.GameID, r.GoalNum,
      r.Period, r.TIME, r.TEAM, r.GOALscorer, r.ASSIST1, r.ASSIST2, r.TYPE
    ];
  });
  sheet.getRange(startRow, 1, values.length, values[0].length).setValues(values);
}

function appendRawPenaltyRows(sheet, rows) {
  if (!sheet || !rows.length) return;
  if (hasGameIdInCol(sheet, 6, 2, rows[0].GameID)) return;
  // Column 11 (K = Penalty) is empty on template rows
  var startRow = findFirstEmptyRow(sheet, 11, 2);
  var values = rows.map(function (r, idx) {
    return [
      startRow + idx - 1, r.League, r.SubLeague, r.Season, r.Type, r.GameID, r.PenNum,
      r.PERIOD, r.TIME, r.TEAM, r.Penalty, r.PenType
    ];
  });
  sheet.getRange(startRow, 1, values.length, values[0].length).setValues(values);
}

function appendRawPlayerRows(sheet, rows) {
  if (!sheet || !rows.length) return;
  if (hasGameIdInCol(sheet, 6, 3, rows[0].GameID)) return;
  // Column 8 (H = Name) is empty on template rows
  var startRow = findFirstEmptyRow(sheet, 8, 3);
  var values = rows.map(function (r) {
    var isG = String(r.Pos || '').toUpperCase() === 'G';
    return [
      r.Playersem_ID, r.League, r.SubLeague, r.Season, r.Type, r.GameID, r.Team, r.Name,
      r.Pos, r.G, r.A, r.PTS, r.SO, r.GA, r.SV, r.SH,
      isG ? r.W : r.CHK,
      isG ? r.L : r.PIM,
      isG ? r.T : r.PP,
      isG ? r.OTL : r.SH_PTS,
      r.TOI
    ];
  });
  sheet.getRange(startRow, 1, values.length, values[0].length).setValues(values);
}
