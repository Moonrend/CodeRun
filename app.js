const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const WebSocket = require('ws');
const http = require('http');

const indexRouter = require('./routes/index');
const authService = require('./services/auth');
const { terminalService } = require('./services/terminal');

const app = express();

// 视图引擎设置
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// 中间件
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// 认证中间件
app.use(authService.validateToken.bind(authService));

// 路由
app.use('/', indexRouter);

// 错误处理
app.use(function(err, req, res, next) {
  console.error(err.stack);
  res.status(err.status || 500);
  res.render('error', {
    message: err.message,
    error: req.app.get('env') === 'development' ? err : {}
  });
});

// WebSocket服务器设置
const server = http.createServer(app);
const wss = new WebSocket.Server({ noServer: true });
const { redeemTerminalProtocol } = require('./services/terminal-auth');

server.on('upgrade', async (req, socket, head) => {
  let user;
  try {
    user = await redeemTerminalProtocol(req, authService);
  } catch {
    // Avoid logging the WebSocket subprotocol or runner credential.
  }
  if (!user || socket.destroyed) {
    if (!socket.destroyed) socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    return;
  }
  req.user = user;
  wss.handleUpgrade(req, socket, head, ws => terminalService.handleConnection(ws, req));
});

module.exports = { app, server };
