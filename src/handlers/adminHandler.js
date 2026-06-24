const { adminMenu, adminBack, bannerMenu, captionMenu, priceMenu, slotEditMenu, listMenu, osvFamilyMenu,
  adminApproved, advancedMenu, paymentMethodsMenu, paymentMethodEdit, gateMenu,
} = require('../keyboards/admin');
const { safeEditText, answerCb } = require('../utils/safeEdit');
const { setSession, clearSession, getSession } = require('./sessionStore');
const { getPanel } = require('./adminPanelStore');
const orderService = require('../services/orderService');
const userService = require('../services/userService');
const { getSettings, updateSetting, BANNER_SCOPES, CAPTION_SCOPES, specOf, vpsOsFamilies,
  allPaymentMethods, paymentMethodByKey,
} = require('../services/settingService');
const { rupiah, statusLabel } = require('../utils/format');
const { config } = require('../config');
const Broadcast = require('../models/Broadcast');

// Edit the admin panel message with a new result + main menu (single-message UX).
// Also deletes the admin's input message so chat stays clean.
async function editPanel(ctx, text, kb = adminMenu()) {
  const panel = getPanel(ctx.from.id);
  // Best-effort: delete admin's text/photo input
  if (ctx.message) { try { await ctx.deleteMessage(ctx.message.message_id); } catch (_) {} }
  if (panel) {
    try {
      await ctx.telegram.editMessageText(panel.chatId, panel.messageId, undefined, text, {
        parse_mode: 'Markdown', ...kb,
      });
      return;
    } catch (_) { /* fallthrough to reply */ }
  }
  await ctx.reply(text, { parse_mode: 'Markdown', ...kb });
}

async function renderAdminHome(ctx) {
  const text =
`👑 *ADMIN PANEL*

Selamat datang, Admin.
Pilih menu di bawah untuk mengelola toko.`;
  return safeEditText(ctx, text, { parse_mode: 'Markdown', ...adminMenu() });
}

async function renderDashboard(ctx) {
  const [stats, users] = await Promise.all([orderService.dashboardStats(), userService.countUsers()]);
  const text =
`📊 *DASHBOARD REALTIME*

👥 Total User: *${users}*
🧾 Total Order: *${stats.totalOrders}*
📅 Order Hari Ini: *${stats.todayOrders}*

🕐 Pending Payment: *${stats.waitingPayment}*
🔎 Waiting Confirmation: *${stats.waitingReview}*
⚙️ Processing: *${stats.processing}*
✅ Success: *${stats.success}*

💰 Revenue: *${rupiah(stats.revenue)}*`;
  return safeEditText(ctx, text, { parse_mode: 'Markdown', ...adminBack() });
}

async function handleAdminText(ctx, bot) {
  const session = getSession(ctx.from.id);
  if (!session || !session.action || !session.action.startsWith('admin_')) return false;
  const text = ctx.message.text;

  if (session.action === 'admin_edit_banner') {
    await updateSetting({ [session.field]: text });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Banner *${session.label}* berhasil diubah.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_edit_caption') {
    await updateSetting({ [session.field]: text });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Caption *${session.label}* berhasil diubah.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_edit_price') {
    const price = parseInt(text.replace(/\D/g, ''), 10);
    if (!price || price < 0) return ctx.reply('⚠️ Harga tidak valid. Kirim ulang:');
    await updateSetting({ [session.field]: price });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Harga *${session.label}* berhasil diubah → ${rupiah(price)}.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_edit_spec') {
    await updateSetting({ [session.field]: text });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Spesifikasi *${session.label}* berhasil diubah.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_qris') {
    await updateSetting({ qrisImage: text });
    clearSession(ctx.from.id);
    return editPanel(ctx, '✅ QRIS berhasil diubah.\n\nPilih menu berikutnya:');
  }
  if (session.action === 'admin_broadcast') {
    clearSession(ctx.from.id);
    return doBroadcast(ctx, bot, text);
  }
  if (session.action === 'admin_edit_list') {
    // text is newline-separated list
    const items = text.split('\n').map(s => s.trim()).filter(Boolean);
    if (!items.length) return ctx.reply('⚠️ List tidak boleh kosong. Kirim ulang:');
    await updateSetting({ [session.field]: items });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ List *${session.label}* diperbarui (${items.length} item).\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_edit_osversions') {
    const items = text.split('\n').map(s => s.trim()).filter(Boolean);
    if (!items.length) return ctx.reply('⚠️ List tidak boleh kosong. Kirim ulang:');
    const s = await getSettings();
    const map = { ...(s.vpsOsVersions || {}) };
    map[session.family] = items;
    await updateSetting({ vpsOsVersions: map });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Versi OS *${session.family}* diperbarui (${items.length} item).\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_edit_text') {
    await updateSetting({ [session.field]: text });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ *${session.label}* berhasil diubah.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_autocancel') {
    const n = parseInt(text.replace(/\D/g, ''), 10);
    if (!Number.isFinite(n) || n < 0) return ctx.reply('⚠️ Angka tidak valid. Kirim ulang (menit):');
    await updateSetting({ autoCancelMinutes: n });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Auto-cancel diatur ke *${n} menit*.\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_receipt_channel') {
    const v = text.trim().toLowerCase() === 'hapus' ? '' : text.trim();
    await updateSetting({ receiptChannel: v });
    clearSession(ctx.from.id);
    return editPanel(ctx, v
      ? `✅ Channel resi diatur ke \`${v}\`.\n\nPastikan bot sudah jadi admin di channel tersebut.`
      : `✅ Channel resi dikosongkan. Resi tidak akan dikirim.`);
  }
  if (session.action === 'admin_gate_list') {
    const items = text.split('\n').map(s => s.trim()).filter(Boolean);
    await updateSetting({ requiredChannels: items });
    clearSession(ctx.from.id);
    return editPanel(ctx, `✅ Daftar channel diperbarui (${items.length} channel).\n\nPilih menu berikutnya:`);
  }
  if (session.action === 'admin_send_credentials') {
    const o = await orderService.getById(session.orderId);
    if (!o) { clearSession(ctx.from.id); return editPanel(ctx, '❌ Order tidak ditemukan.'); }
    await orderService.setStatus(o._id, o.status, { credentials: text });
    clearSession(ctx.from.id);
    try {
      await bot.telegram.sendMessage(o.userId,
`🔐 *KREDENSIAL PESANAN ANDA*

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}

\`\`\`
${text}
\`\`\`

_Simpan baik-baik. Jika ada kendala silakan hubungi admin._`,
        { parse_mode: 'Markdown' });
    } catch (e) { console.error('Send credentials failed:', e.message); }
    return editPanel(ctx, `✅ Kredensial terkirim ke user untuk invoice \`${o.invoice}\`.\n\nPilih menu berikutnya:`);
  }
  return false;
}

// ===== LIST EDITOR (regions / os families / versions) =====
async function showListMenu(ctx) {
  await answerCb(ctx);
  return safeEditText(ctx,
`🌍 *REGION / OS / VERSI*

Pilih daftar yang ingin diubah:
- Region VPS / RDP
- OS Family (VPS)
- Versi OS VPS per family
- Versi Windows / Linux RDP
- Teks garansi & replace`,
    { parse_mode: 'Markdown', ...listMenu() });
}

const LIST_LABELS = {
  vpsRegions: 'Region VPS',
  rdpRegions: 'Region RDP',
  vpsOsFamilies: 'OS Family VPS',
  rdpWindowsVersions: 'Versi Windows RDP',
  rdpLinuxVersions: 'Versi Linux RDP',
};

async function startEditList(ctx, field) {
  const label = LIST_LABELS[field];
  if (!label) { await answerCb(ctx, 'Tidak valid', true); return; }
  const s = await getSettings();
  const current = Array.isArray(s[field]) ? s[field] : [];
  setSession(ctx.from.id, { action: 'admin_edit_list', field, label });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *EDIT ${label.toUpperCase()}*

List saat ini:
\`\`\`
${current.join('\n') || '(kosong)'}
\`\`\`

Kirim *list baru* (satu item per baris). Item akan menggantikan list yang ada.`,
    { parse_mode: 'Markdown', ...adminBack() });
}

async function showOsvFamilyMenu(ctx) {
  const s = await getSettings();
  const fams = vpsOsFamilies(s);
  if (!fams.length) { await answerCb(ctx, 'OS Family kosong, edit dulu', true); return; }
  await answerCb(ctx);
  return safeEditText(ctx, '📦 *VERSI OS VPS*\n\nPilih OS family untuk mengubah daftar versinya:',
    { parse_mode: 'Markdown', ...osvFamilyMenu(fams) });
}

async function startEditOsVersions(ctx, famIdx) {
  const s = await getSettings();
  const fams = vpsOsFamilies(s);
  const family = fams[famIdx];
  if (!family) { await answerCb(ctx, 'Family tidak valid', true); return; }
  const current = (s.vpsOsVersions && s.vpsOsVersions[family]) || [];
  setSession(ctx.from.id, { action: 'admin_edit_osversions', family });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *EDIT VERSI ${family.toUpperCase()}*

List saat ini:
\`\`\`
${current.join('\n') || '(kosong)'}
\`\`\`

Kirim *list versi baru* (satu item per baris).`,
    { parse_mode: 'Markdown', ...adminBack() });
}

const TEXT_LABELS = {
  tierWarrantyLow: 'Garansi LOW',
  tierWarrantyBasic: 'Garansi BASIC',
  tierWarrantyMedium: 'Garansi MEDIUM',
  tierReplace: 'Replace Text',
};

async function startEditText(ctx, field) {
  const label = TEXT_LABELS[field];
  if (!label) { await answerCb(ctx, 'Tidak valid', true); return; }
  const s = await getSettings();
  const current = s[field] || '';
  setSession(ctx.from.id, { action: 'admin_edit_text', field, label });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *EDIT ${label.toUpperCase()}*

Nilai saat ini:
\`\`\`
${current}
\`\`\`

Kirim teks baru:`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// ===== Banner =====
async function showBannerMenu(ctx) {
  await answerCb(ctx);
  return safeEditText(ctx, '🖼 *UBAH BANNER*\n\nPilih banner yang ingin diubah:', {
    parse_mode: 'Markdown', ...bannerMenu(),
  });
}
async function startEditBanner(ctx, scopeKey) {
  const scope = BANNER_SCOPES[scopeKey];
  if (!scope) { await answerCb(ctx, 'Scope tidak valid', true); return; }
  setSession(ctx.from.id, { action: 'admin_edit_banner', field: scope.banner, label: scope.label });
  await answerCb(ctx);
  return safeEditText(ctx,
    `🖼 *UBAH BANNER ${scope.label.toUpperCase()}*\n\nKirim *foto* baru atau *URL gambar*:`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// ===== Caption =====
async function showCaptionMenu(ctx) {
  await answerCb(ctx);
  return safeEditText(ctx, '📝 *UBAH CAPTION*\n\nPilih caption yang ingin diubah:', {
    parse_mode: 'Markdown', ...captionMenu(),
  });
}
async function startEditCaption(ctx, scopeKey) {
  const scope = CAPTION_SCOPES[scopeKey];
  if (!scope) { await answerCb(ctx, 'Scope tidak valid', true); return; }
  const s = await getSettings();
  const currentVal = s[scope.caption] || '';
  setSession(ctx.from.id, { action: 'admin_edit_caption', field: scope.caption, label: scope.label });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *EDIT CAPTION ${scope.label.toUpperCase()}*

Caption saat ini:
\`\`\`
${currentVal.slice(0, 800)}
\`\`\`

Kirim *teks caption baru* (Markdown didukung):`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// ===== Price & Spec =====
async function showPriceMenu(ctx) {
  const s = await getSettings();
  const lines = [];
  for (const cat of ['vps', 'rdp']) {
    for (const i of [1, 2, 3]) {
      const { spec, price } = specOf(s, cat, i);
      lines.push(`*${cat.toUpperCase()} Spec ${i}* — ${rupiah(price)}\n${spec.replace(/\n/g, ' | ')}`);
    }
  }
  await answerCb(ctx);
  return safeEditText(ctx,
`💰 *UBAH HARGA & SPESIFIKASI*

${lines.join('\n\n')}

_Pilih slot yang ingin diubah:_`,
    { parse_mode: 'Markdown', ...priceMenu() });
}

async function showSlotEdit(ctx, category, slot) {
  const s = await getSettings();
  const { spec, price } = specOf(s, category, slot);
  await answerCb(ctx);
  return safeEditText(ctx,
`💰 *${category.toUpperCase()} SPEC ${slot}*

📝 Spesifikasi:
\`\`\`
${spec}
\`\`\`

💵 Harga: *${rupiah(price)}*

_Pilih yang ingin diubah:_`,
    { parse_mode: 'Markdown', ...slotEditMenu(category, slot) });
}

async function startEditSlot(ctx, category, slot, kind) {
  const label = `${category.toUpperCase()} Spec ${slot}`;
  if (kind === 'price') {
    setSession(ctx.from.id, { action: 'admin_edit_price', field: `${category}Price${slot}`, label });
    await answerCb(ctx);
    return safeEditText(ctx, `💰 Kirim *harga baru* untuk *${label}* (angka, tanpa titik):`,
      { parse_mode: 'Markdown', ...adminBack() });
  }
  if (kind === 'spec') {
    setSession(ctx.from.id, { action: 'admin_edit_spec', field: `${category}Spec${slot}`, label });
    await answerCb(ctx);
    return safeEditText(ctx,
`📝 Kirim *spesifikasi baru* untuk *${label}* (multi-baris diperbolehkan).

Contoh:
\`\`\`
2GB RAM
2 CPU
60GB SSD
3TB BW
\`\`\``,
      { parse_mode: 'Markdown', ...adminBack() });
  }
}

async function startEditQris(ctx) {
  setSession(ctx.from.id, { action: 'admin_qris' });
  await answerCb(ctx);
  return safeEditText(ctx, '💳 Kirim *foto QRIS* atau *URL gambar QRIS*:', { parse_mode: 'Markdown', ...adminBack() });
}

async function startBroadcast(ctx) {
  setSession(ctx.from.id, { action: 'admin_broadcast' });
  await answerCb(ctx);
  return safeEditText(ctx, '📢 Kirim *pesan broadcast* yang akan dikirim ke seluruh user:', { parse_mode: 'Markdown', ...adminBack() });
}

async function doBroadcast(ctx, bot, message) {
  const users = await userService.allUsers();
  let sent = 0, failed = 0;
  const adminIdStr = String(config.adminId);
  for (const u of users) {
    if (String(u.telegramId) === adminIdStr) continue;
    try {
      await bot.telegram.sendMessage(u.telegramId, `📢 *PENGUMUMAN*\n\n${message}`, { parse_mode: 'Markdown' });
      sent++;
    } catch (_) { failed++; }
    await new Promise(r => setTimeout(r, 40));
  }
  await Broadcast.create({ adminId: String(ctx.from.id), message, sent, failed });
  return editPanel(ctx, `✅ Broadcast selesai.\n\n📨 Terkirim: ${sent}\n❌ Gagal: ${failed}\n\nPilih menu berikutnya:`);
}

async function sendReceipt(bot, order, kind) {
  try {
    const s = await getSettings();
    const target = (s.receiptChannel || '').trim();
    if (!target) return;
    const channel = /^-?\d+$/.test(target) ? Number(target) : target;
    const lines = (order.description || '').split('\n').map(l => l.trim()).filter(Boolean);
    const ram = lines.find(l => /ram/i.test(l)) || '-';
    const cpu = lines.find(l => /cpu|core/i.test(l)) || '-';
    const ssd = lines.find(l => /ssd|disk/i.test(l)) || '-';
    const bw  = lines.find(l => /bw|bandwidth|tb/i.test(l)) || '-';
    const date = new Date(order.updatedAt || order.createdAt || Date.now()).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false });
    const header = kind === 'success'
      ? '🎉 *PESANAN SELESAI*'
      : '🧾 *RESI TRANSAKSI BARU*';
    const statusText = kind === 'success' ? '✅ Selesai / Success' : '✅ Pembayaran Diterima';
    const osLabel = order.category === 'vps'
      ? (order.osFamily || '-')
      : (order.osType === 'windows' ? 'Windows' : order.osType === 'linux' ? 'Linux' : (order.osFamily || '-'));
    const text =
`${header}

🧾 Invoice : \`${order.invoice}\`
👤 Username : @${order.username || '-'}
🆔 User ID : \`${order.userId}\`

📦 Produk : ${order.productName}
📛 Paket : ${(order.category || '').toUpperCase()} ${(order.tier || '').toUpperCase()}

🖥 RAM : ${ram}
⚙ CPU : ${cpu}
💾 SSD : ${ssd}
🌐 Bandwidth : ${bw}

📍 Region : ${order.region || '-'}
💿 OS : ${osLabel}
📀 Versi OS : ${order.osVersion || '-'}

💰 Harga : ${rupiah(order.total)}
🕒 Tanggal : ${date}
📌 Status : ${statusText}`;
    await bot.telegram.sendMessage(channel, text, { parse_mode: 'Markdown' });
  } catch (e) { console.error('Send receipt failed:', e.message); }
}

async function handleApprove(ctx, orderId, bot) {
  const o = await orderService.getById(orderId);
  if (!o) { await answerCb(ctx, 'Order tidak ditemukan', true); return; }
  if (o.status !== 'waiting_review') { await answerCb(ctx, `Order sudah ${statusLabel(o.status)}`, true); return; }
  await orderService.setStatus(o._id, 'processing');
  await answerCb(ctx, '✅ Approved');
  try {
    await ctx.editMessageCaption(
      `✅ *APPROVED*\n\n🧾 ${o.invoice}\n🛍 ${o.productName}\n💵 ${rupiah(o.total)}\n\n_Gunakan tombol di bawah untuk kirim kredensial atau tandai success._`,
      { parse_mode: 'Markdown', ...adminApproved(o._id.toString()) });
  } catch (_) {}
  // Kirim resi otomatis ke channel resi (jika diset admin)
  await sendReceipt(bot, await orderService.getById(o._id), 'approved');

  const s = await getSettings();
  // Parse spec lines from order.description (e.g. "4GB RAM\n2 CPU\n80GB SSD\n4TB BW")
  const lines = (o.description || '').split('\n').map(l => l.trim()).filter(Boolean);
  const ram = lines.find(l => /ram/i.test(l)) || '-';
  const cpu = lines.find(l => /cpu|core/i.test(l)) || '-';
  const ssd = lines.find(l => /ssd|disk/i.test(l)) || '-';
  const bw  = lines.find(l => /bw|bandwidth|tb/i.test(l)) || '-';
  const isVps = o.category === 'vps';
  const osIcon = isVps ? '💿' : '💻';
  const osLine = isVps
    ? `${osIcon} OS : ${o.osFamily || '-'}`
    : `${osIcon} OS : ${o.osType ? (o.osType === 'windows' ? 'Windows' : 'Linux') : (o.osFamily || '-')}`;
  const claimText =
`Halo Admin,

Saya ingin klaim pesanan ${o.category ? o.category.toUpperCase() : ''} saya.

🧾 Invoice : ${o.invoice}

📦 Paket : ${o.productName}

🖥 RAM : ${ram}
⚙ CPU : ${cpu}
💾 SSD : ${ssd}
🌐 Bandwidth : ${bw}

📍 Region : ${o.region || '-'}

${osLine}

📀 Versi OS :
${o.osVersion || '-'}

🛡 Garansi : ${o.warranty || '-'}
🔄 Replace : ${o.replace || '-'}

💰 Harga : ${rupiah(o.total)}

👤 Nama : ${o.name || '-'}
🆔 User ID : ${o.userId}

Mohon diproses.`;
  const msgTemplate = encodeURIComponent(claimText);
  const { Markup } = require('telegraf');
  const kb = Markup.inlineKeyboard([
    [Markup.button.url('📞 Hubungi Admin', `https://t.me/${config.adminUsername}?text=${msgTemplate}`)],
  ]);
  try {
    await bot.telegram.sendMessage(o.userId,
`${s.successPaymentCaption}

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}`,
      { parse_mode: 'Markdown', ...kb });
  } catch (e) { console.error('Notify user approve failed:', e.message); }

  // Optional: mark as success immediately if you want auto-complete; we keep "processing"
  // so admin can later mark success manually via DB or future button.
}

async function handleReject(ctx, orderId, bot) {
  const o = await orderService.getById(orderId);
  if (!o) { await answerCb(ctx, 'Order tidak ditemukan', true); return; }
  if (o.status !== 'waiting_review') { await answerCb(ctx, `Order sudah ${statusLabel(o.status)}`, true); return; }
  await orderService.setStatus(o._id, 'rejected');
  await answerCb(ctx, '❌ Rejected');
  try {
    await ctx.editMessageCaption(
      `❌ *REJECTED*\n\n🧾 ${o.invoice}\n🛍 ${o.productName}`,
      { parse_mode: 'Markdown' });
  } catch (_) {}
  const s = await getSettings();
  try {
    await bot.telegram.sendMessage(o.userId,
`${s.rejectPaymentCaption}

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}`,
      { parse_mode: 'Markdown' });
  } catch (e) { console.error('Notify user reject failed:', e.message); }
}

// ===== Mark Success / Send Credentials =====
async function handleMarkSuccess(ctx, orderId, bot) {
  const o = await orderService.getById(orderId);
  if (!o) { await answerCb(ctx, 'Order tidak ditemukan', true); return; }
  if (!['processing', 'waiting_review'].includes(o.status)) {
    await answerCb(ctx, `Order sudah ${statusLabel(o.status)}`, true); return;
  }
  await orderService.setStatus(o._id, 'success');
  await answerCb(ctx, '✅ Success');
  try {
    await ctx.editMessageCaption(
      `🎉 *SUCCESS*\n\n🧾 ${o.invoice}\n🛍 ${o.productName}\n💵 ${rupiah(o.total)}`,
      { parse_mode: 'Markdown' });
  } catch (_) {}
  try {
    await bot.telegram.sendMessage(o.userId,
`🎉 *Pesanan Anda telah selesai!*

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}

Terima kasih telah berbelanja. Jika ada kendala silakan hubungi admin.`,
      { parse_mode: 'Markdown' });
  } catch (e) { console.error('Notify success failed:', e.message); }
  await sendReceipt(bot, await orderService.getById(o._id), 'success');
}

async function startSendCredentials(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o) { await answerCb(ctx, 'Order tidak ditemukan', true); return; }
  setSession(ctx.from.id, { action: 'admin_send_credentials', orderId: String(o._id) });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *KIRIM KREDENSIAL*

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}

Kirim teks kredensial (IP, username, password, port, dst). Format bebas, akan diteruskan ke user.`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// ===== Advanced settings =====
async function showAdvancedMenu(ctx) {
  await answerCb(ctx);
  return safeEditText(ctx,
`⚙ *PENGATURAN LANJUTAN*

Pilih item yang ingin diubah:`,
    { parse_mode: 'Markdown', ...advancedMenu() });
}

async function startEditAutoCancel(ctx) {
  const s = await getSettings();
  setSession(ctx.from.id, { action: 'admin_autocancel' });
  await answerCb(ctx);
  return safeEditText(ctx,
`⏰ *AUTO-CANCEL ORDER*

Nilai saat ini: *${s.autoCancelMinutes} menit*

Order dengan status \`waiting_payment\` lebih lama dari nilai ini akan otomatis dibatalkan.
_Kirim angka baru (menit). 0 = nonaktif._`,
    { parse_mode: 'Markdown', ...adminBack() });
}

async function startEditReceiptChannel(ctx) {
  const s = await getSettings();
  setSession(ctx.from.id, { action: 'admin_receipt_channel' });
  await answerCb(ctx);
  return safeEditText(ctx,
`🧾 *CHANNEL RESI*

Nilai saat ini: \`${s.receiptChannel || '(belum diset)'}\`

Bot akan otomatis mengirim resi transaksi ke channel ini saat admin *APPROVE* pembayaran dan saat order *SUCCESS*.

Format yang didukung:
• \`@usernamechannel\` (channel publik)
• \`-100xxxxxxxxxx\` (channel/group privat — bot harus jadi admin)

Kirim nilai baru, atau kirim \`hapus\` untuk mengosongkan.`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// Multi-payment menu
async function showPaymentMethodsMenu(ctx) {
  const s = await getSettings();
  const methods = allPaymentMethods(s);
  await answerCb(ctx);
  return safeEditText(ctx,
`💳 *METODE PEMBAYARAN*

Aktifkan/nonaktifkan dan atur gambar & caption tiap metode.
${methods.map(m => `• ${m.enabled ? '✅' : '❌'} ${m.label}`).join('\n')}`,
    { parse_mode: 'Markdown', ...paymentMethodsMenu(methods) });
}

async function showPaymentMethodEdit(ctx, key) {
  const s = await getSettings();
  const m = paymentMethodByKey(s, key);
  if (!m) { await answerCb(ctx, 'Tidak valid', true); return; }
  await answerCb(ctx);
  return safeEditText(ctx,
`💳 *${m.label}*

Status: ${m.enabled ? '🟢 Aktif' : '🔴 Nonaktif'}

Caption saat ini:
\`\`\`
${(m.caption || '').slice(0, 600)}
\`\`\``,
    { parse_mode: 'Markdown', ...paymentMethodEdit(m) });
}

async function togglePaymentMethod(ctx, key) {
  const s = await getSettings();
  const m = paymentMethodByKey(s, key);
  if (!m) { await answerCb(ctx, 'Tidak valid', true); return; }
  const nextVal = m.enabled ? 'off' : 'on';
  await updateSetting({ [m.togField]: nextVal });
  await answerCb(ctx, m.enabled ? '🔴 Dinonaktifkan' : '🟢 Diaktifkan');
  return showPaymentMethodEdit(ctx, key);
}

async function startEditPmImage(ctx, key) {
  const s = await getSettings();
  const m = paymentMethodByKey(s, key);
  if (!m) { await answerCb(ctx, 'Tidak valid', true); return; }
  // Reuse admin_edit_banner action which adminPhotoHandler also processes
  setSession(ctx.from.id, { action: 'admin_edit_banner', field: m.imgField, label: `Gambar ${m.label}` });
  await answerCb(ctx);
  return safeEditText(ctx,
`🖼 *UBAH GAMBAR ${m.label.toUpperCase()}*

Kirim *foto baru* atau *URL gambar*:`,
    { parse_mode: 'Markdown', ...adminBack() });
}

async function startEditPmCaption(ctx, key) {
  const s = await getSettings();
  const m = paymentMethodByKey(s, key);
  if (!m) { await answerCb(ctx, 'Tidak valid', true); return; }
  setSession(ctx.from.id, { action: 'admin_edit_caption', field: m.capField, label: `Caption ${m.label}` });
  await answerCb(ctx);
  return safeEditText(ctx,
`📝 *UBAH CAPTION ${m.label.toUpperCase()}*

Caption saat ini:
\`\`\`
${(m.caption || '').slice(0, 600)}
\`\`\`

Kirim *teks caption baru* (Markdown didukung):`,
    { parse_mode: 'Markdown', ...adminBack() });
}

// Join gate menu
async function showGateMenu(ctx) {
  const s = await getSettings();
  const enabled = (s.joinGateEnabled || 'off') === 'on';
  const channels = Array.isArray(s.requiredChannels) ? s.requiredChannels : [];
  await answerCb(ctx);
  return safeEditText(ctx,
`📢 *CHANNEL WAJIB JOIN*

Status: ${enabled ? '🟢 Aktif' : '🔴 Nonaktif'}
Channel terdaftar (${channels.length}):
\`\`\`
${channels.join('\n') || '(kosong)'}
\`\`\`

_Format channel: \`@username\` atau \`t.me/+invitehash\` atau \`https://t.me/joinchat/...\`. Bot harus jadi admin di channel privat agar bisa cek membership._`,
    { parse_mode: 'Markdown', ...gateMenu(enabled) });
}

async function toggleGate(ctx) {
  const s = await getSettings();
  const next = (s.joinGateEnabled || 'off') === 'on' ? 'off' : 'on';
  await updateSetting({ joinGateEnabled: next });
  await answerCb(ctx, next === 'on' ? '🟢 Gate diaktifkan' : '🔴 Gate dinonaktifkan');
  return showGateMenu(ctx);
}

async function startEditGateList(ctx) {
  const s = await getSettings();
  const channels = Array.isArray(s.requiredChannels) ? s.requiredChannels : [];
  setSession(ctx.from.id, { action: 'admin_gate_list' });
  await answerCb(ctx);
  return safeEditText(ctx,
`📋 *EDIT DAFTAR CHANNEL WAJIB*

Daftar saat ini:
\`\`\`
${channels.join('\n') || '(kosong)'}
\`\`\`

Kirim daftar baru (satu channel per baris). Kirim "kosong" untuk mengosongkan list.`,
    { parse_mode: 'Markdown', ...adminBack() });
}

module.exports = {
  renderAdminHome, renderDashboard,
  showBannerMenu, startEditBanner,
  showCaptionMenu, startEditCaption,
  showPriceMenu, showSlotEdit, startEditSlot,
  startEditQris, startBroadcast,
  handleApprove, handleReject, handleAdminText,
  showListMenu, startEditList, showOsvFamilyMenu, startEditOsVersions, startEditText,
  handleMarkSuccess, startSendCredentials,
  showAdvancedMenu, startEditAutoCancel, startEditReceiptChannel,
  showPaymentMethodsMenu, showPaymentMethodEdit, togglePaymentMethod, startEditPmImage, startEditPmCaption,
  showGateMenu, toggleGate, startEditGateList,
};
