const orderService = require('../services/orderService');
const { setSession, getSession, clearSession } = require('./sessionStore');
const userHandler = require('./userHandler');
const { answerCb, safeEditMedia } = require('../utils/safeEdit');
const {
  getSettings, specOf,
  regionsOf, vpsOsFamilies, vpsOsVersionsOf,
  rdpWindowsVersions, rdpLinuxVersions, warrantyOf,
  enabledPaymentMethods, paymentMethodByKey,
} = require('../services/settingService');
const { rupiah } = require('../utils/format');
const { config } = require('../config');
const { tryLock } = require('../utils/locks');

// ============ NEW BUY FLOW ============
// Step 1: User picked spec → start flow (store in session, render region)
async function handleSpecSelect(ctx, category, tier, slot) {
  const active = await orderService.userActiveOrders(ctx.from.id);
  if (active && active.length > 0) {
    await answerCb(ctx, '⚠️ Anda masih memiliki transaksi aktif', true);
    return userHandler.renderActiveOrderBlocker(ctx);
  }
  const s = await getSettings();
  const { price } = specOf(s, category, slot);
  if (!price || price <= 0) {
    await answerCb(ctx, 'Harga belum diatur admin', true);
    return;
  }
  setSession(ctx.from.id, {
    action: 'buy_flow',
    step: 'region',
    category, tier, slot: parseInt(slot, 10),
  });
  await answerCb(ctx);
  return userHandler.renderRegion(ctx, getSession(ctx.from.id));
}

// Step 2: region selected
async function handleRegionSelect(ctx, idx) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow') { await answerCb(ctx, 'Sesi habis. Mulai ulang.', true); return userHandler.renderHome(ctx); }
  const s = await getSettings();
  const regions = regionsOf(s, sel.category);
  const region = regions[idx - 1];
  if (!region) { await answerCb(ctx, 'Region tidak valid', true); return; }
  sel.region = region;
  sel.step = sel.category === 'vps' ? 'osFamily' : 'osType';
  setSession(ctx.from.id, sel);
  await answerCb(ctx);
  if (sel.category === 'vps') return userHandler.renderOsFamily(ctx, sel);
  return userHandler.renderRdpOsType(ctx, sel);
}

// Step 3a (VPS): OS family selected
async function handleOsFamilySelect(ctx, idx) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow' || sel.category !== 'vps') { await answerCb(ctx, 'Sesi tidak valid', true); return; }
  const s = await getSettings();
  const families = vpsOsFamilies(s);
  const fam = families[idx - 1];
  if (!fam) { await answerCb(ctx, 'OS tidak valid', true); return; }
  sel.osFamily = fam;
  sel.step = 'osVersion';
  setSession(ctx.from.id, sel);
  await answerCb(ctx);
  return userHandler.renderOsVersion(ctx, sel);
}

// Step 3b (RDP): OS type selected
async function handleRdpOsTypeSelect(ctx, osType) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow' || sel.category !== 'rdp') { await answerCb(ctx, 'Sesi tidak valid', true); return; }
  if (!['windows', 'linux'].includes(osType)) { await answerCb(ctx, 'OS tidak valid', true); return; }
  sel.osType = osType;
  sel.osFamily = osType === 'windows' ? 'Windows' : 'Linux';
  sel.step = 'osVersion';
  setSession(ctx.from.id, sel);
  await answerCb(ctx);
  return userHandler.renderRdpVersion(ctx, sel);
}

// Step 4 (VPS): OS version selected
async function handleVpsOsVersionSelect(ctx, idx) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow' || sel.category !== 'vps') { await answerCb(ctx, 'Sesi tidak valid', true); return; }
  const s = await getSettings();
  const versions = vpsOsVersionsOf(s, sel.osFamily);
  const ver = versions[idx - 1];
  if (!ver) { await answerCb(ctx, 'Versi tidak valid', true); return; }
  sel.osVersion = ver;
  sel.step = 'confirm';
  setSession(ctx.from.id, sel);
  await answerCb(ctx);
  return userHandler.renderConfirmation(ctx, sel);
}

// Step 4 (RDP): version selected
async function handleRdpVersionSelect(ctx, idx) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow' || sel.category !== 'rdp') { await answerCb(ctx, 'Sesi tidak valid', true); return; }
  const s = await getSettings();
  const versions = sel.osType === 'windows' ? rdpWindowsVersions(s) : rdpLinuxVersions(s);
  const ver = versions[idx - 1];
  if (!ver) { await answerCb(ctx, 'Versi tidak valid', true); return; }
  sel.osVersion = ver;
  sel.step = 'confirm';
  setSession(ctx.from.id, sel);
  await answerCb(ctx);
  return userHandler.renderConfirmation(ctx, sel);
}

// Back navigation within buy flow
async function handleBack(ctx, where) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow') { await answerCb(ctx); return userHandler.renderHome(ctx); }
  await answerCb(ctx);
  if (where === 'region') {
    sel.step = 'region'; sel.osFamily = ''; sel.osType = ''; sel.osVersion = '';
    setSession(ctx.from.id, sel);
    return userHandler.renderRegion(ctx, sel);
  }
  if (where === 'osf') {
    sel.step = 'osFamily'; sel.osVersion = '';
    setSession(ctx.from.id, sel);
    return userHandler.renderOsFamily(ctx, sel);
  }
  if (where === 'rdpos') {
    sel.step = 'osType'; sel.osVersion = ''; sel.osType = '';
    setSession(ctx.from.id, sel);
    return userHandler.renderRdpOsType(ctx, sel);
  }
  if (where === 'osv') {
    sel.step = 'osVersion';
    setSession(ctx.from.id, sel);
    return userHandler.renderOsVersion(ctx, sel);
  }
  if (where === 'rdpv') {
    sel.step = 'osVersion';
    setSession(ctx.from.id, sel);
    return userHandler.renderRdpVersion(ctx, sel);
  }
}

// Step 5: Confirm → create order → render payment
async function handleConfirmOrder(ctx) {
  const sel = getSession(ctx.from.id);
  if (!sel || sel.action !== 'buy_flow' || sel.step !== 'confirm') {
    await answerCb(ctx, 'Sesi tidak valid. Mulai ulang.', true);
    return userHandler.renderHome(ctx);
  }
  const lockKey = `buy:${ctx.from.id}:${sel.category}:${sel.tier}:${sel.slot}`;
  if (!tryLock(lockKey)) { await answerCb(ctx, '⏳ Memproses...'); return; }

  const active = await orderService.userActiveOrders(ctx.from.id);
  if (active && active.length > 0) {
    await answerCb(ctx, '⚠️ Anda masih memiliki transaksi aktif', true);
    return userHandler.renderActiveOrderBlocker(ctx);
  }

  const s = await getSettings();
  const { spec, price } = specOf(s, sel.category, sel.slot);
  if (!price || price <= 0) { await answerCb(ctx, 'Harga belum diatur admin', true); return; }

  const warranty = warrantyOf(s, sel.tier);
  const order = await orderService.createOrder({
    from: ctx.from,
    category: sel.category, tier: sel.tier, slot: sel.slot,
    spec, price,
    region: sel.region,
    osType: sel.osType || '',
    osFamily: sel.osFamily,
    osVersion: sel.osVersion,
    warranty,
    replace: s.tierReplace,
  });
  clearSession(ctx.from.id);
  await answerCb(ctx, '✅ Invoice dibuat');

  // Route based on enabled payment methods
  const enabled = enabledPaymentMethods(s);
  if (!enabled.length) {
    await answerCb(ctx, 'Belum ada metode pembayaran aktif', true);
    return userHandler.renderOrderDetail(ctx, order._id.toString());
  }
  if (enabled.length === 1) {
    order.paymentMethod = enabled[0].key;
    await orderService.setStatus(order._id, 'waiting_payment', { paymentMethod: enabled[0].key });
    return userHandler.renderPayment(ctx, order._id.toString());
  }
  return userHandler.renderMethodSelector(ctx, order._id.toString());
}

// User picks a payment method
async function handlePickMethod(ctx, key, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) { await answerCb(ctx, 'Pesanan tidak ditemukan', true); return; }
  if (o.status !== 'waiting_payment') { await answerCb(ctx, 'Status tidak valid', true); return; }
  const s = await getSettings();
  const m = paymentMethodByKey(s, key);
  if (!m || !m.enabled) { await answerCb(ctx, 'Metode tidak tersedia', true); return; }
  await orderService.setStatus(o._id, 'waiting_payment', { paymentMethod: key });
  await answerCb(ctx, `✅ Metode ${m.label} dipilih`);
  return userHandler.renderPayment(ctx, orderId);
}

// User wants to change method
async function handleChangeMethod(ctx, orderId) {
  await answerCb(ctx);
  return userHandler.renderMethodSelector(ctx, orderId);
}

// ============ EXISTING HANDLERS (Proof / Cancel) ============
async function handleUploadProofRequest(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    await answerCb(ctx, 'Pesanan tidak ditemukan', true);
    return;
  }
  if (o.status !== 'waiting_payment') {
    await answerCb(ctx, 'Tidak dapat upload bukti pada status ini', true);
    return;
  }
  setSession(ctx.from.id, { action: 'upload_proof', orderId: o._id.toString() });
  await answerCb(ctx);
  const s = await getSettings();
  const m = paymentMethodByKey(s, o.paymentMethod) || { image: s.qrisImage, label: 'QRIS' };
  const { Markup } = require('telegraf');
  return safeEditMedia(ctx, {
    type: 'photo', media: m.image,
    caption: `📤 *UPLOAD BUKTI TRANSFER*\n\n🧾 Invoice: \`${o.invoice}\`\n💳 Metode: *${m.label}*\n\n_Kirim foto bukti transfer Anda sekarang._`,
    parse_mode: 'Markdown',
  }, Markup.inlineKeyboard([[Markup.button.callback('❌ Batalkan', `order:${o._id}`)]]));
}

async function handleProofPhoto(ctx, session, bot) {
  const o = await orderService.getById(session.orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    clearSession(ctx.from.id);
    return ctx.reply('❌ Pesanan tidak ditemukan.');
  }
  if (o.status !== 'waiting_payment') {
    clearSession(ctx.from.id);
    return ctx.reply('⚠️ Pesanan sudah diproses sebelumnya.');
  }
  const photos = ctx.message.photo;
  const last = photos[photos.length - 1];
  const fileId = last.file_id;
  const uid = last.file_unique_id || '';

  // Anti-fraud: cek duplikat bukti
  if (uid) {
    const dup = await orderService.findExistingProofUid(uid);
    if (dup && String(dup._id) !== String(o._id)) {
      return ctx.reply(`🚫 *Bukti transfer ditolak.*\n\nFoto yang sama sudah pernah digunakan pada invoice lain (\`${dup.invoice}\`). Silakan kirim bukti asli.`,
        { parse_mode: 'Markdown' });
    }
  }

  await orderService.setStatus(o._id, 'waiting_review', { paymentProof: fileId, paymentProofUid: uid });
  clearSession(ctx.from.id);

  await ctx.reply(`✅ Bukti transfer diterima.\n\n🧾 Invoice: ${o.invoice}\n📌 Status: 🔎 Menunggu Konfirmasi Admin`);

  try {
    const caption =
`🔔 *BUKTI TRANSFER BARU*

👤 Nama: ${o.name || '-'}
🆔 Username: @${o.username || '-'}
🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}
📝 Spec:
${o.description || '-'}
${o.region ? `🌍 Region: ${o.region}\n` : ''}${o.osFamily ? `💿 OS: ${o.osFamily}\n` : ''}${o.osVersion ? `📦 Versi: ${o.osVersion}\n` : ''}💳 Metode: ${o.paymentMethod || 'qris'}
💵 Total: *${rupiah(o.total)}*`;
    const { orderReview } = require('../keyboards/admin');
    await bot.telegram.sendPhoto(config.adminId, fileId, {
      caption, parse_mode: 'Markdown', ...orderReview(o._id.toString()),
    });
  } catch (e) { console.error('Notify admin failed:', e.message); }
}

async function handleCancel(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    await answerCb(ctx, 'Pesanan tidak ditemukan', true);
    return;
  }
  if (!['waiting_payment', 'waiting_review'].includes(o.status)) {
    await answerCb(ctx, 'Pesanan tidak dapat dibatalkan', true);
    return userHandler.renderOrderDetail(ctx, orderId);
  }
  await orderService.setStatus(o._id, 'cancelled');
  clearSession(ctx.from.id);
  await answerCb(ctx, '❌ Pesanan dibatalkan');
  return userHandler.renderOrders(ctx);
}

module.exports = {
  handleSpecSelect,
  handleRegionSelect,
  handleOsFamilySelect,
  handleRdpOsTypeSelect,
  handleVpsOsVersionSelect,
  handleRdpVersionSelect,
  handleBack,
  handleConfirmOrder,
  handlePickMethod,
  handleChangeMethod,
  handleUploadProofRequest,
  handleProofPhoto,
  handleCancel,
};
