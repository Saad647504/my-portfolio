// A tiny web server for working on the site. No packages to install.
// npm run dev        opens on http://localhost:5173
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('../docs/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const PORT = process.env.PORT || 5173;
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

createServer((req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/') || path === '\\') path += 'index.html';
  const file = join(decodeURIComponent(ROOT), path);
  let size;
  try {
    size = statSync(file).size;
  } catch {
    res.writeHead(404).end('Not found');
    return;
  }
  // no-store: a refresh always shows your latest change
  const head = { 'Content-Type': TYPE[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  const r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (r) {
    const from = r[1] ? +r[1] : size - +r[2],
      to = r[1] && r[2] ? +r[2] : size - 1;
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': to - from + 1 });
    createReadStream(file, { start: from, end: to }).pipe(res);
  } else {
    res.writeHead(200, { ...head, 'Content-Length': size });
    createReadStream(file).pipe(res);
  }
}).listen(PORT, () => console.log(`\n  Your site: http://localhost:${PORT}\n  Stop with Ctrl C\n`));
