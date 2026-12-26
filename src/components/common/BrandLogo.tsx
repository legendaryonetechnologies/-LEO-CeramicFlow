import React, { useState } from 'react';
import { cn } from '../../utils/format';

interface BrandLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
  className?: string;
}

export const OFFICIAL_LOGO_URL = 'https://www.legendaryone.in/logo.png';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  darkSurface = true,
  className,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border overflow-hidden shadow-sm',
          darkSurface
            ? 'bg-white/95 border-white/20'
            : 'bg-white border-[var(--border-subtle)]'
        )}
      >
        {!imgFailed ? (
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Legendary One logo"
            className="h-7 w-7 object-contain"
            onError={() => setImgFailed(true)}
            loading="eager"
          />
        ) : (
          <span className="font-display text-xs font-extrabold tracking-tight text-[#14213d]">
            LEO
          </span>
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'font-display text-[15px] font-bold tracking-tight truncate',
              darkSurface ? 'text-white' : 'text-[var(--text-primary)]'
            )}
          >
            LEO CeramicFlow
          </div>
          <div
            className={cn(
              'text-[10.5px] font-medium tracking-wide uppercase truncate',
              darkSurface ? 'text-[#d6765d]' : 'text-[#c2593f]'
            )}
          >
            Factory Ops • Demo
          </div>
        </div>
      )}
    </div>
  );
};
