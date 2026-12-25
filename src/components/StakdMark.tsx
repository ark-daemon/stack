import React from 'react';
import stakdPuppyIcon from '../assets/brand/stakd-puppy-icon.webp';

export type StakdMarkMood = 'default' | 'privacy' | 'offline';

export const StakdMark: React.FC<{
  className?: string;
  mood?: StakdMarkMood;
}> = ({className = 'h-8 w-8', mood = 'default'}) => (
  <span className={`relative inline-flex shrink-0 select-none ${className}`} aria-hidden="true">
    <img
      src={stakdPuppyIcon}
      alt=""
      width={64}
      height={64}
      decoding="async"
      draggable={false}
      className={`h-full w-full rounded-[26%] object-cover ring-1 ring-inset ring-[#141224]/[0.08] dark:ring-white/[0.14] transition-transform duration-200 ${
        mood === 'offline' ? 'opacity-85 saturate-75' : ''
      }`}
    />
    {mood === 'privacy' && (
      <svg
        viewBox="0 0 32 32"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]"
      >
        {/* Cool minimalist dark sunglasses across the puppy's eyes */}
        <rect x="6.5" y="13" width="8.2" height="5.2" rx="2.2" fill="#181626" />
        <rect x="17.3" y="13" width="8.2" height="5.2" rx="2.2" fill="#181626" />
        <path d="M14.7 15.1H17.3" stroke="#181626" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.5 14.6L10.3 14.6" stroke="#C4B5FD" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
        <path d="M19.3 14.6L21.1 14.6" stroke="#C4B5FD" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
      </svg>
    )}
    {mood === 'offline' && (
      <span className="pointer-events-none absolute -top-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#3A3B44] px-0.5 text-[8px] font-bold leading-none text-[#E8E6FF] ring-1.5 ring-white dark:ring-[#141417]">
        z
      </span>
    )}
  </span>
);

export const VelaMark = StakdMark;
