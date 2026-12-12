import {
  generateDesignForgeSaveUrl,
  resolvePublicOriginFromHeaders,
} from './_wallet.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).end();
    return;
  }

  try {
    const publicBaseUrl = resolvePublicOriginFromHeaders(req.headers);
    const saveUrl = await generateDesignForgeSaveUrl(publicBaseUrl);
    res.setHeader('Cache-Control', 'no-store');
    if (!saveUrl) {
      res.status(503).send('Google Wallet pass is unavailable.');
      return;
    }
    res.setHeader('Location', saveUrl);
    res.status(302).end();
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).send('Google Wallet pass is unavailable.');
  }
}
