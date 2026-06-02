const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
// path already required below

const { registerUserToSheets, saveTaskResultToSheets, getReportDataFromSheets } = require('./sheets/sheetsClient');

const app = express();
// Optional Basic Auth for limited sharing. Set BASIC_AUTH_USER and BASIC_AUTH_PASS in environment to enable.
const BASIC_AUTH_USER = process.env.BASIC_AUTH_USER;
const BASIC_AUTH_PASS = process.env.BASIC_AUTH_PASS;
if (BASIC_AUTH_USER && BASIC_AUTH_PASS) {
  app.use((req, res, next) => {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Basic ')) {
      res.set('WWW-Authenticate', 'Basic realm="Restricted"');
      return res.status(401).send('Authentication required');
    }
    const creds = Buffer.from(auth.split(' ')[1], 'base64').toString('utf8');
    const [user, pass] = creds.split(':');
    if (user !== BASIC_AUTH_USER || pass !== BASIC_AUTH_PASS) {
      res.set('WWW-Authenticate', 'Basic realm="Restricted"');
      return res.status(401).send('Invalid credentials');
    }
    next();
  });
}
const PORT = process.env.PORT || 5000;
const DEBUG_API_LOGS = process.env.DEBUG_API_LOGS === '1';

function debugLog(...args) {
  if (DEBUG_API_LOGS) {
    console.log(...args);
  }
}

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

  debugLog('📝 Register user request:', { username, birthday, gender, handedness, uid });

  if (!username || !birthday) {
    return res.status(400).json({ error: 'username and birthday are required' });
  }

  try {
    debugLog('🔄 Calling registerUserToSheets...');
    const result = await registerUserToSheets(username, birthday, gender, handedness, uid);
    debugLog('✅ registerUserToSheets success:', result);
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

  debugLog('[/api/task-result] Received:', { username, taskType, metrics });

  if (!username || !taskType || !metrics || typeof metrics !== 'object') {
    console.error('[/api/task-result] Invalid params');
    return res.status(400).json({ error: 'username, taskType and metrics are required' });
  }

  try {
    debugLog('[/api/task-result] Calling saveTaskResultToSheets...');
    const result = await saveTaskResultToSheets({ username, taskType, metrics });
    debugLog('[/api/task-result] Success:', result);
    res.json({ success: true, result });
  } catch (error) {
    console.error('[/api/task-result] Error:', error.message);
    res.status(500).json({ error: error.message || 'Failed to save task result to sheets' });
  }
});

app.get('/api/report-data', async (req, res) => {
  const { username, fatigueLevel } = req.query;

  if (!username || !String(username).trim()) {
    return res.status(400).json({ error: 'username is required' });
  }

  try {
    const result = await getReportDataFromSheets(String(username).trim(), fatigueLevel);
    // Heuristic rescaling for legacy small-scale representative values
    try {
      const tasks = result?.tasks || {};
      const observed = [];
      Object.keys(tasks).forEach((k) => {
        const t = tasks[k];
        if (t && typeof t.absoluteScore === 'number') observed.push(t.absoluteScore);
      });
      const maxObserved = observed.length ? Math.max.apply(null, observed) : 0;
      debugLog('[/api/report-data] maxObserved absoluteScore:', maxObserved);

      if (maxObserved > 0 && maxObserved <= 1) {
        Object.keys(tasks).forEach((k) => {
          const t = tasks[k];
          if (!t) return;
          if (typeof t.userAverage === 'number') t.userAverage = Math.round(t.userAverage * 1000) / 10;
          if (typeof t.absoluteScore === 'number') t.absoluteScore = Math.round(t.absoluteScore * 1000) / 10;
          if (typeof t.populationMean === 'number') t.populationMean = Math.round(t.populationMean * 1000) / 10;
          if (typeof t.populationStdDev === 'number') t.populationStdDev = Math.round(t.populationStdDev * 1000) / 10;
        });
      } else if (maxObserved > 0 && maxObserved <= 10) {
        Object.keys(tasks).forEach((k) => {
          const t = tasks[k];
          if (!t) return;
          if (typeof t.userAverage === 'number') t.userAverage = Math.round(t.userAverage * 100) / 10;
          if (typeof t.absoluteScore === 'number') t.absoluteScore = Math.round(t.absoluteScore * 100) / 10;
          if (typeof t.populationMean === 'number') t.populationMean = Math.round(t.populationMean * 100) / 10;
          if (typeof t.populationStdDev === 'number') t.populationStdDev = Math.round(t.populationStdDev * 100) / 10;
        });
      }
    } catch (e) {
      console.warn('Rescale heuristic failed:', e && e.message);
    }

    res.json({ success: true, result });
  } catch (error) {
    console.error('[/api/report-data] Error:', error.message);
    res.status(500).json({ error: error.message || 'Failed to load report data' });
  }
});

// For public non-API GETs, discourage indexing; then serve build if present
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});

const buildPath = path.join(__dirname, 'build');
if (fs.existsSync(buildPath)) {
  app.use(express.static(buildPath));

  // Catch-all: serve index.html so React Router works
  app.get(/.*/, (req, res) => {
    res.sendFile(path.join(buildPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
