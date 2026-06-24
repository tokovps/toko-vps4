// Safe edit helpers — always edit message instead of sending new one.
// Falls back to reply if editing fails (e.g., message too old / type mismatch).

async function safeEditText(ctx, text, extra = {}) {
  try {
    if (ctx.callbackQuery && ctx.callbackQuery.message) {
      const msg = ctx.callbackQuery.message;
      if (msg.photo || msg.video || msg.document) {
        // Can't edit text on media — edit caption instead
        return await ctx.editMessageCaption(text, extra);
      }
      return await ctx.editMessageText(text, extra);
    }
    return await ctx.reply(text, extra);
  } catch (err) {
    if (err && err.description && err.description.includes('message is not modified')) return;
    try {
      return await ctx.reply(text, extra);
    } catch (_) { /* ignore */ }
  }
}

async function safeEditMedia(ctx, media, extra = {}) {
  try {
    if (ctx.callbackQuery && ctx.callbackQuery.message) {
      const msg = ctx.callbackQuery.message;
      if (msg.photo || msg.video || msg.document) {
        return await ctx.editMessageMedia(media, extra);
      }
      // Previous message is text — delete & send photo
      try { await ctx.deleteMessage(); } catch (_) {}
      return await ctx.replyWithPhoto(media.media, { caption: media.caption, parse_mode: media.parse_mode, ...extra });
    }
    return await ctx.replyWithPhoto(media.media, { caption: media.caption, parse_mode: media.parse_mode, ...extra });
  } catch (err) {
    if (err && err.description && err.description.includes('message is not modified')) return;
    try { await ctx.deleteMessage(); } catch (_) {}
    try {
      return await ctx.replyWithPhoto(media.media, { caption: media.caption, parse_mode: media.parse_mode, ...extra });
    } catch (_) { /* ignore */ }
  }
}

async function answerCb(ctx, text = '', alert = false) {
  try { await ctx.answerCbQuery(text, { show_alert: alert }); } catch (_) {}
}

module.exports = { safeEditText, safeEditMedia, answerCb };
