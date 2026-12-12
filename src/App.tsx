import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, Mail, Phone } from 'lucide-react';
import { DESIGN_FORGE_CARD } from './data/designForgeCard';
import type { WalletPassApiResponse } from './types/card';
import { generateVCard } from './utils/cardLogic';
import { generateQrPngDataUrl, QrCodeCanvas } from './components/QrCodeCanvas';
import { VisitingCardViewer } from './components/VisitingCardViewer';

function GoogleWalletMark() {
  return (
    <svg width="22" height="18" viewBox="0 0 24 20" fill="none" aria-hidden="true">
      <rect x="1" y="2" width="22" height="16" rx="4" fill="#4285F4" />
      <path d="M1 7.5C1 5.567 2.567 4 4.5 4H19.5C21.433 4 23 5.567 23 7.5V10H1V7.5Z" fill="#34A853" />
      <path d="M1 10.5C1 8.567 2.567 7 4.5 7H19.5C21.433 7 23 8.567 23 10.5V13H1V10.5Z" fill="#FBBC04" />
      <path
        d="M1 13C1 11.343 2.343 10 4 10H8.8C9.6 10 10.3 10.5 10.7 11.15C11.1 11.8 11.7 12.2 12.5 12.2C13.3 12.2 13.9 11.8 14.3 11.15C14.7 10.5 15.4 10 16.2 10H20C21.657 10 23 11.343 23 13V14.5C23 16.433 21.433 18 19.5 18H4.5C2.567 18 1 16.433 1 14.5V13Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function App() {
  const [walletPass, setWalletPass] = useState<WalletPassApiResponse | null>(null);
  const [loadingPass, setLoadingPass] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/wallet/pass')
      .then((res) => (res.ok ? (res.json() as Promise<WalletPassApiResponse>) : null))
      .then((data) => {
        if (!cancelled && data) {
          setWalletPass(data);
        }
      })
      .catch(() => {
        // Fallback smoothly to offline vCard QR if Wallet pass endpoint is unavailable
      })
      .finally(() => {
        if (!cancelled) setLoadingPass(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const hasWalletSaveUrl = Boolean(walletPass?.ready && walletPass.saveUrl);
  const qrValue =
    hasWalletSaveUrl && walletPass?.saveUrl
      ? walletPass.saveUrl
      : generateVCard(DESIGN_FORGE_CARD);
  const qrErrorCorrection = qrValue.length > 260 ? 'L' : 'M';

  const handleSaveContact = () => {
    const vcf = generateVCard(DESIGN_FORGE_CARD);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'design-forge.vcf';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadQrPng = async () => {
    const dataUrl = await generateQrPngDataUrl({
      value: qrValue,
      size: 1200,
      darkColor: '#09090B',
      lightColor: '#FFFFFF',
      errorCorrection: qrErrorCorrection,
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'design-forge-google-wallet-qr.png';
    a.click();
  };

  const cleanWebsiteLabel = DESIGN_FORGE_CARD.website
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const telHref = `tel:${DESIGN_FORGE_CARD.phone.replace(/[^+\d]/g, '')}`;
  const mailHref = `mailto:${DESIGN_FORGE_CARD.email}`;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#09090B] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FAFAFA]/92 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#visiting-card"
            className="text-sm font-semibold tracking-[0.14em] text-zinc-950 whitespace-nowrap shrink-0"
          >
            DESIGN FORGE
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
          >
            <a
              href="#visiting-card"
              className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
            >
              Visiting Card
            </a>
            <a
              href="#google-wallet"
              className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
            >
              Google Wallet
            </a>
            <a
              href={DESIGN_FORGE_CARD.website}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
            >
              Portfolio
            </a>
          </nav>

          <button
            type="button"
            onClick={handleSaveContact}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E1E1E] hover:bg-zinc-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save Contact
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Interactive Front & Back Visiting Card + Direct Contact */}
          <section
            id="visiting-card"
            aria-label="Design Forge visiting card"
            className="lg:col-span-7 space-y-8"
          >
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-zinc-500">
                {DESIGN_FORGE_CARD.studioName} · Digital Visiting Card
              </p>
              <h1
                className="font-serif text-3xl sm:text-[42px] font-medium tracking-tight text-zinc-950 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                {DESIGN_FORGE_CARD.tagline}
              </h1>
            </div>

            <VisitingCardViewer profile={DESIGN_FORGE_CARD} />

            {/* Clean Unboxed Contact Strip */}
            <div className="pt-6 border-t border-zinc-200 flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
              <a
                href={telHref}
                className="group flex flex-col gap-1 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 rounded-md"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Phone</span>
                </span>
                <span className="text-sm font-mono tabular-nums font-medium text-zinc-950 group-hover:underline whitespace-nowrap">
                  {DESIGN_FORGE_CARD.phone}
                </span>
              </a>

              <a
                href={mailHref}
                className="group flex flex-col gap-1 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 rounded-md"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Email</span>
                </span>
                <span className="text-sm font-medium text-zinc-950 group-hover:underline whitespace-nowrap">
                  {DESIGN_FORGE_CARD.email}
                </span>
              </a>

              <a
                href={DESIGN_FORGE_CARD.website}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col gap-1 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 rounded-md"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                  <span>Portfolio</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-zinc-950 group-hover:underline whitespace-nowrap">
                  {cleanWebsiteLabel}
                </span>
              </a>
            </div>
          </section>

          {/* Right Column: Dedicated Scan-to-Google-Wallet Pass Standee */}
          <aside
            id="google-wallet"
            aria-label="Add Design Forge to Google Wallet"
            className="lg:col-span-5 flex flex-col items-center lg:items-stretch space-y-5"
          >
            <div
              data-testid="wallet-qr-standee"
              className="w-full max-w-[400px] mx-auto rounded-[28px] overflow-hidden bg-[#1E1E1E] border border-zinc-800 shadow-xl text-center text-[#F4F4F5]"
            >
              <div className="px-7 pt-7 pb-4 flex justify-center">
                <img
                  src={DESIGN_FORGE_CARD.walletHeroAsset}
                  alt={DESIGN_FORGE_CARD.brandName}
                  referrerPolicy="no-referrer"
                  className="w-full max-w-[240px] h-auto object-contain block"
                />
              </div>

              <div className="px-6 py-2 flex justify-center">
                <div className="p-3.5 bg-white rounded-2xl shadow-sm">
                  <QrCodeCanvas
                    value={qrValue}
                    size={240}
                    darkColor="#09090B"
                    lightColor="#FFFFFF"
                    errorCorrection={qrErrorCorrection}
                    label="Scan to save Design Forge to Google Wallet"
                    testId="wallet-qr-code"
                  />
                </div>
              </div>

              <div className="px-7 pt-4 pb-7 space-y-1">
                <p className="text-sm font-medium tracking-tight text-white">
                  {hasWalletSaveUrl
                    ? 'Scan to add to Google Wallet'
                    : loadingPass
                    ? 'Preparing Google Wallet pass...'
                    : 'Scan to save contact card'}
                </p>
                <p className="text-xs text-[#A3A3A3]">
                  {DESIGN_FORGE_CARD.tagline}
                </p>
              </div>
            </div>

            <div className="w-full max-w-[400px] mx-auto space-y-3">
              {hasWalletSaveUrl && walletPass?.saveUrl && (
                <a
                  href={walletPass.saveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#1E1E1E] hover:bg-zinc-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors whitespace-nowrap"
                >
                  <GoogleWalletMark />
                  <span>Add to Google Wallet</span>
                </a>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveContact}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Contact</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadQrPng()}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download QR</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200/80 py-6 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            {DESIGN_FORGE_CARD.brandName} · {DESIGN_FORGE_CARD.tagline}
          </p>
          <a
            href={DESIGN_FORGE_CARD.website}
            target="_blank"
            rel="noreferrer"
            className="hover:text-zinc-900 transition-colors"
          >
            {cleanWebsiteLabel}
          </a>
        </div>
      </footer>
    </div>
  );
}
