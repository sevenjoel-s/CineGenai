import React, { useState } from 'react';
import { Film } from 'lucide-react';

export const MediaImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#12183F] via-[#0B0F2D] to-[#1A1346] text-slate-400 p-4 text-center ${className}`}
      >
        <Film className="w-7 h-7 text-[#00E6FF]/60 mb-2" />
        <span className="text-xs text-slate-300 font-medium line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
