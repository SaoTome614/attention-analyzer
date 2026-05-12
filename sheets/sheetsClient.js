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

module.exports = { appendRow, readRange };
