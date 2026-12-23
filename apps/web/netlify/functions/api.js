const serverless = require('serverless-http');
const { getExpressApp } = require('../../../api/dist/vercel');

let cachedHandler = null;

function normalizeJsonBody(req) {
  const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) return;

  if (Buffer.isBuffer(req.body)) {
    const raw = req.body.toString('utf8').trim();
    req.body = raw ? JSON.parse(raw) : {};
  } else if (typeof req.body === 'string') {
    const raw = req.body.trim();
    req.body = raw ? JSON.parse(raw) : {};
  }
}

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  if (!cachedHandler) {
    const expressApp = await getExpressApp();
    cachedHandler = serverless(expressApp, {
      request(req) {
        try {
          normalizeJsonBody(req);
        } catch {
          // Leave malformed JSON for NestJS exception handling
        }
      },
    });
  }
  return cachedHandler(event, context);
};
