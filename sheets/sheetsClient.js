// ユーザー登録時にスプレッドシートに記録（Apps Script 経由）
async function registerUserToSheets(username, birthday, gender, handedness, uid) {
  const appsScriptUrl = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbz4P5HkfQG3wmX0siR_CvoqP15O5CABbjCfq7p41OStixHycPyKqtmKUmo-Ci8GpZu7nw/exec';
  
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
    console.error('❌ Apps Script error:', text);
    throw new Error(`Failed to register user to sheets: ${response.statusText} - ${text}`);
  }
  
  const result = await response.json();
  console.log('✅ Apps Script result:', result);
  return result;
}

async function saveTaskResultToSheets({ username, taskType, metrics }) {
  const appsScriptUrl = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbz4P5HkfQG3wmX0siR_CvoqP15O5CABbjCfq7p41OStixHycPyKqtmKUmo-Ci8GpZu7nw/exec';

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
    console.error('[sheetsClient] Apps Script error:', text);
    throw new Error(`Failed to save task result: ${response.statusText} - ${text}`);
  }

  const result = await response.json();
  console.log('[sheetsClient] Apps Script result:', result);
  return result;
}

async function getReportDataFromSheets(username) {
  const appsScriptUrl = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbz4P5HkfQG3wmX0siR_CvoqP15O5CABbjCfq7p41OStixHycPyKqtmKUmo-Ci8GpZu7nw/exec';

  const url = new URL(appsScriptUrl);
  url.searchParams.set('action', 'reportData');
  url.searchParams.set('username', username);

  const response = await fetch(url.toString(), {
    method: 'GET'
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to load report data: ${response.statusText} - ${text}`);
  }

  return response.json();
}

module.exports = { registerUserToSheets, saveTaskResultToSheets, getReportDataFromSheets };
