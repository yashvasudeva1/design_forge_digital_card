import crypto from 'node:crypto';

export const DESIGN_FORGE_PROFILE = {
  brandName: 'DESIGN FORGE',
  studioName: 'Design Forge Studio',
  tagline: 'Forging ideas into Reality',
  phone: '+91-9318378900',
  email: 'designforge250@gmail.com',
  website: 'https://the-design-forge.vercel.app/',
  cardBgColor: '#1E1E1E',
  walletLogoAsset: '/assets/wallet/design-forge-logo.png',
  walletHeroAsset: '/assets/wallet/design-forge-hero.png',
  walletFrontAsset: '/assets/wallet/design-forge-front.png',
  walletBackAsset: '/assets/wallet/design-forge-back.png',
};

export function normalizeUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return '';
  return `https://${trimmed}`;
}

export function isPrivatePreviewOrigin(originOrUrl) {
  try {
    const parsed = new URL(originOrUrl);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
  } catch {
    return false;
  }
}

export function resolvePublicAssetUrl(assetPathOrUrl, publicBaseUrl) {
  if (!assetPathOrUrl) return undefined;
  const trimmed = String(assetPathOrUrl).trim();
  if (!trimmed) return undefined;

  if (/^https?:\/\//i.test(trimmed)) {
    return isPrivatePreviewOrigin(trimmed) ? undefined : trimmed;
  }

  if (trimmed.startsWith('/') && publicBaseUrl && !isPrivatePreviewOrigin(publicBaseUrl)) {
    return `${publicBaseUrl.replace(/\/+$/, '')}${trimmed}`;
  }

  return undefined;
}

function escapeVCardText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function generateVCard(profile = DESIGN_FORGE_PROFILE) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${escapeVCardText(profile.brandName)};;;`,
    `FN:${escapeVCardText(profile.brandName)}`,
    `ORG:${escapeVCardText(profile.studioName)}`,
    `TITLE:${escapeVCardText(profile.tagline)}`,
  ];

  const cleanPhone = String(profile.phone ?? '').trim();
  if (cleanPhone) {
    lines.push(`TEL;TYPE=WORK,VOICE:${cleanPhone}`);
  }

  const cleanEmail = String(profile.email ?? '').trim();
  if (cleanEmail) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${cleanEmail}`);
  }

  const normalizedWebsite = normalizeUrl(profile.website);
  if (normalizedWebsite) {
    lines.push(`URL:${normalizedWebsite}`);
  }

  lines.push('END:VCARD');
  return lines.join('\r\n');
}

function tryParseServiceAccountJson(rawInput) {
  const stripped = String(rawInput ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  if (!stripped) return null;

  const candidates = [stripped];

  // Support base64-encoded service account JSON (common in Vercel env vars)
  if (!stripped.startsWith('{') && /^[A-Za-z0-9+/=\s]+$/.test(stripped) && stripped.length > 64) {
    try {
      const decoded = Buffer.from(stripped.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) candidates.push(decoded);
    } catch {
      // Ignore invalid base64
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Handle JSON pasted with unescaped literal newlines inside string values
      try {
        const sanitized = candidate.replace(/\r?\n/g, '\\n');
        const parsed = JSON.parse(sanitized);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        // Fallback regex extraction if surrounding escapes were altered by env UI
        const emailMatch = candidate.match(/"client_email"\s*:\s*"([^"]+)"/);
        const keyMatch = candidate.match(/"private_key"\s*:\s*"([\s\S]*?-----END [A-Z ]*PRIVATE KEY-----(?:\\n|\r?\n)?)"/);
        const clientIdMatch = candidate.match(/"client_id"\s*:\s*"([^"]+)"/);
        if (emailMatch || keyMatch) {
          return {
            client_email: emailMatch?.[1] ?? '',
            private_key: keyMatch?.[1] ?? '',
            client_id: clientIdMatch?.[1] ?? '',
          };
        }
      }
    }
  }

  return null;
}

export function parseWalletCredentialsFromEnv(env = process.env) {
  let jsonEmail = '';
  let jsonPrivateKey = '';
  let jsonClientId = '';

  const rawJsonCandidate =
    env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON?.trim() ||
    (env.GOOGLE_WALLET_PRIVATE_KEY?.trim().startsWith('{')
      ? env.GOOGLE_WALLET_PRIVATE_KEY.trim()
      : '');

  const parsedJson = tryParseServiceAccountJson(rawJsonCandidate);
  if (parsedJson) {
    if (typeof parsedJson.client_email === 'string') jsonEmail = parsedJson.client_email.trim();
    if (typeof parsedJson.private_key === 'string') jsonPrivateKey = parsedJson.private_key.trim();
    if (typeof parsedJson.client_id === 'string') jsonClientId = parsedJson.client_id.trim();
  }

  const serviceAccountEmail = (
    env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() ||
    jsonEmail
  )
    .replace(/^['"]|['"]$/g, '')
    .trim();

  const rawKey =
    jsonPrivateKey ||
    (env.GOOGLE_WALLET_PRIVATE_KEY?.trim().startsWith('{')
      ? ''
      : env.GOOGLE_WALLET_PRIVATE_KEY?.trim() ?? '');

  const cleanedKey = rawKey
    .replace(/^['"]|['"]$/g, '')
    .replace(/\\n/g, '\n')
    .trim();

  const hasPrivateKey =
    cleanedKey.includes('-----BEGIN') && cleanedKey.includes('PRIVATE KEY-----');

  const rawIssuerId = (env.GOOGLE_WALLET_ISSUER_ID ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();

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

export function buildDesignForgeWalletClass(classId, options = {}) {
  const genericClass = {
    id: classId,
  };

  if (options.backCardImageUrl && /^https?:\/\//i.test(options.backCardImageUrl)) {
    genericClass.imageModulesData = [
      {
        id: 'visiting_card_back',
        mainImage: {
          sourceUri: { uri: options.backCardImageUrl },
          contentDescription: {
            defaultValue: {
              language: 'en-US',
              value: `${DESIGN_FORGE_PROFILE.brandName} visiting card back`,
            },
          },
        },
      },
    ];
  }

  return genericClass;
}

export function buildDesignForgeWalletObject(profile, options) {
  const cleanIssuer = String(options.issuerId).replace(/[^0-9A-Za-z_.-]/g, '');
  const classId = `${cleanIssuer}.df_card`;
  const objectId = `${cleanIssuer}.design-forge`;

  const normalizedWebsite = normalizeUrl(profile.website);
  const cleanWebsiteLabel = normalizedWebsite
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  const textModulesData = [
    { id: 'studio', header: 'STUDIO', body: profile.studioName },
    { id: 'tagline', header: 'CRAFT', body: profile.tagline },
  ];

  if (profile.phone.trim()) {
    textModulesData.push({ id: 'phone', header: 'PHONE', body: profile.phone.trim() });
  }
  if (profile.email.trim()) {
    textModulesData.push({ id: 'email', header: 'EMAIL', body: profile.email.trim() });
  }
  if (cleanWebsiteLabel) {
    textModulesData.push({ id: 'portfolio', header: 'PORTFOLIO', body: cleanWebsiteLabel });
  }

  const links = [];
  if (normalizedWebsite) {
    links.push({
      id: 'portfolio',
      uri: normalizedWebsite,
      description: 'Visit Portfolio',
    });
  }
  if (profile.phone.trim()) {
    links.push({
      id: 'call',
      uri: `tel:${profile.phone.replace(/[^+\d]/g, '')}`,
      description: `Call ${profile.phone.trim()}`,
    });
  }
  if (profile.email.trim()) {
    links.push({
      id: 'email',
      uri: `mailto:${profile.email.trim()}`,
      description: `Email ${profile.email.trim()}`,
    });
  }

  const qrTargetUrl =
    options.qrTargetUrl && /^https?:\/\//i.test(options.qrTargetUrl)
      ? options.qrTargetUrl
      : normalizedWebsite;

  const passObject = {
    id: objectId,
    classId,
    genericType: 'GENERIC_TYPE_UNSPECIFIED',
    hexBackgroundColor: profile.cardBgColor,
    state: 'ACTIVE',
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

  // Full visiting card artwork placed in the bottom rounded visiting-card slot (LinkedIn-style layout)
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

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signRs256Jwt(claims, privateKey) {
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

let cachedWalletToken = null;

async function getGoogleWalletAccessToken(creds) {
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

  const data = await response.json();
  if (!response.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.error || `OAuth failed (${response.status})`);
  }

  cachedWalletToken = {
    accessToken: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500),
    email: creds.serviceAccountEmail,
  };
  return data.access_token;
}

async function syncPassToGoogleWalletApi(creds, classPayload, passObject) {
  try {
    const token = await getGoogleWalletAccessToken(creds);
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
    const baseUrl = 'https://walletobjects.googleapis.com/walletobjects/v1';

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
      if (!classPost.ok && classPost.status !== 409) {
        console.error('Google Wallet class POST failed:', classPost.status, await classPost.text());
        return false;
      }
    } else if (classGet.ok) {
      const classPut = await fetch(
        `${baseUrl}/genericClass/${encodeURIComponent(passObject.classId)}`,
        { method: 'PUT', headers, body: JSON.stringify(classPayload) }
      );
      if (!classPut.ok) {
        console.error('Google Wallet class PUT failed:', classPut.status, await classPut.text());
        return false;
      }
    } else {
      console.error('Google Wallet class GET failed:', classGet.status, await classGet.text());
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
      if (!objPost.ok && objPost.status !== 409) {
        console.error('Google Wallet object POST failed:', objPost.status, await objPost.text());
        return false;
      }
    } else if (objGet.ok) {
      const objPut = await fetch(
        `${baseUrl}/genericObject/${encodeURIComponent(passObject.id)}`,
        { method: 'PUT', headers, body: JSON.stringify(passObject) }
      );
      if (!objPut.ok) {
        console.error('Google Wallet object PUT failed:', objPut.status, await objPut.text());
        return false;
      }
    } else {
      console.error('Google Wallet object GET failed:', objGet.status, await objGet.text());
      return false;
    }

    return true;
  } catch (err) {
    console.error('Google Wallet sync error:', err instanceof Error ? err.message : err);
    return false;
  }
}

export function resolvePublicOriginFromHeaders(headers = {}, env = process.env) {
  const firstHeader = (key) => {
    const val = headers[key] ?? headers[key.toLowerCase()];
    if (Array.isArray(val)) return String(val[0] ?? '').split(',')[0].trim();
    return typeof val === 'string' ? val.split(',')[0].trim() : '';
  };

  const rawProto = firstHeader('x-forwarded-proto').toLowerCase();
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = firstHeader('x-forwarded-host') || firstHeader('host');
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : '';
  const requestOrigin = safeHost ? `${proto}://${safeHost}`.replace(/\/+$/, '') : '';
  if (requestOrigin && !isPrivatePreviewOrigin(requestOrigin)) return requestOrigin;

  const envUrl =
    env.APP_URL && env.APP_URL !== 'MY_APP_URL' ? env.APP_URL.trim().replace(/\/+$/, '') : '';
  if (envUrl && /^https?:\/\//i.test(envUrl) && !isPrivatePreviewOrigin(envUrl)) return envUrl;

  const vercelHost =
    env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim() || '';
  if (vercelHost) {
    const vercelOrigin = /^https?:\/\//i.test(vercelHost)
      ? vercelHost.replace(/\/+$/, '')
      : `https://${vercelHost.replace(/\/+$/, '')}`;
    if (!isPrivatePreviewOrigin(vercelOrigin)) return vercelOrigin;
  }

  return '';
}

export async function generateDesignForgeSaveUrl(publicBaseUrl, env = process.env) {
  const creds = parseWalletCredentialsFromEnv(env);
  if (!creds.configured) {
    console.warn(
      'Google Wallet credentials incomplete:',
      JSON.stringify({
        hasIssuerId: Boolean(creds.issuerId),
        hasServiceAccountEmail: Boolean(creds.serviceAccountEmail),
        hasPrivateKey: creds.hasPrivateKey,
      })
    );
    return null;
  }

  const logoUrl =
    resolvePublicAssetUrl(env.WALLET_LOGO_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_PROFILE.walletLogoAsset, publicBaseUrl);

  const frontCardImageUrl =
    resolvePublicAssetUrl(env.WALLET_HERO_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_PROFILE.walletFrontAsset, publicBaseUrl);

  const backCardImageUrl =
    resolvePublicAssetUrl(env.WALLET_BACK_IMAGE_URL, publicBaseUrl) ||
    resolvePublicAssetUrl(DESIGN_FORGE_PROFILE.walletBackAsset, publicBaseUrl);

  const qrTargetUrl =
    publicBaseUrl && !isPrivatePreviewOrigin(publicBaseUrl)
      ? publicBaseUrl
      : DESIGN_FORGE_PROFILE.website;

  const passObject = buildDesignForgeWalletObject(DESIGN_FORGE_PROFILE, {
    issuerId: creds.issuerId,
    logoUrl,
    frontCardImageUrl,
    backCardImageUrl,
    qrTargetUrl,
  });

  const classPayload = buildDesignForgeWalletClass(passObject.classId, {
    backCardImageUrl,
  });

  const synced = await syncPassToGoogleWalletApi(creds, classPayload, passObject);
  if (synced) {
    const skinnyClaims = {
      iss: creds.serviceAccountEmail,
      aud: 'google',
      typ: 'savetowallet',
      iat: Math.floor(Date.now() / 1000),
      payload: {
        genericObjects: [{ id: passObject.id }],
      },
    };
    const jwt = signRs256Jwt(skinnyClaims, creds.privateKey);
    return `https://pay.google.com/gp/v/save/${jwt}`;
  }

  const inlineClaims = {
    iss: creds.serviceAccountEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    origins: publicBaseUrl ? [publicBaseUrl] : [DESIGN_FORGE_PROFILE.website.replace(/\/+$/, '')],
    payload: {
      genericClasses: [{ id: passObject.classId }],
      genericObjects: [passObject],
    },
  };
  const jwt = signRs256Jwt(inlineClaims, creds.privateKey);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}
