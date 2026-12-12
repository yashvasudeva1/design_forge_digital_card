import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  DESIGN_FORGE_PROFILE,
  buildDesignForgeWalletClass,
  buildDesignForgeWalletObject,
  parseWalletCredentialsFromEnv,
  resolvePublicOriginFromHeaders,
} from '../../api/_wallet.js';
import healthHandler from '../../api/health.js';
import vcardHandler from '../../api/vcard.js';
import walletPassHandler from '../../api/wallet/pass.js';
import walletRedirectHandler from '../../api/w.js';

test('parseWalletCredentialsFromEnv handles raw JSON, quoted JSON, multi-line JSON, and base64 JSON', () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  const serviceJsonObj = {
    client_email: 'wallet-bot@example-project.iam.gserviceaccount.com',
    client_id: '109999999999999999999',
    private_key: privateKey,
  };
  const validJson = JSON.stringify(serviceJsonObj);

  // 1. Standard JSON + quoted issuer ID
  const standard = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_ISSUER_ID: ' "3388000000012345678" ',
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: validJson,
  });
  assert.equal(standard.configured, true);
  assert.equal(standard.issuerId, '3388000000012345678');
  assert.equal(standard.serviceAccountEmail, serviceJsonObj.client_email);

  // 2. Base64-encoded JSON (common in Vercel env vars)
  const base64Json = Buffer.from(validJson, 'utf8').toString('base64');
  const fromBase64 = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_ISSUER_ID: '3388000000012345678',
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: base64Json,
  });
  assert.equal(fromBase64.configured, true);
  assert.equal(fromBase64.serviceAccountEmail, serviceJsonObj.client_email);

  // 3. Multi-line JSON with unescaped literal newlines inside private_key
  const multilineRaw = `{
  "client_email": "${serviceJsonObj.client_email}",
  "client_id": "${serviceJsonObj.client_id}",
  "private_key": "${privateKey}"
}`;
  const fromMultiline = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_ISSUER_ID: '3388000000012345678',
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: multilineRaw,
  });
  assert.equal(fromMultiline.configured, true);
  assert.equal(fromMultiline.serviceAccountEmail, serviceJsonObj.client_email);

  // 4. Rejects accidental GCP client_id pasted as Issuer ID
  const badIssuer = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_ISSUER_ID: serviceJsonObj.client_id,
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: validJson,
  });
  assert.equal(badIssuer.configured, false);
});

test('resolvePublicOriginFromHeaders handles Vercel headers and rejects private/spoofed hosts', () => {
  assert.equal(
    resolvePublicOriginFromHeaders(
      { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'design-forge-card.vercel.app' },
      {}
    ),
    'https://design-forge-card.vercel.app'
  );

  assert.equal(
    resolvePublicOriginFromHeaders(
      { host: 'localhost:3000' },
      { VERCEL_PROJECT_PRODUCTION_URL: 'design-forge-card.vercel.app' }
    ),
    'https://design-forge-card.vercel.app'
  );

  assert.equal(
    resolvePublicOriginFromHeaders(
      { 'x-forwarded-proto': 'javascript', host: 'evil.example/inject' },
      { APP_URL: 'https://card.designforge.in/' }
    ),
    'https://card.designforge.in'
  );
});

test('Vercel pure-ESM API handlers enforce GET/HEAD and return valid responses', async () => {
  const createMockRes = () => {
    const state = { statusCode: 0, body: null as unknown, headers: {} as Record<string, string> };
    const res = {
      setHeader(name: string, value: string) {
        state.headers[name.toLowerCase()] = value;
      },
      status(code: number) {
        state.statusCode = code;
        return res;
      },
      json(payload: unknown) {
        state.body = payload;
      },
      send(payload: string) {
        state.body = payload;
      },
      end() {},
    };
    return { res, state };
  };

  const health = createMockRes();
  healthHandler({ method: 'GET' }, health.res);
  assert.equal(health.state.statusCode, 200);
  assert.deepEqual(health.state.body, { ok: true });

  const healthPost = createMockRes();
  healthHandler({ method: 'POST' }, healthPost.res);
  assert.equal(healthPost.state.statusCode, 405);

  const vcard = createMockRes();
  vcardHandler({ method: 'GET' }, vcard.res);
  assert.equal(vcard.state.statusCode, 200);
  assert.match(String(vcard.state.body), /FN:DESIGN FORGE/);
  assert.equal(vcard.state.headers['content-type'], 'text/vcard; charset=utf-8');

  const passPost = createMockRes();
  await walletPassHandler({ method: 'POST', headers: {} }, passPost.res);
  assert.equal(passPost.state.statusCode, 405);

  const redirectPost = createMockRes();
  await walletRedirectHandler({ method: 'POST', headers: {} }, redirectPost.res);
  assert.equal(redirectPost.state.statusCode, 405);
});

test('api/_wallet.js builds LinkedIn-style Wallet pass with top QR barcode and bottom visiting card images', () => {
  const obj = buildDesignForgeWalletObject(DESIGN_FORGE_PROFILE, {
    issuerId: '3388000000012345678',
    logoUrl: 'https://design-forge.vercel.app/assets/wallet/design-forge-logo.png',
    frontCardImageUrl: 'https://design-forge.vercel.app/assets/wallet/design-forge-front.png',
    backCardImageUrl: 'https://design-forge.vercel.app/assets/wallet/design-forge-back.png',
    qrTargetUrl: 'https://design-forge.vercel.app',
  }) as Record<string, any>;
  const cls = buildDesignForgeWalletClass(obj.classId, {
    backCardImageUrl: 'https://design-forge.vercel.app/assets/wallet/design-forge-back.png',
  }) as Record<string, any>;

  assert.equal(obj.cardTitle.defaultValue.value, 'Design Forge Studio');
  assert.equal(obj.header.defaultValue.value, 'DESIGN FORGE');
  assert.equal(obj.barcode.type, 'QR_CODE');
  assert.equal(obj.barcode.value, 'https://design-forge.vercel.app');
  assert.equal(obj.barcode.alternateText, 'Design Forge Visiting Card');
  assert.equal(obj.heroImage, undefined);
  assert.equal(
    obj.imageModulesData[0].mainImage.sourceUri.uri,
    'https://design-forge.vercel.app/assets/wallet/design-forge-front.png'
  );
  assert.equal(
    cls.imageModulesData[0].mainImage.sourceUri.uri,
    'https://design-forge.vercel.app/assets/wallet/design-forge-back.png'
  );
});
