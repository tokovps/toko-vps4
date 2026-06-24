// Simple in-memory session per user. Cleared on cancel/back.
const sessions = new Map();

function getSession(userId) { return sessions.get(String(userId)) || null; }
function setSession(userId, data) { sessions.set(String(userId), data); }
function clearSession(userId) { sessions.delete(String(userId)); }

module.exports = { getSession, setSession, clearSession };
