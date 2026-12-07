import React from 'react';
import stakdPuppyIcon from '../assets/brand/stakd-puppy-icon.webp';

export const StakdMark: React.FC<{className?: string}> = ({className = 'h-8 w-8'}) => (
  <img
    src={stakdPuppyIcon}
    alt=""
    width={64}
    height={64}
    decoding="async"
    aria-hidden="true"
    draggable={false}
    className={`rounded-[26%] object-cover ring-1 ring-inset ring-[#141224]/[0.08] dark:ring-white/[0.14] select-none ${className}`}
  />
);

export const VelaMark = StakdMark;
