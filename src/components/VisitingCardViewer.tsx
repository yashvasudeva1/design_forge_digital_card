import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { BusinessCardProfile } from '../types/card';

interface VisitingCardViewerProps {
  profile: BusinessCardProfile;
}

export function VisitingCardViewer({ profile }: VisitingCardViewerProps) {
  const [side, setSide] = useState<'front' | 'back'>('front');

  const isFront = side === 'front';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Visiting card side"
          className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isFront}
            onClick={() => setSide('front')}
            className={`min-h-[36px] px-4 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isFront
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Front
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isFront}
            onClick={() => setSide('back')}
            className={`min-h-[36px] px-4 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !isFront
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Back
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
          aria-label={isFront ? 'Flip to back of visiting card' : 'Flip to front of visiting card'}
          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isFront ? 'Flip to Back' : 'Flip to Front'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
        aria-label={
          isFront
            ? `Front of ${profile.brandName} visiting card — click to view back`
            : `Back of ${profile.brandName} visiting card — click to view front`
        }
        data-testid="visiting-card-surface"
        data-side={side}
        className="w-full block rounded-2xl overflow-hidden shadow-xl border border-zinc-900/15 bg-[#1E1E1E] cursor-pointer transition-transform duration-200 hover:scale-[1.005] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
      >
        <img
          src={isFront ? profile.frontCardAsset : profile.backCardAsset}
          alt={
            isFront
              ? `${profile.brandName} visiting card front`
              : `${profile.brandName} visiting card back`
          }
          referrerPolicy="no-referrer"
          className="w-full aspect-[3137/2030] object-cover block"
        />
      </button>
    </div>
  );
}
