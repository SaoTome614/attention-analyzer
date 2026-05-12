const {google} = require('googleapis');
const path = require('path');

const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(__dirname, '..', 'credentials', 'service-account.json');
const spreadsheetId = process.env.SHEET_ID || '1S2tvmKLCdHaLH2eKTZKkGNSroFEJxogw-Rs26g3_7IM';

async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile,
    scopes: ['https://www.googleapis.com/auth/spreadsheets']
  });
  const authClient = await auth.getClient();
  return google.sheets({ version: 'v4', auth: authClient });
}

async function appendRow(values, sheetName = 'Sheet1') {
  const sheets = await getSheetsClient();
  const range = `${sheetName}!A:A`;
  const res = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [values] }
  });
  return res.data;
}

async function readRange(range) {
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range
  });
  return res.data.values || [];
}

async function getDataRowCount(sheetName) {
  const values = await readRange(`${sheetName}!A2:A`);
  return values.length;
}

async function updateRange(range, values) {
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: 'RAW',
    requestBody: { values }
  });
  return res.data;
}

// ユーザー登録時にスプレッドシートに記録
async function registerUserToSheets(username, birthday) {
  const [year, month, day] = birthday.split('/');
  const birthDate = new Date(Number(year), Number(month) - 1, Number(day));
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
  ) {
    age -= 1;
  }

  const usersNextRow = (await getDataRowCount('users')) + 2;
  await updateRange(`users!A${usersNextRow}:C${usersNextRow}`, [[username, birthday, age]]);

  const reactionSpeedNextRow = (await getDataRowCount('reaction_speed')) + 2;
  await updateRange(`reaction_speed!A${reactionSpeedNextRow}:A${reactionSpeedNextRow}`, [[username]]);

  const sheetsWithGap = ['inhibitory_control', 'sustained_attention', 'multi_task'];
  for (const sheetName of sheetsWithGap) {
    const nextRow = (await getDataRowCount(sheetName)) * 3 + 2;
    await updateRange(`${sheetName}!A${nextRow}:A${nextRow}`, [[username]]);
  }

  return true;
}

module.exports = { appendRow, readRange, registerUserToSheets };
