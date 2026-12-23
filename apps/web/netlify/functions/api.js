const serverless = require('serverless-http');
const { getExpressApp } = require('../../../api/dist/vercel');

let cachedHandler = null;

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  if (!cachedHandler) {
    const expressApp = await getExpressApp();
    cachedHandler = serverless(expressApp);
  }
  return cachedHandler(event, context);
};
