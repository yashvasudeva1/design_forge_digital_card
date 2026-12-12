import {
  generateDesignForgeSaveUrl,
  resolvePublicOriginFromHeaders,
} from '../_wallet.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({ ready: false, saveUrl: null });
    return;
  }

  try {
    const publicBaseUrl = resolvePublicOriginFromHeaders(req.headers);
    const saveUrl = await generateDesignForgeSaveUrl(publicBaseUrl);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ready: Boolean(saveUrl),
      saveUrl,
    });
  } catch (err) {
    console.error('Wallet pass handler error:', err instanceof Error ? err.message : err);
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).json({ ready: false, saveUrl: null });
  }
}
