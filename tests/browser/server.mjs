import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export async function serve(port = 0) {
  const map = new Map([
    ['/', ['text/html', 'fixtures/index.html']],
    ['/lab.css', ['text/css', 'fixtures/lab.css']],
    ['/lab.js', ['application/javascript', 'fixtures/lab.js']],
    ['/mark.png', ['image/png', 'public/icons/64.png']],
  ]);
  const requests = [];
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    requests.push(path);
    // A destination that keeps its visitors on the old page for a while.
    if (path === '/slow') await delay(900);
    const file = map.get(path === '/slow' ? '/' : path);
    if (!file) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': file[0] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(req.url === '/?strict'
        ? {
            'Content-Security-Policy':
              "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
          }
        : {}),
    });
    res.end(readFileSync(file[1]));
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  return { url, requests, close: () => server.close() };
}
if (import.meta.main) console.log((await serve(4173)).url);
