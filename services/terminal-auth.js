const axios = require('axios');
const configStore = require('./config-store');

async function redeemTerminalProtocol(req, authService, post = axios.post) {
  if (req.url !== '/terminal') return null;
  const protocol = req.headers['sec-websocket-protocol'];
  const match = typeof protocol === 'string' && /^zerocat-terminal-v1\.(zcr_[a-f0-9]{64})$/.exec(protocol);
  if (!match) return null;

  const authSite = configStore.get('site.auth_site');
  const runnerToken = await authService.getRunnerToken();
  if (!authSite || !runnerToken) return null;

  const target = new URL(authSite);
  if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) return null;
  target.pathname = target.pathname.replace(/\/$/, '') + '/coderun/session/introspect';
  target.search = '';
  target.hash = '';
  const {data} = await post(target.href, {capability: match[1]}, {
    headers: {runner_token: runnerToken},
    timeout: 5000,
    maxRedirects: 0,
  });
  const session = data?.session;
  if (!data?.success || !data.active || session?.permission !== 'terminal:connect'
      || !Number.isSafeInteger(session.user_id) || session.user_id <= 0
      || !/^[a-f0-9]{32}$/.test(session.session_id)
      || !Number.isFinite(session.expires_at) || session.expires_at <= Date.now()) return null;
  return {userid: session.user_id, sessionId: session.session_id};
}

module.exports = {redeemTerminalProtocol};
