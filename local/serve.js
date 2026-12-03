// SaffronRoute local server: node serve.js  ->  http://localhost:8080
// Serves only the files in this folder. No installs needed (plain Node.js).
const http = require('http'), fs = require('fs'), path = require('path'), { exec } = require('child_process');
const ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let port = Number(process.env.PORT || process.argv[2] || 8080);
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (p === '/') p = '/index.html';
  const file = path.resolve(ROOT, '.' + p);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
});
server.on('error', e => { if (e.code === 'EADDRINUSE' && port < 8090) { port++; server.listen(port, '127.0.0.1'); } else throw e; });
server.on('listening', () => {
  const url = `http://localhost:${port}/`;
  console.log(`SaffronRoute is running at ${url}\nKeep this window open. Press Ctrl+C to stop.`);
  if (!process.env.NO_OPEN) {
    const cmd = process.platform === 'win32' ? `start "" chrome "${url}" || start "" "${url}"` : process.platform === 'darwin' ? `open -a "Google Chrome" "${url}" || open "${url}"` : `google-chrome "${url}" || xdg-open "${url}"`;
    exec(cmd, () => {});
  }
});
server.listen(port, '127.0.0.1');
