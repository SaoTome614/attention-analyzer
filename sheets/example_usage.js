const { appendRow, readRange } = require('./sheetsClient');

(async () => {
  try {
    const now = new Date().toISOString();
    await appendRow([now, 'user123', 'taskA', 'pass'], 'Sheet1');
    console.log('Appended row');

    const rows = await readRange('Sheet1!A1:D100');
    console.log('Rows:', rows);
  } catch (err) {
    console.error('Error:', err);
  }
})();
