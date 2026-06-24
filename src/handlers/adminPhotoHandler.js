// Handle admin photo uploads → banner per scope, or QRIS image.
// Edits the tracked admin panel message (no new chats).
const { getSession, clearSession } = require('./sessionStore');
const { getPanel } = require('./adminPanelStore');
const { updateSetting } = require('../services/settingService');
const { adminMenu } = require('../keyboards/admin');

function extractFileId(ctx) {
  const photos = ctx.message.photo;
  if (!photos || !photos.length) return null;
  return photos[photos.length - 1].file_id;
}

async function editPanel(ctx, text) {
  const panel = getPanel(ctx.from.id);
  if (ctx.message) { try { await ctx.deleteMessage(ctx.message.message_id); } catch (_) {} }
  if (panel) {
    try {
      await ctx.telegram.editMessageText(panel.chatId, panel.messageId, undefined, text, {
        parse_mode: 'Markdown', ...adminMenu(),
      });
      return;
    } catch (_) { /* fallthrough */ }
  }
  await ctx.reply(text, { parse_mode: 'Markdown', ...adminMenu() });
}

async function handleAdminPhoto(ctx) {
  const s = getSession(ctx.from.id);
  if (!s) return false;

  if (s.action === 'admin_edit_banner') {
    const fid = extractFileId(ctx);
    if (!fid) return false;
    await updateSetting({ [s.field]: fid });
    clearSession(ctx.from.id);
    await editPanel(ctx, `✅ Banner *${s.label}* berhasil diubah.\n\nPilih menu berikutnya:`);
    return true;
  }

  if (s.action === 'admin_qris') {
    const fid = extractFileId(ctx);
    if (!fid) return false;
    await updateSetting({ qrisImage: fid });
    clearSession(ctx.from.id);
    await editPanel(ctx, '✅ QRIS berhasil diubah.\n\nPilih menu berikutnya:');
    return true;
  }

  return false;
}

module.exports = { handleAdminPhoto };
