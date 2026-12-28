import React, { useEffect, useState } from 'react';
import type { Product } from '../types/store';

interface AtelierPlateProps {
  variant: 'wide-leg-trousers' | 'everyday-top';
  label?: string;
  accentHex?: string;
  compact?: boolean;
}

/**
 * Refined archival fashion plate SVG for Atelier Edition items
 * that sit beyond the primary photography campaign slots.
 */
export function AtelierPlate({ variant, label, accentHex, compact = false }: AtelierPlateProps) {
  const shade = accentHex || (variant === 'wide-leg-trousers' ? '#2A2E2A' : '#262A26');

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden bg-[#181A18] p-5 text-[#F4F0E8]"
      aria-label={label || (variant === 'wide-leg-trousers' ? 'Wide-leg trousers plate' : 'Silk-cotton top plate')}
      aria-hidden={compact ? true : undefined}
    >
      {/* Subtle archival gold border */}
      <div className="pointer-events-none absolute inset-3 border border-[#B49A6A]/30" />

      {!compact && (
        <div className="relative z-10 flex w-full items-center justify-between pt-1 text-[10px] tracking-[0.22em] text-[#A8AAA3] uppercase">
          <span>Atelier Plate</span>
          <span className="tabular-nums text-[#B49A6A]">
            {variant === 'wide-leg-trousers' ? 'No. 08' : 'No. 07'}
          </span>
        </div>
      )}

      {/* Bespoke garment line-art croquis */}
      <div className="relative z-10 flex flex-1 items-center justify-center py-2">
        {variant === 'wide-leg-trousers' ? (
          <svg
            viewBox="0 0 220 300"
            className={compact ? 'h-16 w-auto' : 'h-[76%] max-h-[260px] w-auto'}
            fill="none"
            role="img"
            aria-label="Architectural fashion illustration of double-pleated wide-leg trousers"
          >
            {/* Soft tonal silhouette fill */}
            <path
              d="M72 34 L148 34 L152 54 L172 268 L119 268 L110 116 L101 268 L48 268 L68 54 Z"
              fill={shade}
              fillOpacity="0.85"
            />
            {/* Tailored waistband */}
            <path
              d="M72 34 H148 V52 H72 Z"
              stroke="#B49A6A"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {/* Waist extension tab & button */}
            <path d="M104 34 V52 M104 43 H116" stroke="#B49A6A" strokeWidth="1" />
            <circle cx="111" cy="43" r="2.2" fill="#F4F0E8" />
            {/* Double front pleats */}
            <path d="M88 52 L83 112 M97 52 L95 104 M123 52 L125 104 M132 52 L137 112" stroke="#B49A6A" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
            {/* Outer trouser contour & fluid center crease */}
            <path
              d="M72 52 L68 72 L48 268 H101 L110 116 L119 268 H172 L152 72 L148 52"
              stroke="#B49A6A"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Subtle hem blind-stitch lines */}
            <path d="M51 258 H100 M120 258 H169" stroke="#F4F0E8" strokeWidth="0.7" strokeDasharray="3 3" opacity="0.45" />
            {/* Center pressed creases */}
            <path d="M84 114 L74 256 M136 114 L146 256" stroke="#F4F0E8" strokeWidth="0.65" opacity="0.3" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 220 260"
            className={compact ? 'h-16 w-auto' : 'h-[76%] max-h-[250px] w-auto'}
            fill="none"
            role="img"
            aria-label="Architectural fashion illustration of classic silk-cotton knit top"
          >
            {/* Soft tonal silhouette fill */}
            <path
              d="M78 44 Q110 66 142 44 L178 68 L188 112 L154 122 L148 102 L145 218 L75 218 L72 102 L66 122 L32 112 L42 68 Z"
              fill={shade}
              fillOpacity="0.85"
            />
            {/* Main contour */}
            <path
              d="M78 44 Q110 66 142 44 L178 68 L188 112 L154 122 L148 102 L145 218 H75 L72 102 L66 122 L32 112 L42 68 Z"
              stroke="#B49A6A"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Neckline fine rib binding */}
            <path d="M82 48 Q110 73 138 48" stroke="#B49A6A" strokeWidth="0.9" opacity="0.75" />
            {/* Fine vertical knit ribs */}
            <path
              d="M90 78 V206 M103 82 V206 M117 82 V206 M130 78 V206"
              stroke="#F4F0E8"
              strokeWidth="0.55"
              opacity="0.25"
            />
            {/* Hemline detail */}
            <path d="M76 208 H144" stroke="#F4F0E8" strokeWidth="0.7" strokeDasharray="3 3" opacity="0.4" />
            {/* Small woven label seam at nape */}
            <path d="M100 56 H120" stroke="#F4F0E8" strokeWidth="1.4" />
          </svg>
        )}
      </div>

      {!compact && (
        <div className="relative z-10 flex w-full items-center justify-between border-t border-[#343832] pt-2.5 text-[10px] tracking-[0.16em] text-[#A8AAA3] uppercase">
          <span>{variant === 'wide-leg-trousers' ? 'Lyocell Twill' : 'Silk-Cotton Knit'}</span>
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 border border-[#B49A6A]/50"
              style={{ backgroundColor: shade }}
            />
            <span>Studio Preview</span>
          </span>
        </div>
      )}
    </div>
  );
}

interface ProductVisualProps {
  product: Pick<Product, 'name' | 'images' | 'imagePosition' | 'atelierPlate'>;
  selectedColorHex?: string;
  className?: string;
  imgClassName?: string;
  compact?: boolean;
  priority?: boolean;
}

export function ProductVisual({
  product,
  selectedColorHex,
  className = '',
  imgClassName = '',
  compact = false,
  priority = false,
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const rawSrc = product.images?.[0] || '';
  const src =
    rawSrc.startsWith('/src/assets/') || rawSrc.startsWith('https://')
      ? rawSrc
      : '';

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    if (product.atelierPlate) {
      return (
        <div className={`h-full w-full ${className}`}>
          <AtelierPlate
            variant={product.atelierPlate}
            accentHex={selectedColorHex}
            compact={compact}
          />
        </div>
      );
    }
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[#181A18] p-6 text-center ${className}`}
      >
        <span className="font-display text-lg tracking-[0.2em] text-[#B49A6A]">AUVERINE</span>
        <span className="mt-2 text-xs text-[#A8AAA3]">{product.name}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={product.name}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${product.imagePosition || 'object-top'} ${imgClassName}`}
    />
  );
}
