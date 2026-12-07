// Local dev server: serves the static front end and runs api/*.js the way
// Vercel does (req, res with res.status().json()).
//   node dev.js        -> http://localhost:3000

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT) || 3000;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const PUBLIC = new Set(['/index.html', '/app.js', '/styles.css', '/favicon.svg']);

function addHelpers(res) {
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
    return res;
  };
  return res;
}

http
  .createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    try {
      if (pathname.startsWith('/api/')) {
        const name = pathname.slice(5).replace(/[^a-z0-9-]/gi, '');
        const mod = await import(pathToFileURL(join(root, 'api', `${name}.js`)).href);
        return await mod.default(req, addHelpers(res));
      }
      const path = pathname === '/' ? '/index.html' : normalize(pathname).replace(/\\/g, '/');
      if (!PUBLIC.has(path)) {
        res.statusCode = 404;
        return res.end('Not found');
      }
      const body = await readFile(join(root, path));
      res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
      res.end(body);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.statusCode = err.code === 'ERR_MODULE_NOT_FOUND' ? 404 : 500;
      res.end(res.statusCode === 404 ? 'Not found' : 'Server error');
    }
  })
  .listen(port, () => console.log(`Open Tee running at http://localhost:${port}`));
