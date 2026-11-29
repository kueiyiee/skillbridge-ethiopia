import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import test from 'node:test';

const execFileAsync = promisify(execFile);
const distDirectory = path.resolve(process.cwd(), 'dist');
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function startPreviewServer(): Promise<{ server: ReturnType<typeof createServer>; url: string }> {
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    if (pathname === '/api/auth/me') {
      response.writeHead(401, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ success: false, error: 'Unauthenticated test session' }));
      return;
    }
    if (pathname === '/api/jobs' || pathname === '/api/jobs/') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ success: true, data: [] }));
      return;
    }

    const requestedPath = path.resolve(distDirectory, '.' + pathname);
    const safePath = requestedPath.startsWith(distDirectory + path.sep) || requestedPath === path.join(distDirectory, 'index.html');
    if (!safePath) {
      response.writeHead(404).end();
      return;
    }

    try {
      const filePath = pathname === '/' ? path.join(distDirectory, 'index.html') : requestedPath;
      const content = await readFile(filePath);
      response.writeHead(200, {
        'Content-Type': contentTypes[path.extname(filePath)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(content);
    } catch {
      try {
        const index = await readFile(path.join(distDirectory, 'index.html'));
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(index);
      } catch {
        response.writeHead(500).end('The production build is missing. Run npm run build first.');
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return { server, url: 'http://127.0.0.1:' + address.port };
}

async function renderWithChrome(url: string): Promise<string> {
  const executable = process.env.CHROME_PATH || 'google-chrome';
  const { stdout } = await execFileAsync(executable, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--virtual-time-budget=5000',
    '--dump-dom',
    url,
  ], { timeout: 25000, maxBuffer: 5 * 1024 * 1024 });
  return stdout;
}

test('production browser smoke: direct role-dashboard URLs enforce authentication', async () => {
  const { server, url } = await startPreviewServer();
  try {
    for (const route of ['/dashboard/seeker', '/dashboard/employer', '/admin']) {
      const dom = await renderWithChrome(url + route);
      assert.match(dom, /Welcome back/, route + ' should redirect an unauthenticated visitor to sign-in');
      assert.match(dom, /Email or username/, route + ' should render the real sign-in form');
      assert.match(dom, /Password/, route + ' should render the password field');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
