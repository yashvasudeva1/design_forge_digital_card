import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { DESIGN_FORGE_CARD } from './src/data/designForgeCard.ts';
import type { GoogleWalletGenericPassObject } from './src/types/card.ts';
import {
  buildDesignForgeWalletClass,
  buildDesignForgeWalletObject,
  buildInlineGoogleWalletJwtClaims,
  buildSkinnyGoogleWalletJwtClaims,
  generateVCard,
  isPrivatePreviewOrigin,
  parseWalletCredentialsFromEnv,
  resolvePublicAssetUrl,
  type ParsedWalletCredentials,
} from './src/utils/cardLogic.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signRs256Jwt(claims: Record<string, unknown>, privateKey: string): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

let cachedWalletToken: { accessToken: string; expiresAt: number; email: string } | null = null;

async function getGoogleWalletAccessToken(creds: ParsedWalletCredentials): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (
    cachedWalletToken &&
    cachedWalletToken.email === creds.serviceAccountEmail &&
    cachedWalletToken.expiresAt > now + 120
  ) {
    return cachedWalletToken.accessToken;
  }

  const assertion = signRs256Jwt(
    {
      iss: creds.serviceAccountEmail,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    },
    creds.privateKey
  );

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const data = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `OAuth failed (${response.status})`);
  }

  cachedWalletToken = {
    accessToken: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500),
    email: creds.serviceAccountEmail,
  };
  return data.access_token;
}

async function syncPassToGoogleWalletApi(
  creds: ParsedWalletCredentials,
  passObject: GoogleWalletGenericPassObject
): Promise<boolean> {
  try {
    const token = await getGoogleWalletAccessToken(creds);
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
    const baseUrl = 'https://walletobjects.googleapis.com/walletobjects/v1';

    const classPayload = buildDesignForgeWalletClass(passObject.classId);
    const classGet = await fetch(
      `${baseUrl}/genericClass/${encodeURIComponent(passObject.classId)}`,
      { method: 'GET', headers }
    );

    if (classGet.status === 404) {
      const classPost = await fetch(`${baseUrl}/genericClass`, {
        method: 'POST',
        headers,
        body: JSON.stringify(classPayload),
      });
      if (!classPost.ok && classPost.status !== 409) return false;
    } else if (classGet.ok) {
      const classPut = await fetch(
        `${baseUrl}/genericClass/${encodeURIComponent(passObject.classId)}`,
        { method: 'PUT', headers, body: JSON.stringify(classPayload) }
      );
      if (!classPut.ok) return false;
    } else {
      return false;
    }

    const objGet = await fetch(
      `${baseUrl}/genericObject/${encodeURIComponent(passObject.id)}`,
      { method: 'GET', headers }
    );

    if (objGet.status === 404) {
      const objPost = await fetch(`${baseUrl}/genericObject`, {
        method: 'POST',
        headers,
        body: JSON.stringify(passObject),
      });
      if (!objPost.ok && objPost.status !== 409) return false;
    } else if (objGet.ok) {
      const objPut = await fetch(
        `${baseUrl}/genericObject/${encodeURIComponent(passObject.id)}`,
        { method: 'PUT', headers, body: JSON.stringify(passObject) }
      );
      if (!objPut.ok) return false;
    } else {
      return false;
    }

    return true;
  } catch (err) {
    console.error('Google Wallet sync error:', err instanceof Error ? err.message : err);
    return false;
  }
}

function resolvePublicOrigin(req: express.Request): string {
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol;
  const host = req.get('host');
  const requestOrigin = host ? `${proto}://${host}`.replace(/\/+$/, '') : '';

  const envUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.trim().replace(/\/+$/, '')
      : '';

  if (requestOrigin && !isPrivatePreviewOrigin(requestOrigin)) return requestOrigin;
  if (envUrl && /^https?:\/\//i.test(envUrl) && !isPrivatePreviewOrigin(envUrl)) return envUrl;
  return '';
}

async function generateDesignForgeSaveUrl(req: express.Request): Promise<string | null> {
  const creds = parseWalletCredentialsFromEnv(process.env);
  if (!creds.configured) return null;

  const publicBaseUrl = resolvePublicOrigin(req);

  const logoUrl =
    resolvePublicAssetUrl(process.env.WALLET_LOGO_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_CARD.walletLogoAsset, publicBaseUrl);

  const heroImageUrl =
    resolvePublicAssetUrl(process.env.WALLET_HERO_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_CARD.walletHeroAsset, publicBaseUrl);

  const backCardImageUrl =
    resolvePublicAssetUrl(process.env.WALLET_BACK_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_CARD.walletBackAsset, publicBaseUrl);

  const passObject = buildDesignForgeWalletObject(DESIGN_FORGE_CARD, {
    issuerId: creds.issuerId,
    logoUrl,
    heroImageUrl,
    backCardImageUrl,
  });

  const synced = await syncPassToGoogleWalletApi(creds, passObject);
  if (synced) {
    const skinnyClaims = buildSkinnyGoogleWalletJwtClaims({
      objectId: passObject.id,
      serviceAccountEmail: creds.serviceAccountEmail,
    });
    const jwt = signRs256Jwt(skinnyClaims, creds.privateKey);
    return `https://pay.google.com/gp/v/save/${jwt}`;
  }

  const inlineClaims = buildInlineGoogleWalletJwtClaims({
    passObject,
    serviceAccountEmail: creds.serviceAccountEmail,
    origins: publicBaseUrl ? [publicBaseUrl] : [DESIGN_FORGE_CARD.website.replace(/\/+$/, '')],
  });
  const jwt = signRs256Jwt(inlineClaims, creds.privateKey);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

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
      const saveUrl = await generateDesignForgeSaveUrl(req);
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
      const saveUrl = await generateDesignForgeSaveUrl(req);
      if (saveUrl) {
        res.redirect(302, saveUrl);
        return;
      }
      res.redirect(302, '/');
    } catch {
      res.redirect(302, '/');
    }
  });

  // Direct vCard download for DESIGN FORGE
  app.get('/api/vcard', (_req, res) => {
    const vcard = generateVCard(DESIGN_FORGE_CARD);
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
