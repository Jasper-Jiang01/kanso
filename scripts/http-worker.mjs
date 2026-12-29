import { createServer } from 'node:http';
import { parentPort, workerData } from 'node:worker_threads';
import { buildViews, moduleURL } from './build-views.mjs';

// Keep Vite and SSR off the HTTP client's event loop.
const { code, metrics } = await buildViews(workerData.root, 'server');
const { render, counters } = await import(moduleURL(code));
const server = createServer(async (req, res) => {
  const route = /^\/(async|sync)\/(\d+)$/.exec(req.url);
  if (!route) return res.writeHead(404).end();
  try {
    const start = performance.now();
    const result = render(route[2], route[1] === 'async' ? 2 : 0);
    const { html, css, stateScript } = route[1] === 'async' ? await result : result;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Render-Ms': (performance.now() - start).toFixed(4),
    });
    res.end(`<style>${css}</style>${html}${stateScript}`);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end();
  }
});
server.listen(0, '127.0.0.1', () => {
  parentPort.on('message', () => parentPort.postMessage(counters()));
  parentPort.postMessage({ port: server.address().port, metrics });
});
