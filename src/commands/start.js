const { mainMenu } = require('../keyboards/user');
const { adminMenu } = require('../keyboards/admin');
const { getSettings } = require('../services/settingService');
const orderService = require('../services/orderService');
const userService = require('../services/userService');
const { isAdmin } = require('../middlewares/auth');
const { setPanel } = require('../handlers/adminPanelStore');

async function startCommand(ctx) {
  // Admin → langsung buka Admin Panel (sama seperti /admin)
  if (await isAdmin(ctx.from.id)) {
    const msg = await ctx.reply(
`👑 *ADMIN PANEL*

Selamat datang, Admin.
Pilih menu di bawah untuk mengelola toko.`,
      { parse_mode: 'Markdown', ...adminMenu() });
    setPanel(ctx.from.id, msg.chat.id, msg.message_id);
    return;
  }

  // User biasa → menu utama user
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
  return ctx.replyWithPhoto(s.homeBanner, {
    caption, parse_mode: 'Markdown', ...mainMenu(),
  });
}

module.exports = { startCommand };
