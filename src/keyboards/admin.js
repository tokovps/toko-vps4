const { Markup } = require('telegraf');

const adminMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('📊 Dashboard', 'a:dashboard')],
  [Markup.button.callback('🖼 Ubah Banner', 'a:banner:menu'), Markup.button.callback('📝 Ubah Caption', 'a:caption:menu')],
  [Markup.button.callback('💰 Ubah Harga & Spesifikasi', 'a:price:menu')],
  [Markup.button.callback('🌍 Region / OS / Versi', 'a:list:menu')],
  [Markup.button.callback('⚙ Pengaturan Lanjutan', 'a:adv:menu')],
  [Markup.button.callback('📢 Broadcast', 'a:broadcast'), Markup.button.callback('💳 Pembayaran', 'a:pm:menu')],
  [Markup.button.callback('❌ Tutup', 'a:close')],
]);

const adminBack = () => Markup.inlineKeyboard([
  [Markup.button.callback('⬅️ Kembali', 'a:home'), Markup.button.callback('❌ Batalkan', 'a:close')],
]);

const bannerMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('🖼 Banner Beranda', 'a:banner:home')],
  [Markup.button.callback('🖼 VPS LOW', 'a:banner:vpsLow'), Markup.button.callback('🖼 VPS BASIC', 'a:banner:vpsBasic'), Markup.button.callback('🖼 VPS MEDIUM', 'a:banner:vpsMedium')],
  [Markup.button.callback('🖼 RDP LOW', 'a:banner:rdpLow'), Markup.button.callback('🖼 RDP BASIC', 'a:banner:rdpBasic'), Markup.button.callback('🖼 RDP MEDIUM', 'a:banner:rdpMedium')],
  [Markup.button.callback('🖼 Banner Pembayaran', 'a:banner:payment'), Markup.button.callback('🖼 Banner Pesanan', 'a:banner:orders')],
  [Markup.button.callback('⬅️ Kembali', 'a:home')],
]);

const captionMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('📝 Caption Beranda', 'a:caption:home')],
  [Markup.button.callback('📝 VPS LOW', 'a:caption:vpsLow'), Markup.button.callback('📝 VPS BASIC', 'a:caption:vpsBasic'), Markup.button.callback('📝 VPS MED', 'a:caption:vpsMedium')],
  [Markup.button.callback('📝 RDP LOW', 'a:caption:rdpLow'), Markup.button.callback('📝 RDP BASIC', 'a:caption:rdpBasic'), Markup.button.callback('📝 RDP MED', 'a:caption:rdpMedium')],
  [Markup.button.callback('📝 Caption Pembayaran', 'a:caption:payment')],
  [Markup.button.callback('📝 Caption Pesanan Saya', 'a:caption:orders')],
  [Markup.button.callback('📝 Caption CS Admin', 'a:caption:contactAdmin')],
  [Markup.button.callback('📝 Caption Join Channel', 'a:caption:joinChannel')],
  [Markup.button.callback('📝 Sukses Pembayaran', 'a:caption:successPayment')],
  [Markup.button.callback('📝 Reject Pembayaran', 'a:caption:rejectPayment')],
  [Markup.button.callback('📝 Processing Order', 'a:caption:processingOrder')],
  [Markup.button.callback('⬅️ Kembali', 'a:home')],
]);

const priceMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('💰 VPS Spec 1', 'a:price:vps:1'), Markup.button.callback('💰 VPS Spec 2', 'a:price:vps:2'), Markup.button.callback('💰 VPS Spec 3', 'a:price:vps:3')],
  [Markup.button.callback('💰 RDP Spec 1', 'a:price:rdp:1'), Markup.button.callback('💰 RDP Spec 2', 'a:price:rdp:2'), Markup.button.callback('💰 RDP Spec 3', 'a:price:rdp:3')],
  [Markup.button.callback('⬅️ Kembali', 'a:home')],
]);

const slotEditMenu = (category, slot) => Markup.inlineKeyboard([
  [Markup.button.callback('💰 Ubah Harga', `a:edit:${category}:${slot}:price`)],
  [Markup.button.callback('📝 Ubah Spesifikasi', `a:edit:${category}:${slot}:spec`)],
  [Markup.button.callback('⬅️ Kembali', 'a:price:menu')],
]);

const listMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('🌍 Region VPS', 'a:list:vpsRegions'), Markup.button.callback('🌍 Region RDP', 'a:list:rdpRegions')],
  [Markup.button.callback('💿 OS VPS (Family)', 'a:list:vpsOsFamilies')],
  [Markup.button.callback('📦 Versi OS VPS', 'a:osv:menu')],
  [Markup.button.callback('🪟 Versi Windows RDP', 'a:list:rdpWindowsVersions')],
  [Markup.button.callback('🐧 Versi Linux RDP', 'a:list:rdpLinuxVersions')],
  [Markup.button.callback('🛡 Garansi LOW', 'a:txt:tierWarrantyLow'), Markup.button.callback('🛡 BASIC', 'a:txt:tierWarrantyBasic'), Markup.button.callback('🛡 MEDIUM', 'a:txt:tierWarrantyMedium')],
  [Markup.button.callback('🔁 Replace Text', 'a:txt:tierReplace')],
  [Markup.button.callback('⬅️ Kembali', 'a:home')],
]);

const osvFamilyMenu = (families) => {
  const rows = families.map((f, i) => [Markup.button.callback(`📦 ${f}`, `a:osv:fam:${i}`)]);
  rows.push([Markup.button.callback('⬅️ Kembali', 'a:list:menu')]);
  return Markup.inlineKeyboard(rows);
};

const orderReview = (orderId) => Markup.inlineKeyboard([
  [Markup.button.callback('✅ APPROVE', `a:approve:${orderId}`), Markup.button.callback('❌ REJECT', `a:reject:${orderId}`)],
]);

const adminApproved = (orderId) => Markup.inlineKeyboard([
  [Markup.button.callback('📝 Kirim Kredensial', `a:cred:${orderId}`)],
  [Markup.button.callback('✅ Tandai Success', `a:success:${orderId}`)],
]);

const advancedMenu = () => Markup.inlineKeyboard([
  [Markup.button.callback('💳 Multi-Pembayaran', 'a:pm:menu')],
  [Markup.button.callback('📢 Channel Wajib Join', 'a:gate:menu')],
  [Markup.button.callback('🧾 Channel Resi', 'a:receipt')],
  [Markup.button.callback('⏰ Auto-Cancel Order', 'a:autocancel')],
  [Markup.button.callback('⬅️ Kembali', 'a:home')],
]);

const paymentMethodsMenu = (methods) => {
  const rows = methods.map(m => [
    Markup.button.callback(`${m.enabled ? '✅' : '❌'} ${m.label}`, `a:pm:${m.key}`),
  ]);
  rows.push([Markup.button.callback('⬅️ Kembali', 'a:adv:menu')]);
  return Markup.inlineKeyboard(rows);
};

const paymentMethodEdit = (m) => Markup.inlineKeyboard([
  [Markup.button.callback(m.enabled ? '🔴 Nonaktifkan' : '🟢 Aktifkan', `a:pm:${m.key}:tog`)],
  [Markup.button.callback('🖼 Edit Gambar', `a:pm:${m.key}:img`)],
  [Markup.button.callback('📝 Edit Caption', `a:pm:${m.key}:cap`)],
  [Markup.button.callback('⬅️ Kembali', 'a:pm:menu')],
]);

const gateMenu = (enabled) => Markup.inlineKeyboard([
  [Markup.button.callback(enabled ? '🔴 Nonaktifkan Gate' : '🟢 Aktifkan Gate', 'a:gate:tog')],
  [Markup.button.callback('📋 Edit Daftar Channel', 'a:gate:list')],
  [Markup.button.callback('⬅️ Kembali', 'a:adv:menu')],
]);

module.exports = { adminMenu, adminBack, bannerMenu, captionMenu, priceMenu, slotEditMenu, orderReview, listMenu, osvFamilyMenu, adminApproved, advancedMenu, paymentMethodsMenu, paymentMethodEdit, gateMenu };
