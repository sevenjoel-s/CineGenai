import React from 'react';

export const BrandLogo: React.FC<{ onClick?: () => void }> = ({ onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group cursor-pointer focus-visible:outline-none"
    >
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="cgGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00E6FF" />
            <stop offset="45%" stopColor="#0066FF" />
            <stop offset="80%" stopColor="#8A2BE2" />
            <stop offset="100%" stopColor="#FF2D9B" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="9" fill="#0D1338" stroke="url(#cgGrad)" strokeWidth="2" />
        <path
          d="M14 11.5L25.5 18L14 24.5V11.5Z"
          fill="url(#cgGrad)"
        />
        <circle cx="9.5" cy="12" r="1.4" fill="#00E6FF" />
        <circle cx="9.5" cy="18" r="1.4" fill="#8A2BE2" />
        <circle cx="9.5" cy="24" r="1.4" fill="#FF2D9B" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-white">
        CineGen <span className="bg-gradient-to-r from-[#00E6FF] via-[#8A2BE2] to-[#FF2D9B] bg-clip-text text-transparent">AI</span>
      </span>
    </button>
  );
};
