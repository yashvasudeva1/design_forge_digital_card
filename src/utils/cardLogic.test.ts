import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_FORGE_CARD } from '../data/designForgeCard.ts';
import {
  buildDesignForgeWalletClass,
  buildDesignForgeWalletObject,
  buildInlineGoogleWalletJwtClaims,
  buildSkinnyGoogleWalletJwtClaims,
  generateVCard,
  isPrivatePreviewOrigin,
  parseWalletCredentialsFromEnv,
  resolveGoogleWalletQrUrl,
  resolvePublicAssetUrl,
} from './cardLogic.ts';

test('generateVCard creates valid vCard 3.0 for Design Forge', () => {
  const vcf = generateVCard(DESIGN_FORGE_CARD);
  assert.ok(vcf.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert.ok(vcf.includes('FN:DESIGN FORGE'));
  assert.ok(vcf.includes('ORG:Design Forge Studio'));
  assert.ok(vcf.includes('TEL;TYPE=CELL,VOICE:+91-9318378900'));
  assert.ok(vcf.includes('EMAIL;TYPE=INTERNET,WORK:designforge250@gmail.com'));
  assert.ok(vcf.includes('URL:https://the-design-forge.vercel.app/'));
  assert.ok(vcf.endsWith('END:VCARD'));
});

test('buildDesignForgeWalletObject creates LinkedIn-style Wallet pass with top QR barcode and bottom visiting card graphic', () => {
  const pass = buildDesignForgeWalletObject(DESIGN_FORGE_CARD, {
    issuerId: '3388000000000000001',
    logoUrl: 'https://example.com/assets/wallet/design-forge-logo.png',
    frontCardImageUrl: 'https://example.com/assets/wallet/design-forge-front.png',
    backCardImageUrl: 'https://example.com/assets/wallet/design-forge-back.png',
    qrTargetUrl: 'https://example.com',
  });

  assert.equal(pass.id, '3388000000000000001.design-forge');
  assert.equal(pass.classId, '3388000000000000001.df_card');
  assert.equal(pass.hexBackgroundColor, '#1E1E1E');
  assert.equal(pass.cardTitle.defaultValue.value, 'Design Forge Studio');
  assert.equal(pass.header.defaultValue.value, 'DESIGN FORGE');
  assert.equal(pass.subheader?.defaultValue.value, 'Forging ideas into Reality · Digital Visiting Card');
  assert.equal(pass.barcode?.type, 'QR_CODE');
  assert.equal(pass.barcode?.value, 'https://example.com');
  assert.equal(pass.barcode?.alternateText, 'Design Forge Visiting Card');
  assert.equal(pass.logo?.sourceUri.uri, 'https://example.com/assets/wallet/design-forge-logo.png');
  assert.equal(pass.heroImage, undefined);
  assert.equal(
    pass.imageModulesData?.[0]?.mainImage.sourceUri.uri,
    'https://example.com/assets/wallet/design-forge-front.png'
  );
  assert.equal(pass.linksModuleData.uris[0]?.uri, 'https://the-design-forge.vercel.app/');
  assert.equal(pass.linksModuleData.uris[1]?.uri, 'tel:+919318378900');
  assert.equal(pass.linksModuleData.uris[2]?.uri, 'mailto:designforge250@gmail.com');

  const genericClass = buildDesignForgeWalletClass(pass.classId, {
    backCardImageUrl: 'https://example.com/assets/wallet/design-forge-back.png',
  });
  assert.equal(genericClass.id, '3388000000000000001.df_card');
  assert.equal(
    (genericClass.imageModulesData as Array<{ mainImage: { sourceUri: { uri: string } } }>)[0]
      .mainImage.sourceUri.uri,
    'https://example.com/assets/wallet/design-forge-back.png'
  );
});

test('parseWalletCredentialsFromEnv requires env-provided Issuer ID and rejects accidental client_id', () => {
  const sampleJson = JSON.stringify({
    client_email: 'wallet-issuer@example-project.iam.gserviceaccount.com',
    client_id: '111111111111111111111',
    private_key: '-----BEGIN PRIVATE KEY-----\\nTESTBODY\\n-----END PRIVATE KEY-----\\n',
  });

  const missingIssuer = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: sampleJson,
  });
  assert.equal(missingIssuer.configured, false);
  assert.equal(missingIssuer.issuerId, '');

  const mistakenClientId = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: sampleJson,
    GOOGLE_WALLET_ISSUER_ID: '111111111111111111111',
  });
  assert.equal(mistakenClientId.configured, false);
  assert.equal(mistakenClientId.issuerId, '');

  const valid = parseWalletCredentialsFromEnv({
    GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: sampleJson,
    GOOGLE_WALLET_ISSUER_ID: '3388000000000000001',
  });
  assert.equal(valid.configured, true);
  assert.equal(valid.issuerId, '3388000000000000001');
  assert.equal(valid.serviceAccountEmail, 'wallet-issuer@example-project.iam.gserviceaccount.com');
  assert.ok(valid.privateKey.includes('\nTESTBODY\n'));
});

test('resolvePublicAssetUrl blocks private dev preview URLs and resolves public HTTPS URLs', () => {
  assert.equal(isPrivatePreviewOrigin('https://ais-dev-abc.run.app'), true);
  assert.equal(isPrivatePreviewOrigin('http://localhost:3000'), true);
  assert.equal(isPrivatePreviewOrigin('https://my-card.run.app'), false);

  assert.equal(
    resolvePublicAssetUrl('/assets/wallet/design-forge-hero.png', 'https://ais-dev-abc.run.app'),
    undefined
  );
  assert.equal(
    resolvePublicAssetUrl('/assets/wallet/design-forge-hero.png', 'https://my-card.run.app/'),
    'https://my-card.run.app/assets/wallet/design-forge-hero.png'
  );
  assert.equal(
    resolvePublicAssetUrl('https://the-design-forge.vercel.app/hero.png', ''),
    'https://the-design-forge.vercel.app/hero.png'
  );
});

test('JWT claim builders produce compact skinny claims and valid inline claims', () => {
  const skinny = buildSkinnyGoogleWalletJwtClaims({
    objectId: '3388000000000000001.design-forge',
    serviceAccountEmail: 'wallet-issuer@example-project.iam.gserviceaccount.com',
  });
  assert.equal(skinny.aud, 'google');
  assert.equal(skinny.typ, 'savetowallet');
  assert.ok(JSON.stringify(skinny).length < 260);

  const passObject = buildDesignForgeWalletObject(DESIGN_FORGE_CARD, {
    issuerId: '3388000000000000001',
  });
  const inline = buildInlineGoogleWalletJwtClaims({
    passObject,
    serviceAccountEmail: 'wallet-issuer@example-project.iam.gserviceaccount.com',
    origins: ['https://my-card.run.app'],
  });
  assert.equal(inline.aud, 'google');
  assert.equal(inline.typ, 'savetowallet');
});

test('resolveGoogleWalletQrUrl prefers compact /w on public HTTPS origins and direct saveUrl locally', () => {
  // Public Vercel domain -> ultra-compact /w URL (~30 chars, never overflows QR capacity)
  assert.equal(
    resolveGoogleWalletQrUrl({
      ready: true,
      saveUrl: 'https://pay.google.com/gp/v/save/abc.def.ghi',
      currentOrigin: 'https://my-card.vercel.app',
    }),
    'https://my-card.vercel.app/w'
  );

  // Localhost / dev preview -> never uses preview origin; falls back to direct saveUrl
  assert.equal(
    resolveGoogleWalletQrUrl({
      ready: true,
      saveUrl: 'https://pay.google.com/gp/v/save/abc.def.ghi',
      currentOrigin: 'http://localhost:3000',
    }),
    'https://pay.google.com/gp/v/save/abc.def.ghi'
  );

  assert.equal(
    resolveGoogleWalletQrUrl({
      ready: false,
      saveUrl: null,
      currentOrigin: 'https://my-card.vercel.app',
    }),
    null
  );
});
