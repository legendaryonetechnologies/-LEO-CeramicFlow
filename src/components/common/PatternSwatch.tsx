import React from 'react';
import { PatternMotif } from '../../types/domain';
import { cn } from '../../utils/format';

interface PatternSwatchProps {
  motif: PatternMotif;
  colourHex: string;
  accentHex?: string;
  imageUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'full';
  label?: string;
  className?: string;
}

export const PatternSwatch: React.FC<PatternSwatchProps> = ({
  motif,
  colourHex,
  accentHex = '#ffffff',
  imageUrl,
  size = 'md',
  label,
  className,
}) => {
  const sizeClass = {
    xs: 'h-8 w-8 rounded-md',
    sm: 'h-11 w-11 rounded-lg',
    md: 'h-16 w-16 rounded-lg',
    lg: 'h-28 w-28 rounded-xl',
    full: 'h-40 w-full rounded-xl',
  }[size];

  if (imageUrl) {
    return (
      <div
        className={cn(
          'relative overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] shrink-0',
          sizeClass,
          className
        )}
      >
        <img src={imageUrl} alt={label || 'Tile pattern swatch'} className="h-full w-full object-cover" />
      </div>
    );
  }

  const patternId = `pat-${motif}-${colourHex.replace('#', '')}-${accentHex.replace('#', '')}`;

  return (
    <div
      className={cn(
        'relative overflow-hidden border border-black/10 shadow-inner shrink-0',
        sizeClass,
        className
      )}
      style={{ backgroundColor: colourHex }}
      title={label}
    >
      <svg className="h-full w-full" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          {motif === 'terracotta-geo' && (
            <pattern id={patternId} width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill={colourHex} />
              <path d="M0 20 L20 0 L40 20 L20 40 Z" fill="none" stroke={accentHex} strokeWidth="2.5" strokeOpacity="0.65" />
              <circle cx="20" cy="20" r="4" fill={accentHex} fillOpacity="0.45" />
              <path d="M0 0 H40 M0 40 H40 M0 0 V40 M40 0 V40" stroke="#000" strokeOpacity="0.12" strokeWidth="1" />
            </pattern>
          )}
          {motif === 'zellige-mosaic' && (
            <pattern id={patternId} width="30" height="30" patternUnits="userSpaceOnUse">
              <rect width="30" height="30" fill={colourHex} />
              <rect x="1" y="1" width="13" height="13" rx="1" fill={accentHex} fillOpacity="0.18" />
              <rect x="16" y="1" width="13" height="13" rx="1" fill="#ffffff" fillOpacity="0.12" />
              <rect x="1" y="16" width="13" height="13" rx="1" fill="#000000" fillOpacity="0.12" />
              <rect x="16" y="16" width="13" height="13" rx="1" fill={accentHex} fillOpacity="0.28" />
            </pattern>
          )}
          {motif === 'basalt-grid' && (
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <rect width="24" height="24" fill={colourHex} />
              <rect x="2" y="2" width="9" height="9" fill={accentHex} fillOpacity="0.24" />
              <rect x="13" y="13" width="9" height="9" fill="#ffffff" fillOpacity="0.1" />
              <path d="M0 12 H24 M12 0 V24" stroke="#000" strokeOpacity="0.2" strokeWidth="1" />
            </pattern>
          )}
        </defs>

        {(motif === 'terracotta-geo' || motif === 'zellige-mosaic' || motif === 'basalt-grid') && (
          <rect width="120" height="120" fill={`url(#${patternId})`} />
        )}

        {motif === 'marble-vein' && (
          <>
            <rect width="120" height="120" fill={colourHex} />
            <path d="M-10 25 Q30 15 55 45 T130 60" fill="none" stroke={accentHex} strokeWidth="2.5" strokeOpacity="0.45" />
            <path d="M-10 75 Q25 90 65 55 T130 95" fill="none" stroke={accentHex} strokeWidth="1.5" strokeOpacity="0.35" />
            <path d="M15 -10 Q40 40 25 85 T60 130" fill="none" stroke={accentHex} strokeWidth="1" strokeOpacity="0.28" />
          </>
        )}

        {motif === 'travertine-linear' && (
          <>
            <rect width="120" height="120" fill={colourHex} />
            {[12, 26, 42, 58, 72, 88, 104].map((y, idx) => (
              <line
                key={y}
                x1="0"
                y1={y}
                x2="120"
                y2={y + (idx % 2 === 0 ? 2 : -1.5)}
                stroke={accentHex}
                strokeWidth={idx % 3 === 0 ? 4 : 2}
                strokeOpacity={0.35 + (idx % 3) * 0.12}
              />
            ))}
          </>
        )}

        {motif === 'sandstone-wave' && (
          <>
            <rect width="120" height="120" fill={colourHex} />
            {[18, 42, 66, 90, 114].map((y) => (
              <path
                key={y}
                d={`M0 ${y} Q30 ${y - 10} 60 ${y} T120 ${y}`}
                fill="none"
                stroke={accentHex}
                strokeWidth="3"
                strokeOpacity="0.35"
              />
            ))}
          </>
        )}

        {motif === 'porcelain-speckle' && (
          <>
            <rect width="120" height="120" fill={colourHex} />
            {[
              [14, 22, 2.2], [38, 15, 1.5], [76, 28, 2.5], [102, 18, 1.8],
              [22, 54, 1.6], [58, 48, 2.8], [88, 62, 1.7], [110, 82, 2.2],
              [18, 92, 2.6], [46, 86, 1.8], [72, 98, 2.1], [94, 42, 1.4],
              [34, 108, 1.9], [64, 16, 1.4], [84, 78, 2.4], [12, 68, 1.5],
            ].map(([cx, cy, r], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} fill={accentHex} fillOpacity="0.45" />
            ))}
          </>
        )}

        {motif === 'slate-textured' && (
          <>
            <rect width="120" height="120" fill={colourHex} />
            <polygon points="0,0 75,0 45,55 0,40" fill={accentHex} fillOpacity="0.18" />
            <polygon points="75,0 120,0 120,70 45,55" fill="#000" fillOpacity="0.08" />
            <polygon points="0,40 45,55 60,120 0,120" fill="#fff" fillOpacity="0.1" />
            <polygon points="45,55 120,70 120,120 60,120" fill={accentHex} fillOpacity="0.22" />
          </>
        )}

        {/* Subtle glossy bevel highlight */}
        <rect x="0" y="0" width="120" height="120" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
      </svg>
    </div>
  );
};
