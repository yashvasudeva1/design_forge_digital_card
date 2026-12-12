import type { BusinessCardProfile, GoogleWalletGenericPassObject } from '../types/card.ts';

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return '';
  return `https://${trimmed}`;
}

export function isPrivatePreviewOrigin(originOrUrl: string): boolean {
  try {
    const parsed = new URL(originOrUrl);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
  } catch {
    return false;
  }
}

export function resolvePublicAssetUrl(
  assetPathOrUrl: string | undefined,
  publicBaseUrl: string
): string | undefined {
  if (!assetPathOrUrl) return undefined;
  const trimmed = assetPathOrUrl.trim();
  if (!trimmed) return undefined;

  if (/^https?:\/\//i.test(trimmed)) {
    return isPrivatePreviewOrigin(trimmed) ? undefined : trimmed;
  }

  if (trimmed.startsWith('/') && publicBaseUrl && !isPrivatePreviewOrigin(publicBaseUrl)) {
    return `${publicBaseUrl.replace(/\/+$/, '')}${trimmed}`;
  }

  return undefined;
}

function escapeVCardText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function generateVCard(profile: BusinessCardProfile): string {
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${escapeVCardText(profile.brandName)};;;`,
    `FN:${escapeVCardText(profile.brandName)}`,
    `ORG:${escapeVCardText(profile.studioName)}`,
    `TITLE:${escapeVCardText(profile.tagline)}`,
  ];

  if (profile.phone.trim()) {
    lines.push(`TEL;TYPE=CELL,VOICE:${profile.phone.trim()}`);
  }
  if (profile.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${profile.email.trim()}`);
  }

  const website = normalizeUrl(profile.website);
  if (website) {
    lines.push(`URL:${website}`);
  }

  if (profile.tagline.trim()) {
    lines.push(`NOTE:${escapeVCardText(profile.tagline.trim())}`);
  }

  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function buildDesignForgeWalletClass(
  classId: string,
  options?: { backCardImageUrl?: string }
): Record<string, unknown> {
  const genericClass: Record<string, unknown> = {
    id: classId,
    multipleDevicesAndHoldersAllowedStatus: 'MULTIPLE_HOLDERS',
    viewUnlockRequirement: 'UNLOCK_NOT_REQUIRED',
  };

  if (options?.backCardImageUrl && /^https?:\/\//i.test(options.backCardImageUrl)) {
    genericClass.imageModulesData = [
      {
        id: 'visiting_card_back',
        mainImage: {
          sourceUri: { uri: options.backCardImageUrl },
          contentDescription: {
            defaultValue: {
              language: 'en-US',
              value: 'DESIGN FORGE visiting card back',
            },
          },
        },
      },
    ];
  }

  return genericClass;
}

export function buildDesignForgeWalletObject(
  profile: BusinessCardProfile,
  options: {
    issuerId: string;
    logoUrl?: string;
    frontCardImageUrl?: string;
    backCardImageUrl?: string;
    qrTargetUrl?: string;
    classSuffix?: string;
  }
): GoogleWalletGenericPassObject {
  const issuer = options.issuerId.trim();
  const classSuffix = options.classSuffix?.trim() || 'df_card';
  const website = normalizeUrl(profile.website);
  const sanitizedTel = profile.phone.replace(/[^+\d]/g, '');

  const links: Array<{ id: string; uri: string; description: string }> = [];
  if (website) {
    links.push({
      id: 'portfolio_website',
      uri: website,
      description: 'Visit Portfolio',
    });
  }
  if (sanitizedTel) {
    links.push({
      id: 'call_phone',
      uri: `tel:${sanitizedTel}`,
      description: `Call ${profile.phone.trim()}`,
    });
  }
  if (profile.email.trim()) {
    links.push({
      id: 'send_email',
      uri: `mailto:${profile.email.trim()}`,
      description: `Email ${profile.email.trim()}`,
    });
  }

  const textModulesData: Array<{ id: string; header: string; body: string }> = [
    { id: 'studio', header: 'STUDIO', body: profile.studioName },
    { id: 'tagline', header: 'CRAFT', body: profile.tagline },
  ];
  if (profile.phone.trim()) {
    textModulesData.push({ id: 'phone', header: 'PHONE', body: profile.phone.trim() });
  }
  if (profile.email.trim()) {
    textModulesData.push({ id: 'email', header: 'EMAIL', body: profile.email.trim() });
  }
  if (website) {
    textModulesData.push({
      id: 'portfolio',
      header: 'PORTFOLIO',
      body: website.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    });
  }

  const qrTargetUrl =
    options.qrTargetUrl && /^https?:\/\//i.test(options.qrTargetUrl)
      ? options.qrTargetUrl
      : website;

  const passObject: GoogleWalletGenericPassObject = {
    id: `${issuer}.${profile.id}`,
    classId: `${issuer}.${classSuffix}`,
    state: 'ACTIVE',
    genericType: 'GENERIC_TYPE_UNSPECIFIED',
    hexBackgroundColor: profile.hexBackgroundColor,
    cardTitle: {
      defaultValue: {
        language: 'en-US',
        value: profile.studioName,
      },
    },
    header: {
      defaultValue: {
        language: 'en-US',
        value: profile.brandName,
      },
    },
    subheader: {
      defaultValue: {
        language: 'en-US',
        value: `${profile.tagline} · Digital Visiting Card`,
      },
    },
    textModulesData,
    linksModuleData: {
      uris: links,
    },
  };

  if (qrTargetUrl) {
    passObject.barcode = {
      type: 'QR_CODE',
      value: qrTargetUrl,
      alternateText: 'Design Forge Visiting Card',
    };
  }

  if (options.logoUrl && /^https?:\/\//i.test(options.logoUrl)) {
    passObject.logo = {
      sourceUri: { uri: options.logoUrl },
      contentDescription: {
        defaultValue: {
          language: 'en-US',
          value: `${profile.brandName} emblem`,
        },
      },
    };
  }

  const visitingCardUrl = options.frontCardImageUrl || options.backCardImageUrl;
  if (visitingCardUrl && /^https?:\/\//i.test(visitingCardUrl)) {
    passObject.imageModulesData = [
      {
        id: 'visiting_card_front',
        mainImage: {
          sourceUri: { uri: visitingCardUrl },
          contentDescription: {
            defaultValue: {
              language: 'en-US',
              value: `${profile.brandName} visiting card`,
            },
          },
        },
      },
    ];
  }

  return passObject;
}

export function buildSkinnyGoogleWalletJwtClaims(options: {
  objectId: string;
  serviceAccountEmail: string;
}): Record<string, unknown> {
  return {
    iss: options.serviceAccountEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    payload: {
      genericObjects: [{ id: options.objectId }],
    },
  };
}

export function buildInlineGoogleWalletJwtClaims(options: {
  passObject: GoogleWalletGenericPassObject;
  serviceAccountEmail: string;
  origins: string[];
}): Record<string, unknown> {
  return {
    iss: options.serviceAccountEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    origins: options.origins.length > 0 ? options.origins : ['https://the-design-forge.vercel.app'],
    payload: {
      genericClasses: [{ id: options.passObject.classId }],
      genericObjects: [options.passObject],
    },
  };
}

export interface ParsedWalletCredentials {
  configured: boolean;
  hasPrivateKey: boolean;
  issuerId: string;
  serviceAccountEmail: string;
  privateKey: string;
}

export function parseWalletCredentialsFromEnv(
  env: Record<string, string | undefined>
): ParsedWalletCredentials {
  let jsonEmail = '';
  let jsonPrivateKey = '';
  let jsonClientId = '';

  const rawJsonCandidate =
    env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON?.trim() ||
    (env.GOOGLE_WALLET_PRIVATE_KEY?.trim().startsWith('{')
      ? env.GOOGLE_WALLET_PRIVATE_KEY.trim()
      : '');

  if (rawJsonCandidate) {
    try {
      const parsed = JSON.parse(rawJsonCandidate) as {
        client_email?: unknown;
        private_key?: unknown;
        client_id?: unknown;
      };
      if (typeof parsed.client_email === 'string') jsonEmail = parsed.client_email.trim();
      if (typeof parsed.private_key === 'string') jsonPrivateKey = parsed.private_key.trim();
      if (typeof parsed.client_id === 'string') jsonClientId = parsed.client_id.trim();
    } catch {
      // Ignore malformed JSON and fall back to individual env variables
    }
  }

  const serviceAccountEmail = (
    env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() ||
    jsonEmail
  ).trim();

  const rawKey =
    jsonPrivateKey ||
    (env.GOOGLE_WALLET_PRIVATE_KEY?.trim().startsWith('{')
      ? ''
      : env.GOOGLE_WALLET_PRIVATE_KEY?.trim() ?? '');

  const cleanedKey = rawKey
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n')
    .trim();

  const hasPrivateKey =
    cleanedKey.includes('-----BEGIN') && cleanedKey.includes('PRIVATE KEY-----');

  const rawIssuerId = (env.GOOGLE_WALLET_ISSUER_ID ?? '').trim();
  // Reject accidentally pasting the GCP service account client_id instead of the Wallet Issuer ID
  const isClientIdMistake = Boolean(rawIssuerId && jsonClientId && rawIssuerId === jsonClientId);
  const issuerId = isClientIdMistake ? '' : rawIssuerId;

  const configured = Boolean(hasPrivateKey && serviceAccountEmail && issuerId);

  return {
    configured,
    hasPrivateKey,
    issuerId,
    serviceAccountEmail,
    privateKey: cleanedKey,
  };
}

export function resolveGoogleWalletQrUrl(options: {
  ready: boolean;
  saveUrl: string | null | undefined;
  currentOrigin?: string;
}): string | null {
  if (!options.ready) return null;

  // On a public HTTPS deployment (e.g. Vercel), encode the short /w endpoint (~38 chars)
  // so the QR stays simple, crisp, and well within QR capacity while redirecting straight to Google Wallet.
  const origin = options.currentOrigin?.trim().replace(/\/+$/, '') ?? '';
  if (origin && /^https:\/\//i.test(origin) && !isPrivatePreviewOrigin(origin)) {
    return `${origin}/w`;
  }

  // On local/private preview origins, never encode the preview URL; use the direct Google Wallet save URL.
  const directUrl = options.saveUrl?.trim() ?? '';
  if (/^https:\/\/pay\.google\.com\/gp\/v\/save\//i.test(directUrl)) {
    return directUrl;
  }

  return null;
}
