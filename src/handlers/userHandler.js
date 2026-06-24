const { safeEditMedia, answerCb } = require('../utils/safeEdit');
const { mainMenu, backHome, tierMenu, slotButtons, paymentActions, paymentMethodKeyboard, joinGateKeyboard, ordersList, orderActions, blockerMenu,
  regionKeyboard, osFamilyKeyboard, osVersionKeyboard, rdpOsTypeKeyboard, rdpVersionKeyboard, confirmKeyboard,
} = require('../keyboards/user');
const { getSettings, tierFields, specOf,
  regionsOf, vpsOsFamilies, vpsOsVersionsOf, rdpWindowsVersions, rdpLinuxVersions, warrantyOf,
  enabledPaymentMethods, paymentMethodByKey,
} = require('../services/settingService');
const orderService = require('../services/orderService');
const userService = require('../services/userService');
const { config } = require('../config');
const { rupiah, statusLabel } = require('../utils/format');

function buildSpecList(settings, category) {
  const divider = '━━━━━━━━━━━━━━━━━━━━';
  const blocks = [1, 2, 3].map(i => {
    const { spec, price } = specOf(settings, category, i);
    return `[ ${i} ] ${spec.split('\n').map(l => l.trim()).filter(Boolean).join('\n')}\n└─➤ ${rupiah(price)}`;
  });
  return `${divider}\n${blocks.join(`\n${divider}\n`)}\n${divider}`;
}

async function renderHome(ctx) {
  const s = await getSettings();
  const [totalUsers, txSuccess, myTx] = await Promise.all([
    userService.countUsers(),
    orderService.countAllSuccess(),
    orderService.countUserSuccess(ctx.from.id),
  ]);
  const userName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || '-';
  const caption =
`${s.homeCaption}

━━━━━━━━━━━━━━━━━━━━
👤 *INFORMASI USER*
🆔 Id User : \`${ctx.from.id}\`
💳 Nama User : ${userName}
💰 Transaksi USER : *${myTx}*

🤖 *INFORMASI BOT*
👥 Total User : *${totalUsers}*
💯 Transaksi Sukses : *${txSuccess}*
━━━━━━━━━━━━━━━━━━━━`;

  await safeEditMedia(ctx, {
    type: 'photo', media: s.homeBanner,
    caption, parse_mode: 'Markdown',
  }, mainMenu());
}

async function renderTiers(ctx, category) {
  const s = await getSettings();
  // Tier menu uses home banner (no separate category banner; only tier banners exist)
  const label = category === 'vps' ? '🛒 *BUY VPS*' : '🖥 *BUY RDP*';
  const caption =
`${label}

_Silakan pilih tipe paket Anda:_

• *LOW* — Garansi 7 hari
• *BASIC* — Garansi 10 hari
• *MEDIUM* — Garansi 15 hari`;
  await safeEditMedia(ctx, {
    type: 'photo', media: s.homeBanner,
    caption, parse_mode: 'Markdown',
  }, tierMenu(category));
}

async function renderTierProducts(ctx, category, tier) {
  const s = await getSettings();
  const { banner: bField, caption: cField } = tierFields(category, tier);
  const banner = s[bField];
  const header = s[cField];
  const label = category === 'vps' ? 'VPS' : 'RDP';

  const caption =
`${header}

🖥 *PILIH SPESIFIKASI ${label}*

${buildSpecList(s, category)}

_Silahkan pilih nomor spesifikasi._`;

  return safeEditMedia(ctx, {
    type: 'photo', media: banner,
    caption, parse_mode: 'Markdown',
  }, slotButtons(category, tier));
}

async function renderOrders(ctx) {
  const orders = await orderService.userActiveOrders(ctx.from.id);
  const s = await getSettings();
  if (!orders.length) {
    return safeEditMedia(ctx, {
      type: 'photo', media: s.myOrdersBanner,
      caption: `${s.myOrdersCaption}\n\n_Tidak ada pesanan aktif._`,
      parse_mode: 'Markdown',
    }, backHome());
  }
  return safeEditMedia(ctx, {
    type: 'photo', media: s.myOrdersBanner,
    caption: s.myOrdersCaption,
    parse_mode: 'Markdown',
  }, ordersList(orders));
}

async function renderOrderDetail(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    await answerCb(ctx, 'Pesanan tidak ditemukan', true);
    return renderOrders(ctx);
  }
  const s = await getSettings();
  const caption =
`📦 *DETAIL PESANAN*

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}
${o.description ? `\n📝 Spesifikasi:\n${o.description}\n` : ''}
💵 Harga: *${rupiah(o.total)}*
📌 Status: *${statusLabel(o.status)}*`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s.myOrdersBanner,
    caption, parse_mode: 'Markdown',
  }, orderActions(o._id.toString()));
}

async function renderContact(ctx) {
  const s = await getSettings();
  const { Markup } = require('telegraf');
  const kb = Markup.inlineKeyboard([
    [Markup.button.url('💬 Chat Admin', `https://t.me/${config.adminUsername}`)],
    [Markup.button.callback('⬅️ Kembali', 'menu:home')],
  ]);
  return safeEditMedia(ctx, {
    type: 'photo', media: s.homeBanner,
    caption: s.contactAdminCaption,
    parse_mode: 'Markdown',
  }, kb);
}

async function renderPayment(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    await answerCb(ctx, 'Pesanan tidak ditemukan', true);
    return renderOrders(ctx);
  }
  const s = await getSettings();
  const enabled = enabledPaymentMethods(s);
  if (!enabled.length) {
    await answerCb(ctx, 'Metode pembayaran belum diaktifkan admin', true);
    return;
  }
  // If user has no method yet or chosen method is disabled, ask to pick first
  const method = paymentMethodByKey(s, o.paymentMethod);
  if (!method || !method.enabled) {
    return renderMethodSelector(ctx, orderId);
  }
  const detailLines = [
    o.region ? `🌍 Region: ${o.region}` : null,
    o.osFamily ? `💿 OS: ${o.osFamily}` : null,
    o.osVersion ? `📦 Versi: ${o.osVersion}` : null,
    o.warranty ? `🛡 Garansi: ${o.warranty}` : null,
  ].filter(Boolean).join('\n');
  const caption =
`${method.caption}

━━━━━━━━━━━━━━━━━━━━
🧾 *INVOICE #${o.invoice}*
💳 Metode: *${method.label}*

Produk:
${o.productName}

Spesifikasi:
${o.description || '-'}
${detailLines ? `\n${detailLines}\n` : ''}
Harga:
*${rupiah(o.total)}*

📌 Status: *${statusLabel(o.status)}*
━━━━━━━━━━━━━━━━━━━━`;

  return safeEditMedia(ctx, {
    type: 'photo', media: method.image,
    caption, parse_mode: 'Markdown',
  }, paymentActions(o._id.toString()));
}

async function renderMethodSelector(ctx, orderId) {
  const o = await orderService.getById(orderId);
  if (!o || String(o.userId) !== String(ctx.from.id)) {
    await answerCb(ctx, 'Pesanan tidak ditemukan', true);
    return renderOrders(ctx);
  }
  const s = await getSettings();
  const enabled = enabledPaymentMethods(s);
  if (!enabled.length) {
    await answerCb(ctx, 'Metode pembayaran belum diaktifkan admin', true);
    return;
  }
  const caption =
`💳 *PILIH METODE PEMBAYARAN*

🧾 Invoice: \`${o.invoice}\`
🛍 Produk: ${o.productName}
💰 Total: *${rupiah(o.total)}*

_Pilih metode pembayaran di bawah:_`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s.homeBanner,
    caption, parse_mode: 'Markdown',
  }, paymentMethodKeyboard(enabled, o._id.toString()));
}

async function renderJoinGate(ctx) {
  const s = await getSettings();
  const channels = Array.isArray(s.requiredChannels) ? s.requiredChannels : [];
  const caption = s.joinChannelCaption || 'Mohon join channel terlebih dahulu.';
  try {
    if (ctx.callbackQuery) {
      return safeEditMedia(ctx, {
        type: 'photo', media: s.homeBanner,
        caption, parse_mode: 'Markdown',
      }, joinGateKeyboard(channels));
    }
    return ctx.replyWithPhoto(s.homeBanner, {
      caption, parse_mode: 'Markdown', ...joinGateKeyboard(channels),
    });
  } catch (_) {
    return ctx.reply(caption, { parse_mode: 'Markdown', ...joinGateKeyboard(channels) });
  }
}

async function renderActiveOrderBlocker(ctx) {
  const s = await getSettings();
  const caption =
`⚠️ *Anda masih memiliki transaksi yang belum selesai.*

Silakan selesaikan atau batalkan pesanan terlebih dahulu melalui menu *📋 Pesanan Saya*.`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s.myOrdersBanner,
    caption, parse_mode: 'Markdown',
  }, blockerMenu());
}

// ===== NEW BUY FLOW RENDERERS =====
function numberedList(arr) {
  return arr.map((v, i) => `${i + 1}. ${v}`).join('\n');
}

async function renderRegion(ctx, sel) {
  // sel = { category, tier, slot }
  const s = await getSettings();
  const regions = regionsOf(s, sel.category);
  if (!regions.length) {
    await answerCb(ctx, 'Region belum diatur admin', true);
    return;
  }
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const label = sel.category.toUpperCase();
  const caption =
`🌍 *PILIH REGION ${label}*

${numberedList(regions)}

_Silakan pilih nomor region._`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, regionKeyboard(regions.length, `tier:${sel.category}:${sel.tier}`));
}

async function renderOsFamily(ctx, sel) {
  // VPS only
  const s = await getSettings();
  const families = vpsOsFamilies(s);
  if (!families.length) {
    await answerCb(ctx, 'OS belum diatur admin', true);
    return;
  }
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const caption =
`💿 *PILIH OS IMAGE VPS*

${numberedList(families)}

_Silakan pilih nomor OS._`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, osFamilyKeyboard(families.length, 'back:region'));
}

async function renderOsVersion(ctx, sel) {
  // VPS only
  const s = await getSettings();
  const versions = vpsOsVersionsOf(s, sel.osFamily);
  if (!versions.length) {
    await answerCb(ctx, 'Versi OS belum diatur admin', true);
    return;
  }
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const caption =
`📦 *PILIH VERSI OS VPS*

OS: *${sel.osFamily}*

${numberedList(versions)}

_Silakan pilih nomor versi._`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, osVersionKeyboard(versions.length, 'back:osf'));
}

async function renderRdpOsType(ctx, sel) {
  const s = await getSettings();
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const caption =
`💿 *PILIH JENIS OS RDP*

🖥 WINDOWS
🐧 LINUX

_Silakan pilih jenis OS._`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, rdpOsTypeKeyboard('back:region'));
}

async function renderRdpVersion(ctx, sel) {
  const s = await getSettings();
  const versions = sel.osType === 'windows' ? rdpWindowsVersions(s) : rdpLinuxVersions(s);
  if (!versions.length) {
    await answerCb(ctx, 'Versi OS belum diatur admin', true);
    return;
  }
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const title = sel.osType === 'windows' ? 'PILIH WINDOWS VERSION' : 'PILIH LINUX VERSION';
  const caption =
`💿 *${title}*

${numberedList(versions)}

_Silakan pilih nomor versi._`;
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, rdpVersionKeyboard(versions.length, 'back:rdpos'));
}

async function renderConfirmation(ctx, sel) {
  const s = await getSettings();
  const { spec, price } = specOf(s, sel.category, sel.slot);
  const lines = spec.split('\n').map(l => l.trim()).filter(Boolean);
  const ram = lines.find(l => /ram/i.test(l)) || '-';
  const cpu = lines.find(l => /cpu|core/i.test(l)) || '-';
  const ssd = lines.find(l => /ssd|disk|gb/i.test(l) && !/ram/i.test(l)) || '-';
  const bw  = lines.find(l => /bw|bandwidth|tb/i.test(l)) || '-';
  const warranty = warrantyOf(s, sel.tier) || '-';
  const replaceTxt = s.tierReplace || '-';
  const osLabel = sel.category === 'vps'
    ? sel.osFamily
    : (sel.osType === 'windows' ? 'Windows' : 'Linux');
  const { banner: bField } = tierFields(sel.category, sel.tier);
  const { rupiah } = require('../utils/format');
  const caption =
`🧾 *KONFIRMASI PESANAN*

🖥 RAM        : ${ram}
⚙️ CPU        : ${cpu}
💾 SSD        : ${ssd}
🌐 Bandwidth  : ${bw}
🌍 Region     : ${sel.region}
💿 OS         : ${osLabel}
📦 Versi OS   : ${sel.osVersion}
📛 Paket      : ${sel.category.toUpperCase()} ${sel.tier.toUpperCase()}
🛡 Garansi    : ${warranty}
🔁 Replace    : ${replaceTxt}
💵 Harga      : ${rupiah(price)}

━━━━━━━━━━━━━━━━━━━━
💰 *Total Pembayaran: ${rupiah(price)}*
━━━━━━━━━━━━━━━━━━━━

_Tekan tombol di bawah untuk melanjutkan pembayaran._`;

  const backCb = sel.category === 'vps' ? 'back:osv' : 'back:rdpv';
  return safeEditMedia(ctx, {
    type: 'photo', media: s[bField],
    caption, parse_mode: 'Markdown',
  }, confirmKeyboard(backCb));
}

module.exports = {
  renderHome, renderTiers, renderTierProducts,
  renderOrders, renderOrderDetail, renderContact, renderPayment,
  renderActiveOrderBlocker,
  renderRegion, renderOsFamily, renderOsVersion,
  renderRdpOsType, renderRdpVersion, renderConfirmation,
  renderMethodSelector, renderJoinGate,
};
