function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = data.action || "registerUser";

    if (action === "saveTaskResult") {
      return handleSaveTaskResult(data);
    }

    return handleRegisterUser(data);
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}

function handleRegisterUser(data) {
  const username = String(data.username || "").trim();
  const birthday = String(data.birthday || "").trim();
  const gender = String(data.gender || "").trim();
  const handedness = String(data.handedness || "").trim();
  const uid = String(data.uid || "").trim();
  if (!username || !birthday) return jsonResponse({ error: "Missing required fields" });

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const usersSheet = ss.getSheetByName("users");
  const usersRow = findNextRowSequential(usersSheet, 2);
  const age = calculateAgeFromBirthday(birthday);
  // 列順を: A=生年月日, B=年齢, C=性別, D=利き手, E=ユーザー名, F=ユーザーid
  usersSheet.getRange(usersRow, 1, 1, 6).setValues([[birthday, age, gender, handedness, username, uid]]);
  // 年齢がシートの表示形式で日付になってしまう場合があるため、年齢セルの表示形式を整数に固定する
  try {
    usersSheet.getRange(usersRow, 2).setNumberFormat("0");
  } catch (e) {
    // setNumberFormat が失敗しても処理全体は継続させる
    console.warn('Failed to set number format for age cell:', e);
  }

  const reactionSheet = ss.getSheetByName("reaction_speed");
  const reactionRow = findNextRowSequential(reactionSheet, 2);
  reactionSheet.getRange(reactionRow, 1).setValue(username);

  const gapSheets = ["inhibitory_control", "sustained_attention", "multi_task"];
  const gapRows = {};
  for (const name of gapSheets) {
    const sheet = ss.getSheetByName(name);
    const row = findNextRowWithGap(sheet, 2, 3);
    sheet.getRange(row, 1).setValue(username);
    gapRows[name + "Row"] = row;
  }

  return jsonResponse({
    success: true,
    usersRow,
    reactionRow,
    ...gapRows
  });
}

function handleSaveTaskResult(data) {
  const username = String(data.username || "").trim();
  const taskType = String(data.taskType || "").trim();
  const metrics = data.metrics || {};
  if (!username || !taskType) return jsonResponse({ error: "username and taskType are required" });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return jsonResponse({ error: "Could not obtain lock" });

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (taskType === "reaction_speed") {
      const sheet = ss.getSheetByName("reaction_speed");
      const row = getOrCreateUserRowSequential(sheet, username, 2);
      const col = findNextAttemptCol(sheet, row, 2);
      // 保存: 上段に直接測定した平均反応時間を、
      // その下の行に代表評価値（reactionTimeToScore）を保存する
      const avg = toNumber(metrics.averageReactionMs);
      sheet.getRange(row, col).setValue(avg);
      const score = reactionTimeToScore(avg);
      sheet.getRange(row + 1, col).setValue(round1(score));
      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "inhibitory_control") {
      const sheet = ss.getSheetByName("inhibitory_control");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.averageReactionMs));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.redIgnoreRate));
      var compositeProvided = normalizeBlank(metrics.compositeScore);
      var composite;
      if (compositeProvided === "") {
        composite = buildInhibitoryComposite(toNumber(metrics.averageReactionMs), toNumber(metrics.redIgnoreRate));
      } else {
        composite = toNumber(metrics.compositeScore);
      }
      sheet.getRange(row + 2, col).setValue(composite);

      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "sustained_attention") {
      const sheet = ss.getSheetByName("sustained_attention");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.averageReactionMs));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.accuracyRate));
      var compositeProvided = normalizeBlank(metrics.compositeScore);
      var composite;
      if (compositeProvided === "") {
        composite = buildSustainedComposite(toNumber(metrics.averageReactionMs), toNumber(metrics.accuracyRate));
      } else {
        composite = toNumber(metrics.compositeScore);
      }
      sheet.getRange(row + 2, col).setValue(composite);

      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "multi_task") {
      const sheet = ss.getSheetByName("multi_task");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.clickScore));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.pushScore));
      var compositeProvided = normalizeBlank(metrics.compositeScore);
      var composite;
      if (compositeProvided === "") {
        composite = buildMultiTaskComposite(toNumber(metrics.clickScore), toNumber(metrics.pushScore));
      } else {
        composite = toNumber(metrics.compositeScore);
      }
      sheet.getRange(row + 2, col).setValue(composite);

      return jsonResponse({ success: true, taskType, row, col });
    }

    return jsonResponse({ error: "Unknown taskType: " + taskType });
  } finally {
    lock.releaseLock();
  }
}

function findNextRowSequential(sheet, startRow) {
  const max = 3000;
  const values = sheet.getRange(startRow, 1, max, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (!String(values[i][0] || "").trim()) return startRow + i;
  }
  return startRow + values.length;
}

function findNextRowWithGap(sheet, startRow, step) {
  let row = startRow;
  for (let i = 0; i < 3000; i++) {
    if (!String(sheet.getRange(row, 1).getValue() || "").trim()) return row;
    row += step;
  }
  return row;
}

function getOrCreateUserRowSequential(sheet, username, startRow) {
  const found = findUserRowSequential(sheet, username, startRow);
  if (found > 0) return found;
  const row = findNextRowSequential(sheet, startRow);
  sheet.getRange(row, 1).setValue(username);
  return row;
}

function getOrCreateUserRowWithGap(sheet, username, startRow, step) {
  const found = findUserRowWithGap(sheet, username, startRow, step);
  if (found > 0) return found;
  const row = findNextRowWithGap(sheet, startRow, step);
  sheet.getRange(row, 1).setValue(username);
  return row;
}

function findUserRowSequential(sheet, username, startRow) {
  const max = Math.max(sheet.getLastRow() - startRow + 1, 1);
  const values = sheet.getRange(startRow, 1, max, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0] || "").trim() === username) return startRow + i;
  }
  return -1;
}

function findUserRowWithGap(sheet, username, startRow, step) {
  let row = startRow;
  const maxRow = Math.max(sheet.getLastRow(), startRow);
  while (row <= maxRow + step) {
    if (String(sheet.getRange(row, 1).getValue() || "").trim() === username) return row;
    row += step;
  }
  return -1;
}

function findNextAttemptCol(sheet, row, startCol) {
  const maxCols = Math.max(sheet.getLastColumn() - startCol + 1, 1);
  const values = sheet.getRange(row, startCol, 1, maxCols).getValues()[0];
  for (let i = 0; i < values.length; i++) {
    if (!String(values[i] || "").trim()) return startCol + i;
  }
  return startCol + values.length;
}

function calculateAgeFromBirthday(birthday) {
  const parts = String(birthday).split("/");
  if (parts.length < 3) return "";
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return "";
  const birth = new Date(y, m - 1, d);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

function toNumber(value) {
  const n = Number(value);
  return isFinite(n) ? n : "";
}

function normalizeBlank(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  return text === "" ? "" : value;
}

function jsonResponse(obj) {
  const output = ContentService.createTextOutput(JSON.stringify(obj));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function reactionTimeToScore(ms) {
  if (!isFinite(ms) || ms <= 0) return 0;
  var minRt = 200;
  var maxRt = 1200;
  var normalized = 1 - ((ms - minRt) / (maxRt - minRt));
  normalized = clamp(normalized, 0, 1);
  return Math.round(normalized * 1000) / 10; // 0-100 with 1 decimal
}

function buildInhibitoryComposite(avgMs, redIgnoreRate) {
  var rtScore = reactionTimeToScore(avgMs);
  return round1((rtScore * 0.5) + (clamp(toNumber(redIgnoreRate), 0, 100) * 0.5));
}

function buildSustainedComposite(avgMs, accuracyRate) {
  var rtScore = reactionTimeToScore(avgMs);
  return round1((rtScore * 0.5) + (clamp(toNumber(accuracyRate), 0, 100) * 0.5));
}

function buildMultiTaskComposite(clickScore, pushScore) {
  return round1((clamp(toNumber(clickScore), 0, 100) * 0.5) + (clamp(toNumber(pushScore), 0, 100) * 0.5));
}