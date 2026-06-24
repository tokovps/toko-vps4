const express = require('express');
const { config, validateConfig } = require('./config');
const { connectDB } = require('./config/database');
const { buildBot } = require('./Bot');
const { cancelStaleOrders } = require('./services/orderService');
const { getSettings } = require('./services/settingService');

async function main() {
  const missing = validateConfig();
  if (missing.length) {
    console.error('❌ Missing env vars:', missing.join(', '));
    console.error('   Copy .env.example to .env and fill in your credentials.');
    process.exit(1);
  }

  await connectDB();
  const bot = buildBot();

  // Express keepalive (Render free tier)
  const app = express();
  app.get('/', (_req, res) => res.send('🤖 Telegram VPS/RDP Store Bot is running.'));
  app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

  if (config.webhookUrl) {
    const secretPath = `/tg/${bot.secretPathComponent ? bot.secretPathComponent() : 'webhook'}`;
    app.use(express.json());
    app.use(bot.webhookCallback(secretPath));
    await bot.telegram.setWebhook(`${config.webhookUrl}${secretPath}`);
    console.log('✅ Webhook set:', `${config.webhookUrl}${secretPath}`);
  } else {
    await bot.telegram.deleteWebhook().catch(() => {});
    bot.launch();
    console.log('✅ Bot started in long-polling mode');
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`✅ HTTP server listening on :${config.port}`);
  });

  // Cron: auto-cancel stale waiting_payment orders every 60s
  setInterval(async () => {
    try {
      const s = await getSettings();
      const n = parseInt(s.autoCancelMinutes, 10) || 0;
      if (n > 0) {
        const r = await cancelStaleOrders(n);
        if (r.cancelled > 0) console.log(`⏰ Auto-cancelled ${r.cancelled} stale orders (>${n}min)`);
      }
    } catch (e) { console.error('Auto-cancel cron error:', e.message); }
  }, 60 * 1000);

  process.once('SIGINT', () => { bot.stop('SIGINT'); process.exit(0); });
  process.once('SIGTERM', () => { bot.stop('SIGTERM'); process.exit(0); });
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
