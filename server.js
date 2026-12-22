const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const types = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml' };
const handlers = {
  '/api/requests': require('./api/requests'),
  '/api/config': require('./api/config'),
  '/api/fitment': require('./api/fitment'),
  '/api/guest-session': require('./api/guest-session'),
  '/api/shortlist': require('./api/shortlist'),
  '/api/admin/login': require('./api/admin/login'),
  '/api/admin/session': require('./api/admin/session'),
  '/api/admin/requests': require('./api/admin/requests'),
  '/api/admin/yard-state': require('./api/admin/yard-state'),
  '/api/admin/attachment': require('./api/admin/attachment')
};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    let handler = handlers[url.pathname];
    const match = url.pathname.match(/^\/api\/admin\/requests\/([^/]+)$/);
    if (match) {
      handler = require('./api/admin/requests/[id]');
      req.query = { id: decodeURIComponent(match[1]) };
    }
    if (!handler) { res.writeHead(404); return res.end('Not found'); }
    try {
      if (['POST','PATCH','PUT'].includes(req.method)) {
        const chunks=[]; let size=0;
        for await (const chunk of req) { size+=chunk.length; if(size>20000) { res.writeHead(413); return res.end(JSON.stringify({error:'Request too large.'})); } chunks.push(chunk); }
        req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
      }
      req.query ||= Object.fromEntries(url.searchParams.entries());
      return await handler(req, { status(code){res.statusCode=code;return this;}, setHeader:(...args)=>res.setHeader(...args), end:(body)=>res.end(body) });
    } catch (error) { res.writeHead(400,{'Content-Type':'application/json'}); return res.end(JSON.stringify({error:'Invalid request.'})); }
  }
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(root, `.${pathname}`);
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream'});
    res.end(data);
  });
});
server.listen(Number(process.env.PORT) || 3000, '0.0.0.0');
