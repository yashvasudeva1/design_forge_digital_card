import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import {
  DESIGN_FORGE_PROFILE,
  generateDesignForgeSaveUrl,
  generateVCard,
  resolvePublicOriginFromHeaders,
} from './api/_wallet.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Read-only health check for deployment platforms
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Read-only Google Wallet pass endpoint for DESIGN FORGE only (zero sensitive details returned)
  app.get('/api/wallet/pass', async (req, res) => {
    try {
      const publicBaseUrl = resolvePublicOriginFromHeaders(req.headers);
      const saveUrl = await generateDesignForgeSaveUrl(publicBaseUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ready: Boolean(saveUrl),
        saveUrl,
      });
    } catch {
      res.status(500).json({ ready: false, saveUrl: null });
    }
  });

  // Direct scan-to-Google-Wallet redirect endpoint
  app.get('/w', async (req, res) => {
    try {
      const publicBaseUrl = resolvePublicOriginFromHeaders(req.headers);
      const saveUrl = await generateDesignForgeSaveUrl(publicBaseUrl);
      if (saveUrl) {
        res.redirect(302, saveUrl);
        return;
      }
      res.status(503).send('Google Wallet pass is unavailable.');
    } catch {
      res.status(503).send('Google Wallet pass is unavailable.');
    }
  });

  // Direct vCard download for DESIGN FORGE
  app.get('/api/vcard', (_req, res) => {
    const vcard = generateVCard(DESIGN_FORGE_PROFILE);
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="design-forge.vcf"');
    res.send(vcard);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets/wallet',
      express.static(path.join(distDir, 'assets', 'wallet'), {
        maxAge: '7d',
        immutable: false,
      })
    );
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Design Forge card server listening on http://localhost:${PORT}`);
  });
}

startServer();
