require('dotenv').config();

const config = {
  apiId: Number(process.env.API_ID || 0),
  apiHash: process.env.API_HASH || '',
  phone: process.env.PHONE || '',
  botUsername: process.env.BOT_USERNAME || 'BakeryRushBot',
  startParam: process.env.START_PARAM || 'ref_6537113113',
  sessionFile: process.env.SESSION_FILE || 'session/session.txt',
  initDataFile: 'session/initData.txt',

  // --- Auto-play settings (milliseconds / seconds) ---
  LOOP_MIN_MS: 2 * 60 * 1000,
  LOOP_MAX_MS: 8 * 60 * 1000,
  AUTO_TASKS: true,
  AUTO_REFRESH_INITDATA: true,
  INITDATA_MAX_AGE_SECONDS: 60 * 60,

  // --- Channel join settings ---
  AUTO_JOIN_CHANNELS: true,
  JOIN_DELAY_MS: 3000,
  JOIN_RETRY_LIMIT: 3,

  // --- Ads settings ---
  AUTO_WATCH_ADS: true,
  AD_WATCH_MIN_MS: 5000,
  AD_WATCH_MAX_MS: 15000,
  AD_COOLDOWN_MIN_MS: 30000,
  AD_COOLDOWN_MAX_MS: 120000,

  // --- Human-like behavior ---
  HUMAN_LIKE: true,
  IDLE_CYCLE_CHANCE: 0.15,
  NETWORK_RETRIES: 3,
};

module.exports = config;
