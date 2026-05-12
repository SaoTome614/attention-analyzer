// ユーザー登録時にスプレッドシートに記録（Apps Script 経由）
async function registerUserToSheets(username, birthday) {
  const appsScriptUrl = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbwtR5-oeBbYzezRlnY_4vi38KWwM_LOvzPL4KMrubVCNYAU9L6Hq7pMJlhcd5ViSATw/exec';
  
  console.log('📤 Sending request to Apps Script:', appsScriptUrl);
  
  const response = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      birthday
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

module.exports = { registerUserToSheets };
