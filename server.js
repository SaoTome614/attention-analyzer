const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
require('dotenv').config();

const { registerUserToSheets, saveTaskResultToSheets, getReportDataFromSheets } = require('./sheets/sheetsClient');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// ヘルスチェック
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK' });
});

// ユーザー登録エンドポイント
app.post('/api/register-user', async (req, res) => {
  const { username, birthday, gender, handedness, uid } = req.body;

  console.log('📝 Register user request:', { username, birthday, gender, handedness, uid });

  if (!username || !birthday) {
    return res.status(400).json({ error: 'username and birthday are required' });
  }

  try {
    console.log('🔄 Calling registerUserToSheets...');
    const result = await registerUserToSheets(username, birthday, gender, handedness, uid);
    console.log('✅ registerUserToSheets success:', result);
    res.json({ success: true, message: `User "${username}" registered to sheets` });
  } catch (error) {
    console.error('❌ Error registering user:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: error.message || 'Failed to register user to sheets' });
  }
});

// 課題結果保存エンドポイント
app.post('/api/task-result', async (req, res) => {
  const { username, taskType, metrics } = req.body;

  console.log('[/api/task-result] Received:', { username, taskType, metrics });

  if (!username || !taskType || !metrics || typeof metrics !== 'object') {
    console.error('[/api/task-result] Invalid params');
    return res.status(400).json({ error: 'username, taskType and metrics are required' });
  }

  try {
    console.log('[/api/task-result] Calling saveTaskResultToSheets...');
    const result = await saveTaskResultToSheets({ username, taskType, metrics });
    console.log('[/api/task-result] Success:', result);
    res.json({ success: true, result });
  } catch (error) {
    console.error('[/api/task-result] Error:', error.message);
    res.status(500).json({ error: error.message || 'Failed to save task result to sheets' });
  }
});

app.get('/api/report-data', async (req, res) => {
  const { username } = req.query;

  if (!username || !String(username).trim()) {
    return res.status(400).json({ error: 'username is required' });
  }

  try {
    const result = await getReportDataFromSheets(String(username).trim());
    res.json({ success: true, result });
  } catch (error) {
    console.error('[/api/report-data] Error:', error.message);
    res.status(500).json({ error: error.message || 'Failed to load report data' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
