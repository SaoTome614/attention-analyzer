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

function doGet(e) {
  try {
    const data = (e && e.parameter) || {};
    const action = String(data.action || "").trim();

    if (action === "reportData") {
      return handleReportData(data);
    }

    return jsonResponse({ success: true });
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
  const reactionRow = findNextRowWithGap(reactionSheet, 2, 2);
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
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 2);
      const col = findNextAttemptCol(sheet, row, 2);
      const avg = toNumber(metrics.averageReactionMs);
      const representativeValue = getRepresentativeValue(taskType, metrics);
      sheet.getRange(row, col).setValue(avg);
      sheet.getRange(row + 1, col).setValue(representativeValue);
      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "inhibitory_control") {
      const sheet = ss.getSheetByName("inhibitory_control");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.averageReactionMs));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.redIgnoreRate));
      sheet.getRange(row + 2, col).setValue(getRepresentativeValue(taskType, metrics));

      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "sustained_attention") {
      const sheet = ss.getSheetByName("sustained_attention");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.averageReactionMs));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.accuracyRate));
      sheet.getRange(row + 2, col).setValue(getRepresentativeValue(taskType, metrics));

      return jsonResponse({ success: true, taskType, row, col });
    }

    if (taskType === "multi_task") {
      const sheet = ss.getSheetByName("multi_task");
      const row = getOrCreateUserRowWithGap(sheet, username, 2, 3);
      const col = findNextAttemptCol(sheet, row, 2);

      sheet.getRange(row, col).setValue(toNumber(metrics.clickScore));
      sheet.getRange(row + 1, col).setValue(toNumber(metrics.pushScore));
      sheet.getRange(row + 2, col).setValue(getRepresentativeValue(taskType, metrics));

      return jsonResponse({ success: true, taskType, row, col });
    }

    return jsonResponse({ error: "Unknown taskType: " + taskType });
  } finally {
    lock.releaseLock();
  }
}

function handleReportData(data) {
  const username = String(data.username || "").trim();
  if (!username) return jsonResponse({ error: "username is required" });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const taskConfigs = [
    { taskType: "reaction_speed", sheetName: "reaction_speed", representativeRowOffset: 1, step: 2 },
    { taskType: "inhibitory_control", sheetName: "inhibitory_control", representativeRowOffset: 2, step: 3 },
    { taskType: "sustained_attention", sheetName: "sustained_attention", representativeRowOffset: 2, step: 3 },
    { taskType: "multi_task", sheetName: "multi_task", representativeRowOffset: 2, step: 3 }
  ];

  const tasks = {};
  for (const config of taskConfigs) {
    const sheet = ss.getSheetByName(config.sheetName);
    tasks[config.taskType] = buildReportTaskData(sheet, username, config);
  }

  return jsonResponse({
    success: true,
    username,
    tasks
  });
}

function buildReportTaskData(sheet, username, config) {
  if (!sheet) {
    return {
      userAverage: "",
      populationMean: "",
      populationStdDev: "",
      deviationScore: "",
      absoluteScore: "",
      sampleCount: 0
    };
  }

  const lastColumn = sheet.getLastColumn();
  const valueWidth = Math.max(lastColumn - 1, 0);
  const userRow = findUserRowForReport(sheet, username, config.step);

  // Compute the user's absolute score by reading the underlying metric rows (more robust than relying on stored representative)
  let userAbsolute = "";
  if (userRow > 0) {
    if (config.taskType === "reaction_speed") {
      const avgMs = averageNumericRow(sheet, userRow + 0, valueWidth);
      userAbsolute = avgMs === "" ? "" : reactionTimeToScore(avgMs);
    } else if (config.taskType === "inhibitory_control") {
      const avgMs = averageNumericRow(sheet, userRow + 0, valueWidth);
      const redIgnore = averageNumericRow(sheet, userRow + 1, valueWidth);
      userAbsolute = (avgMs === "" && redIgnore === "") ? "" : buildInhibitoryComposite(avgMs, redIgnore);
    } else if (config.taskType === "sustained_attention") {
      const avgMs = averageNumericRow(sheet, userRow + 0, valueWidth);
      const accuracy = averageNumericRow(sheet, userRow + 1, valueWidth);
      userAbsolute = (avgMs === "" && accuracy === "") ? "" : buildSustainedComposite(avgMs, accuracy);
    } else if (config.taskType === "multi_task") {
      const click = averageNumericRow(sheet, userRow + 0, valueWidth);
      const push = averageNumericRow(sheet, userRow + 1, valueWidth);
      userAbsolute = (click === "" && push === "") ? "" : buildMultiTaskComposite(click, push);
    }
  }

  const userAverages = [];
  const lastRow = Math.max(sheet.getLastRow(), 2);
  for (let row = 2; row <= lastRow; row += config.step) {
    const currentUsername = String(sheet.getRange(row, 1).getValue() || "").trim();
    if (!currentUsername) {
      continue;
    }

    // For population, compute absolute score per user using the same metric rows
    let absScore = "";
    if (config.taskType === "reaction_speed") {
      const avgMs = averageNumericRow(sheet, row + 0, valueWidth);
      absScore = avgMs === "" ? "" : reactionTimeToScore(avgMs);
    } else if (config.taskType === "inhibitory_control") {
      const avgMs = averageNumericRow(sheet, row + 0, valueWidth);
      const redIgnore = averageNumericRow(sheet, row + 1, valueWidth);
      absScore = (avgMs === "" && redIgnore === "") ? "" : buildInhibitoryComposite(avgMs, redIgnore);
    } else if (config.taskType === "sustained_attention") {
      const avgMs = averageNumericRow(sheet, row + 0, valueWidth);
      const accuracy = averageNumericRow(sheet, row + 1, valueWidth);
      absScore = (avgMs === "" && accuracy === "") ? "" : buildSustainedComposite(avgMs, accuracy);
    } else if (config.taskType === "multi_task") {
      const click = averageNumericRow(sheet, row + 0, valueWidth);
      const push = averageNumericRow(sheet, row + 1, valueWidth);
      absScore = (click === "" && push === "") ? "" : buildMultiTaskComposite(click, push);
    }

    if (absScore !== "") {
      userAverages.push(absScore);
    }
  }

  const populationMean = userAverages.length ? averageList(userAverages) : "";
  const populationStdDev = userAverages.length > 1 ? standardDeviation(userAverages, populationMean) : 0;
  // deviationScore kept for compatibility; compute from absolute scores
  const deviationScore = userAbsolute === "" || populationMean === ""
    ? ""
    : round1(populationStdDev === 0 ? 50 : 50 + (10 * (userAbsolute - populationMean) / populationStdDev));

  return {
    // userAverage is now the absolute score (0-100)
    userAverage: userAbsolute === "" ? "" : round1(userAbsolute),
    absoluteScore: userAbsolute === "" ? "" : round1(userAbsolute),
    populationMean: populationMean === "" ? "" : round1(populationMean),
    populationStdDev: round1(populationStdDev),
    deviationScore,
    sampleCount: userAverages.length
  };
}

function findUserRowForReport(sheet, username, step) {
  let row = 2;
  const lastRow = Math.max(sheet.getLastRow(), 2);

  while (row <= lastRow) {
    if (String(sheet.getRange(row, 1).getValue() || "").trim() === username) {
      return row;
    }

    row += step;
  }

  return -1;
}

function averageNumericRow(sheet, row, width) {
  if (width <= 0 || row < 1 || row > sheet.getMaxRows()) {
    return "";
  }

  const values = sheet.getRange(row, 2, 1, width).getValues()[0];
  const numbers = values
    .map(toNumber)
    .filter((value) => value !== "" && isFinite(value));

  if (!numbers.length) {
    return "";
  }

  return averageList(numbers);
}

function averageList(values) {
  if (!values.length) {
    return "";
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function standardDeviation(values, mean) {
  if (!values.length) {
    return 0;
  }

  const variance = values.reduce((sum, value) => {
    const delta = value - mean;
    return sum + (delta * delta);
  }, 0) / values.length;

  return Math.sqrt(variance);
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

function getRepresentativeValue(taskType, metrics) {
  const provided = metrics && metrics.representativeValue;
  const providedNumber = toNumber(provided);
  if (provided !== undefined && provided !== null && provided !== "" && providedNumber !== "") {
    return providedNumber;
  }

  if (taskType === "reaction_speed") {
    // Convert reaction time (ms) to absolute score 0-100 (higher is better)
    return reactionTimeToScore(toNumber(metrics.averageReactionMs));
  }

  if (taskType === "inhibitory_control") {
    // Build a 0-100 composite: reaction time -> 0-100, combine with redIgnoreRate(%)
    return buildInhibitoryComposite(toNumber(metrics.averageReactionMs), toNumber(metrics.redIgnoreRate));
  }

  if (taskType === "sustained_attention") {
    return buildSustainedComposite(toNumber(metrics.averageReactionMs), toNumber(metrics.accuracyRate));
  }

  if (taskType === "multi_task") {
    return buildMultiTaskComposite(toNumber(metrics.clickScore), toNumber(metrics.pushScore));
  }

  return "";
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