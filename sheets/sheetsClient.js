function summarizeAppsScriptError(text) {
  const compact = String(text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!compact) {
    return '';
  }

  return compact.length > 180 ? `${compact.slice(0, 180)}...` : compact;
}

const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwszbc8YFtrDhZOyygMGKx5YVVKVGoaX_Vpwl_JpQqlOtntk6aw-CWVJYEWgcHnU005/exec';

function getAppsScriptUrl() {
  return process.env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL;
}

function buildAppsScriptRequestError(prefix, response, text, appsScriptUrl) {
  const body = summarizeAppsScriptError(text);

  if (response.status === 404) {
    const urlNote = appsScriptUrl ? ` Current URL: ${appsScriptUrl}` : '';
    return `${prefix}: Apps Script web app not found. Check the deployment URL and redeploy the web app if needed.${urlNote}`;
  }

  return body
    ? `${prefix}: ${response.status} ${response.statusText} - ${body}`
    : `${prefix}: ${response.status} ${response.statusText}`;
}

// ユーザー登録時にスプレッドシートに記録（Apps Script 経由）
async function registerUserToSheets(username, birthday, gender, handedness, uid) {
  const appsScriptUrl = getAppsScriptUrl();
  
  console.log('📤 Sending request to Apps Script:', appsScriptUrl);
  
  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      birthday,
      gender,
      handedness,
      uid: uid || ''
    })
  });
  
  console.log('📥 Apps Script response status:', response.status, response.statusText);
  
  if (!response.ok) {
    const text = await response.text();
    console.error('❌ Apps Script error:', summarizeAppsScriptError(text));
    throw new Error(buildAppsScriptRequestError('Failed to register user to sheets', response, text, appsScriptUrl));
  }
  
  const result = await response.json();
  console.log('✅ Apps Script result:', result);
  return result;
}

async function saveTaskResultToSheets({ username, taskType, metrics }) {
  const appsScriptUrl = getAppsScriptUrl();

  console.log('[sheetsClient] Posting to Apps Script:', { appsScriptUrl, username, taskType, metrics });

  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      action: 'saveTaskResult',
      username,
      taskType,
      metrics
    })
  });

  console.log('[sheetsClient] Apps Script response status:', response.status);

  if (!response.ok) {
    const text = await response.text();
    console.error('[sheetsClient] Apps Script error:', summarizeAppsScriptError(text));
    throw new Error(buildAppsScriptRequestError('Failed to save task result', response, text, appsScriptUrl));
  }

  const result = await response.json();
  console.log('[sheetsClient] Apps Script result:', result);
  return result;
}

async function getReportDataFromSheets(username, fatigueLevel) {
  const appsScriptUrl = getAppsScriptUrl();

  const url = new URL(appsScriptUrl);
  url.searchParams.set('action', 'reportData');
  url.searchParams.set('username', username);

  const parsedFatigueLevel = Number(fatigueLevel);
  if (Number.isInteger(parsedFatigueLevel) && parsedFatigueLevel >= 1 && parsedFatigueLevel <= 5) {
    url.searchParams.set('fatigueLevel', String(parsedFatigueLevel));
  }

  const response = await fetch(url.toString(), {
    method: 'GET'
  });

  if (!response.ok) {
    const text = await response.text();
    console.error('[sheetsClient] Apps Script error:', summarizeAppsScriptError(text));
    throw new Error(buildAppsScriptRequestError('Failed to load report data', response, text, appsScriptUrl));
  }

  return response.json();
}

module.exports = { registerUserToSheets, saveTaskResultToSheets, getReportDataFromSheets };
