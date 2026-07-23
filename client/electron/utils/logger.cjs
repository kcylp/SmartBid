function logInfo(...args) {
  console.log('[citichic-client]', ...args);
}

function logError(...args) {
  console.error('[citichic-client]', ...args);
}

module.exports = {
  logError,
  logInfo,
};
