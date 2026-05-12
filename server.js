const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
require('dotenv').config();

const { registerUserToSheets } = require('./sheets/sheetsClient');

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
  const { username, birthday } = req.body;

  console.log('📝 Register user request:', { username, birthday });

  if (!username || !birthday) {
    return res.status(400).json({ error: 'username and birthday are required' });
  }

  try {
    console.log('🔄 Calling registerUserToSheets...');
    const result = await registerUserToSheets(username, birthday);
    console.log('✅ registerUserToSheets success:', result);
    res.json({ success: true, message: `User "${username}" registered to sheets` });
  } catch (error) {
    console.error('❌ Error registering user:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: error.message || 'Failed to register user to sheets' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
