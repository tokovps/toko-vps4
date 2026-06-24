const { Telegraf } = require('telegraf');
const { config } = require('./config');
const { attachUser, isAdmin, adminOnly } = require('./middlewares/auth');
const { antiSpamCallback } = require('./middlewares/antiSpam');
const { getSettings } = require('./services/settingService');

const { startCommand } = require('./commands/start');
const { adminCommand } = require('./commands/admin');
const { addAdminCommand, removeAdminCommand, listAdminsCommand } = require('./commands/adminManage');

const userHandler = require('./handlers/userHandler');
const orderHandler = require('./handlers/orderHandler');
const adminHandler = require('./handlers/adminHandler');
const adminPhotoHandler = require('./handlers/adminPhotoHandler');
const { getSession, clearSession } = require('./handlers/sessionStore');
const { setPanel } = require('./handlers/adminPanelStore');

function buildBot() {
  const bot = new Telegraf(config.botToken);

  bot.catch((err, ctx) => { console.error('Bot error for', ctx.updateType, err); });

  bot.use(attachUser);
  bot.use(antiSpamCallback());

  // Track active admin panel message_id on each admin callback so subsequent
  // text/photo inputs can edit that exact message (single-panel UX).
  bot.use(async (ctx, next) => {
    if (ctx.callbackQuery && ctx.callbackQuery.message && ctx.state.isAdmin) {
      const m = ctx.callbackQuery.message;
      setPanel(ctx.from.id, m.chat.id, m.message_id);
    }
    return next();
  });

  // Join-gate middleware: block non-admin users until they joined required channels
  bot.use(async (ctx, next) => {
    if (!ctx.from || ctx.state.isAdmin) return next();
    // Allow gate recheck callback through
    const data = ctx.callbackQuery && ctx.callbackQuery.data;
    if (data && data.startsWith('joingate:')) return next();
    try {
      const s = await getSettings();
      const enabled = (s.joinGateEnabled || 'off') === 'on';
      const channels = Array.isArray(s.requiredChannels) ? s.requiredChannels : [];
      if (!enabled || !channels.length) return next();
      const blocked = await isUserBlocked(bot, channels, ctx.from.id);
      if (blocked) {
        await userHandler.renderJoinGate(ctx);
        if (ctx.callbackQuery) { try { await ctx.answerCbQuery('Mohon join channel terlebih dahulu', { show_alert: true }); } catch (_) {} }
        return;
      }
    } catch (e) { console.error('Gate check error:', e.message); }
    return next();
  });

  bot.start(startCommand);
  bot.command('admin', adminOnly(), adminCommand);
  bot.command('addadmin', addAdminCommand);
  bot.command('removeadmin', removeAdminCommand);
  bot.command('listadmins', listAdminsCommand);

  bot.action('noop', async (ctx) => { await ctx.answerCbQuery().catch(()=>{}); });

  // ===== USER =====
  bot.action('menu:home', async (ctx) => { clearSession(ctx.from.id); await userHandler.renderHome(ctx); await ctx.answerCbQuery().catch(()=>{}); });
  bot.action('menu:vps', async (ctx) => {
    const active = await require('./services/orderService').userActiveOrders(ctx.from.id);
    if (active.length) { await userHandler.renderActiveOrderBlocker(ctx); await ctx.answerCbQuery('⚠️ Ada transaksi aktif', true).catch(()=>{}); return; }
    await userHandler.renderTiers(ctx, 'vps'); await ctx.answerCbQuery().catch(()=>{});
  });
  bot.action('menu:rdp', async (ctx) => {
    const active = await require('./services/orderService').userActiveOrders(ctx.from.id);
    if (active.length) { await userHandler.renderActiveOrderBlocker(ctx); await ctx.answerCbQuery('⚠️ Ada transaksi aktif', true).catch(()=>{}); return; }
    await userHandler.renderTiers(ctx, 'rdp'); await ctx.answerCbQuery().catch(()=>{});
  });
  bot.action('menu:orders', async (ctx) => { await userHandler.renderOrders(ctx); await ctx.answerCbQuery().catch(()=>{}); });
  bot.action('menu:contact', async (ctx) => { await userHandler.renderContact(ctx); await ctx.answerCbQuery().catch(()=>{}); });

  bot.action(/^tier:(vps|rdp):(low|basic|medium)$/, async (ctx) => {
    await userHandler.renderTierProducts(ctx, ctx.match[1], ctx.match[2]);
    await ctx.answerCbQuery().catch(()=>{});
  });

  bot.action(/^spec:(vps|rdp):(low|basic|medium):([123])$/, async (ctx) => {
    await orderHandler.handleSpecSelect(ctx, ctx.match[1], ctx.match[2], ctx.match[3]);
  });
  bot.action(/^reg:(\d+)$/, async (ctx) => { await orderHandler.handleRegionSelect(ctx, parseInt(ctx.match[1], 10)); });
  bot.action(/^osf:(\d+)$/, async (ctx) => { await orderHandler.handleOsFamilySelect(ctx, parseInt(ctx.match[1], 10)); });
  bot.action(/^osv:(\d+)$/, async (ctx) => { await orderHandler.handleVpsOsVersionSelect(ctx, parseInt(ctx.match[1], 10)); });
  bot.action(/^rdpos:(windows|linux)$/, async (ctx) => { await orderHandler.handleRdpOsTypeSelect(ctx, ctx.match[1]); });
  bot.action(/^rdpv:(\d+)$/, async (ctx) => { await orderHandler.handleRdpVersionSelect(ctx, parseInt(ctx.match[1], 10)); });
  bot.action(/^back:(region|osf|rdpos|osv|rdpv)$/, async (ctx) => { await orderHandler.handleBack(ctx, ctx.match[1]); });
  bot.action('confirm:order', async (ctx) => { await orderHandler.handleConfirmOrder(ctx); });

  bot.action(/^order:([a-f0-9]+)$/, async (ctx) => { await userHandler.renderOrderDetail(ctx, ctx.match[1]); await ctx.answerCbQuery().catch(()=>{}); });
  bot.action(/^pay:([a-f0-9]+)$/, async (ctx) => { await userHandler.renderPayment(ctx, ctx.match[1]); await ctx.answerCbQuery().catch(()=>{}); });
  bot.action(/^proof:([a-f0-9]+)$/, async (ctx) => { await orderHandler.handleUploadProofRequest(ctx, ctx.match[1]); });
  bot.action(/^cancel:([a-f0-9]+)$/, async (ctx) => { await orderHandler.handleCancel(ctx, ctx.match[1]); });
  bot.action(/^pm:(qris|dana|ovo|gopay):([a-f0-9]+)$/, async (ctx) => { await orderHandler.handlePickMethod(ctx, ctx.match[1], ctx.match[2]); });
  bot.action(/^chgmethod:([a-f0-9]+)$/, async (ctx) => { await orderHandler.handleChangeMethod(ctx, ctx.match[1]); });
  bot.action('joingate:check', async (ctx) => {
    try {
      const s = await getSettings();
      const channels = Array.isArray(s.requiredChannels) ? s.requiredChannels : [];
      const blocked = await isUserBlocked(bot, channels, ctx.from.id);
      if (blocked) {
        await ctx.answerCbQuery('❌ Anda belum join semua channel', { show_alert: true }).catch(()=>{});
        return userHandler.renderJoinGate(ctx);
      }
      await ctx.answerCbQuery('✅ Verifikasi berhasil').catch(()=>{});
      return userHandler.renderHome(ctx);
    } catch (e) { await ctx.answerCbQuery('Error: ' + e.message, { show_alert: true }).catch(()=>{}); }
  });

  // ===== ADMIN =====
  const adminGuard = adminOnly();

  bot.action('a:home', adminGuard, async (ctx) => { clearSession(ctx.from.id); await adminHandler.renderAdminHome(ctx); await ctx.answerCbQuery().catch(()=>{}); });
  bot.action('a:close', adminGuard, async (ctx) => { clearSession(ctx.from.id); try { await ctx.deleteMessage(); } catch(_) {} await ctx.answerCbQuery('Ditutup').catch(()=>{}); });
  bot.action('a:dashboard', adminGuard, async (ctx) => { await adminHandler.renderDashboard(ctx); await ctx.answerCbQuery().catch(()=>{}); });

  bot.action('a:banner:menu', adminGuard, async (ctx) => { await adminHandler.showBannerMenu(ctx); });
  bot.action(/^a:banner:(home|payment|orders|vpsLow|vpsBasic|vpsMedium|rdpLow|rdpBasic|rdpMedium)$/, adminGuard, async (ctx) => {
    await adminHandler.startEditBanner(ctx, ctx.match[1]);
  });

  bot.action('a:caption:menu', adminGuard, async (ctx) => { await adminHandler.showCaptionMenu(ctx); });
  bot.action(/^a:caption:(home|payment|orders|vpsLow|vpsBasic|vpsMedium|rdpLow|rdpBasic|rdpMedium|contactAdmin|joinChannel|successPayment|rejectPayment|processingOrder)$/, adminGuard, async (ctx) => {
    await adminHandler.startEditCaption(ctx, ctx.match[1]);
  });

  bot.action('a:price:menu', adminGuard, async (ctx) => { await adminHandler.showPriceMenu(ctx); });
  bot.action(/^a:price:(vps|rdp):([123])$/, adminGuard, async (ctx) => { await adminHandler.showSlotEdit(ctx, ctx.match[1], ctx.match[2]); });
  bot.action(/^a:edit:(vps|rdp):([123]):(price|spec)$/, adminGuard, async (ctx) => {
    await adminHandler.startEditSlot(ctx, ctx.match[1], ctx.match[2], ctx.match[3]);
  });

  bot.action('a:qris', adminGuard, async (ctx) => { await adminHandler.startEditQris(ctx); });
  bot.action('a:broadcast', adminGuard, async (ctx) => { await adminHandler.startBroadcast(ctx); });

  // List / Region / OS / Version editor
  bot.action('a:list:menu', adminGuard, async (ctx) => { await adminHandler.showListMenu(ctx); });
  bot.action(/^a:list:(vpsRegions|rdpRegions|vpsOsFamilies|rdpWindowsVersions|rdpLinuxVersions)$/, adminGuard, async (ctx) => {
    await adminHandler.startEditList(ctx, ctx.match[1]);
  });
  bot.action('a:osv:menu', adminGuard, async (ctx) => { await adminHandler.showOsvFamilyMenu(ctx); });
  bot.action(/^a:osv:fam:(\d+)$/, adminGuard, async (ctx) => { await adminHandler.startEditOsVersions(ctx, parseInt(ctx.match[1], 10)); });
  bot.action(/^a:txt:(tierWarrantyLow|tierWarrantyBasic|tierWarrantyMedium|tierReplace)$/, adminGuard, async (ctx) => {
    await adminHandler.startEditText(ctx, ctx.match[1]);
  });

  bot.action(/^a:approve:([a-f0-9]+)$/, adminGuard, async (ctx) => { await adminHandler.handleApprove(ctx, ctx.match[1], bot); });
  bot.action(/^a:reject:([a-f0-9]+)$/, adminGuard, async (ctx) => { await adminHandler.handleReject(ctx, ctx.match[1], bot); });
  bot.action(/^a:success:([a-f0-9]+)$/, adminGuard, async (ctx) => { await adminHandler.handleMarkSuccess(ctx, ctx.match[1], bot); });
  bot.action(/^a:cred:([a-f0-9]+)$/, adminGuard, async (ctx) => { await adminHandler.startSendCredentials(ctx, ctx.match[1]); });

  // Advanced settings
  bot.action('a:adv:menu', adminGuard, async (ctx) => { await adminHandler.showAdvancedMenu(ctx); });
  bot.action('a:autocancel', adminGuard, async (ctx) => { await adminHandler.startEditAutoCancel(ctx); });
  bot.action('a:receipt', adminGuard, async (ctx) => { await adminHandler.startEditReceiptChannel(ctx); });

  // Multi-payment
  bot.action('a:pm:menu', adminGuard, async (ctx) => { await adminHandler.showPaymentMethodsMenu(ctx); });
  bot.action(/^a:pm:(qris|dana|ovo|gopay)$/, adminGuard, async (ctx) => { await adminHandler.showPaymentMethodEdit(ctx, ctx.match[1]); });
  bot.action(/^a:pm:(qris|dana|ovo|gopay):tog$/, adminGuard, async (ctx) => { await adminHandler.togglePaymentMethod(ctx, ctx.match[1]); });
  bot.action(/^a:pm:(qris|dana|ovo|gopay):img$/, adminGuard, async (ctx) => { await adminHandler.startEditPmImage(ctx, ctx.match[1]); });
  bot.action(/^a:pm:(qris|dana|ovo|gopay):cap$/, adminGuard, async (ctx) => { await adminHandler.startEditPmCaption(ctx, ctx.match[1]); });

  // Join gate
  bot.action('a:gate:menu', adminGuard, async (ctx) => { await adminHandler.showGateMenu(ctx); });
  bot.action('a:gate:tog', adminGuard, async (ctx) => { await adminHandler.toggleGate(ctx); });
  bot.action('a:gate:list', adminGuard, async (ctx) => { await adminHandler.startEditGateList(ctx); });

  // ===== MESSAGE HANDLERS =====
  bot.on('photo', async (ctx) => {
    const session = getSession(ctx.from.id);
    if (session && session.action === 'upload_proof') return orderHandler.handleProofPhoto(ctx, session, bot);
    if (await isAdmin(ctx.from.id)) await adminPhotoHandler.handleAdminPhoto(ctx);
  });

  bot.on('text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) return;
    if (await isAdmin(ctx.from.id)) await adminHandler.handleAdminText(ctx, bot);
  });

  return bot;
}

// Check if user is NOT a member of all required channels.
// channels: array of strings ('@username' or '-100...' or 'https://t.me/username' or invite link)
async function isUserBlocked(bot, channels, userId) {
  for (const ch of channels) {
    const target = resolveChannelTarget(ch);
    if (!target) {
      // Unresolvable (e.g. invite link) — safer to block so admin notices misconfig
      return true;
    }
    try {
      const m = await bot.telegram.getChatMember(target, userId);
      const status = m && m.status;
      if (!status || ['left', 'kicked', 'banned'].includes(status)) return true;
    } catch (e) {
      // If bot can't query (not admin in private channel, wrong id), treat as blocked
      return true;
    }
  }
  return false;
}

function resolveChannelTarget(ch) {
  if (!ch) return null;
  let t = String(ch).trim();
  if (!t) return null;
  // Numeric chat id (e.g. -100...)
  if (/^-?\d+$/.test(t)) return Number(t);
  // @username
  if (t.startsWith('@')) return t;
  // URL forms: https://t.me/username, http://t.me/username, t.me/username
  const urlMatch = t.match(/^(?:https?:\/\/)?t\.me\/([^/?#\s]+)/i);
  if (urlMatch) {
    const name = urlMatch[1];
    // Invite link (joinchat or +hash) — no public username, can't resolve via getChatMember
    if (name.toLowerCase() === 'joinchat' || name.startsWith('+')) return null;
    return '@' + name;
  }
  // Bare username without @
  if (/^[A-Za-z][A-Za-z0-9_]{3,}$/.test(t)) return '@' + t;
  return null;
}

module.exports = { buildBot, isUserBlocked };
