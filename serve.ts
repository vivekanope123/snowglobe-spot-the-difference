// Local preview server for SHAKE THE GLOBE: node serve.ts [--port N]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only game/ is served; the rest of the repo stays off the wire.
const gameDir = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const flagAt = process.argv.indexOf('--port');
const port = flagAt >= 0 ? Number(process.argv[flagAt + 1]) : 8080;
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

createServer(async (request, response) => {
  const wanted = normalize(decodeURIComponent((request.url || '/').split('?')[0]));
  const file = join(gameDir, wanted === '/' || wanted === '.' ? 'index.html' : wanted);
  if (!file.startsWith(gameDir)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    response.end(bytes);
  } catch {
    response.writeHead(404).end('not found');
  }
}).listen(port, '127.0.0.1', () => console.log('SHAKE THE GLOBE at http://127.0.0.1:' + port));
