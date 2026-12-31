const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./src/store');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    const ext = path.extname(resolved);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

function createServer(dataFile = store.DEFAULT_DATA_FILE) {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, service: 'shelterlog' });
      }

      if (pathname === '/api/dashboard' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile));
      }

      if (pathname === '/api/shelters' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).shelters);
      }

      if (pathname === '/api/shelters' && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, 201, store.createShelter(body, dataFile));
      }

      const shelterMatch = pathname.match(/^\/api\/shelters\/([^/]+)$/);
      if (shelterMatch && req.method === 'PATCH') {
        const body = await readBody(req);
        return sendJson(res, 200, store.updateShelter(shelterMatch[1], body, dataFile));
      }

      if (pathname === '/api/residents' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).residents);
      }

      if (pathname === '/api/residents' && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, 201, store.checkInResident(body, dataFile));
      }

      const checkoutMatch = pathname.match(/^\/api\/residents\/([^/]+)\/checkout$/);
      if (checkoutMatch && req.method === 'POST') {
        return sendJson(res, 200, store.checkOutResident(checkoutMatch[1], dataFile));
      }

      if (pathname === '/api/supplies' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).supplies);
      }

      if (pathname === '/api/supplies' && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, 201, store.upsertSupply(body, dataFile));
      }

      if (pathname === '/api/incidents' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).incidents);
      }

      if (pathname === '/api/incidents' && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, 201, store.logIncident(body, dataFile));
      }

      const resolveMatch = pathname.match(/^\/api\/incidents\/([^/]+)\/resolve$/);
      if (resolveMatch && req.method === 'POST') {
        return sendJson(res, 200, store.resolveIncident(resolveMatch[1], dataFile));
      }

      if (pathname === '/api/export/csv' && req.method === 'GET') {
        const csv = store.exportResidentsCsv(dataFile);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="shelterlog-residents.csv"'
        });
        return res.end(csv);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API endpoint not found' });
      }

      serveStatic(pathname, res);
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3080;
  const server = createServer();
  server.listen(port, () => {
    console.log(`ShelterLog server running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
