import { DESIGN_FORGE_PROFILE, generateVCard } from './_wallet.js';

export default function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).end();
    return;
  }

  const vcard = generateVCard(DESIGN_FORGE_PROFILE);
  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="design-forge.vcf"');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.status(200).send(vcard);
}
