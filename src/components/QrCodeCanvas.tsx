import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
  errorCorrection?: QrErrorCorrection;
  label?: string;
  className?: string;
  testId?: string;
}

export function QrCodeCanvas({
  value,
  size = 240,
  darkColor = '#09090B',
  lightColor = '#FFFFFF',
  errorCorrection = 'M',
  label = 'Scannable QR code',
  className = '',
  testId = 'qr-canvas',
}: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!value) {
      setDataUrl('');
      return;
    }

    let cancelled = false;
    setError(null);

    QRCode.toDataURL(value, {
      width: Math.max(size * 2, 512),
      margin: 2,
      errorCorrectionLevel: errorCorrection,
      color: {
        dark: darkColor,
        light: lightColor,
      },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Payload exceeds QR code capacity. Shorten bio or portfolio items.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [value, size, darkColor, lightColor, errorCorrection]);

  if (error) {
    return (
      <div
        role="alert"
        className={`flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-xs text-rose-700 ${className}`}
        style={{ width: size, height: size }}
      >
        {error}
      </div>
    );
  }

  return (
    <div
      style={{ width: `${size}px`, height: `${size}px`, maxWidth: '100%' }}
      className={`aspect-square flex items-center justify-center shrink-0 ${className}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={label}
          data-testid={testId}
          data-payload-length={value.length}
          style={{ imageRendering: 'pixelated' }}
          className="block w-full h-full object-contain"
        />
      ) : (
        <div
          role="img"
          aria-label={label}
          data-testid={testId}
          className="w-full h-full bg-zinc-100 rounded-lg"
        />
      )}
    </div>
  );
}

export async function generateQrPngDataUrl(options: {
  value: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
  errorCorrection?: QrErrorCorrection;
}): Promise<string> {
  return QRCode.toDataURL(options.value, {
    width: options.size ?? 1200,
    margin: 3,
    errorCorrectionLevel: options.errorCorrection ?? 'M',
    color: {
      dark: options.darkColor ?? '#09090B',
      light: options.lightColor ?? '#FFFFFF',
    },
  });
}

export async function generateQrSvgString(options: {
  value: string;
  darkColor?: string;
  lightColor?: string;
  errorCorrection?: QrErrorCorrection;
}): Promise<string> {
  return QRCode.toString(options.value, {
    type: 'svg',
    margin: 3,
    errorCorrectionLevel: options.errorCorrection ?? 'M',
    color: {
      dark: options.darkColor ?? '#09090B',
      light: options.lightColor ?? '#FFFFFF',
    },
  });
}
