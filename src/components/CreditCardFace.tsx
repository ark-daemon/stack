import React from 'react';
import {
  resolveCreditCardArt,
  type CardMotif,
  type CardNetwork,
  type CreditCardArtSpec,
} from '../lib/creditCardArt';
import {Edit3} from './icons';

function formatOrdinal(day: number): string {
  const n = Math.round(day);
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

interface CreditCardFaceProps {
  name: string;
  issuer: string;
  artId?: string;
  last4?: string;
  customArtDataUrl?: string;
  /** Compact thumbnail mode for pickers or peeking stack strips */
  compact?: boolean;
  /** Enable interactive pointer tilt & specular foil sheen (desktop/fine pointer) */
  interactive?: boolean;
  /** 3D Flip state (front ↔ back) */
  flipped?: boolean;
  onToggleFlip?: () => void;
  /** Optional back-face details */
  backDetails?: {
    statementDay: number;
    dueDay: number;
    limitText: string;
    availableText: string;
    note?: string;
    onEdit?: () => void;
  };
  className?: string;
}

const CardMotifSvg: React.FC<{motif: CardMotif; accent: string; accent2: string; ink: 'light' | 'dark'}> = ({
  motif,
  accent,
  accent2,
  ink,
}) => {
  const lineOpacity = ink === 'dark' ? 0.22 : 0.26;
  switch (motif) {
    case 'amore-ribbon':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M-20 195 C 95 140, 210 215, 405 90 L 405 260 L -20 260 Z" fill={accent} fillOpacity="0.16" />
          <path d="M-10 218 C 120 155, 235 190, 405 52" fill="none" stroke={accent2} strokeWidth="2.2" strokeOpacity="0.45" />
          <path d="M40 245 C 170 170, 275 185, 410 78" fill="none" stroke={accent} strokeWidth="1.2" strokeOpacity="0.4" />
          <circle cx="318" cy="52" r="78" fill={accent} fillOpacity="0.09" />
        </svg>
      );
    case 'ub-chevron':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points="225,0 310,0 245,240 160,240" fill={accent} fillOpacity="0.92" />
          <polygon points="270,0 326,0 262,240 206,240" fill={accent2} fillOpacity="0.28" />
          <polygon points="188,0 216,0 152,240 124,240" fill={accent} fillOpacity="0.22" />
        </svg>
      );
    case 'bdo-wave':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 168 Q 110 112 220 162 T 380 126 L 380 240 L 0 240 Z" fill={accent} fillOpacity="0.18" />
          <path d="M0 184 Q 120 132 235 178 T 380 148" fill="none" stroke={accent} strokeWidth="3.5" strokeOpacity="0.72" />
          <path d="M0 194 Q 120 144 235 190 T 380 160" fill="none" stroke={accent2} strokeWidth="1.2" strokeOpacity="0.45" />
        </svg>
      );
    case 'amex-frame':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <rect x="10" y="10" width="360" height="220" rx="12" fill="none" stroke={accent} strokeWidth="1.5" strokeOpacity="0.55" />
          <rect x="16" y="16" width="348" height="208" rx="9" fill="none" stroke={accent} strokeWidth="0.75" strokeDasharray="3 3" strokeOpacity="0.45" />
          <circle cx="190" cy="120" r="64" fill="none" stroke={accent2} strokeWidth="1.2" strokeOpacity="0.22" />
          <circle cx="190" cy="120" r="46" fill="none" stroke={accent} strokeWidth="0.8" strokeOpacity="0.24" />
        </svg>
      );
    case 'metro-lattice':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <g stroke={accent} strokeWidth="0.9" strokeOpacity={lineOpacity} fill="none">
            <path d="M160 0 L280 120 L160 240 L40 120 Z" />
            <path d="M220 0 L340 120 L220 240 L100 120 Z" />
            <path d="M280 0 L400 120 L280 240 L160 120 Z" />
          </g>
          <polygon points="280,120 340,60 400,120 340,180" fill={accent2} fillOpacity="0.12" />
        </svg>
      );
    case 'rcbc-hexagon':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <g stroke={accent} strokeWidth="1.15" strokeOpacity="0.34" fill="none">
            <polygon points="268,36 298,53 298,87 268,104 238,87 238,53" />
            <polygon points="328,70 358,87 358,121 328,138 298,121 298,87" fill={accent} fillOpacity="0.08" />
            <polygon points="268,104 298,121 298,155 268,172 238,155 238,121" />
            <polygon points="208,70 238,87 238,121 208,138 178,121 178,87" strokeOpacity="0.2" />
            <polygon points="328,138 358,155 358,189 328,206 298,189 298,155" strokeOpacity="0.22" />
          </g>
        </svg>
      );
    case 'sb-wave':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M-20 140 C 70 80, 175 190, 270 115 C 325 70, 365 95, 405 60 L 405 250 L -20 250 Z" fill={accent} fillOpacity="0.16" />
          <path d="M-20 164 C 80 104, 185 210, 285 135 C 335 95, 370 115, 405 88" fill="none" stroke={accent} strokeWidth="2.5" strokeOpacity="0.58" />
          <path d="M-20 180 C 90 126, 195 224, 300 152 C 345 120, 375 134, 405 112" fill="none" stroke={accent2} strokeWidth="1.2" strokeOpacity="0.45" />
        </svg>
      );
    case 'maya-edge':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <rect x="0" y="0" width="6" height="240" fill={accent} />
          <circle cx="322" cy="118" r="92" fill={accent} fillOpacity="0.09" />
          <path d="M235 0 L380 145" stroke={accent2} strokeWidth="1" strokeOpacity="0.22" />
          <path d="M268 0 L380 112" stroke={accent} strokeWidth="1.5" strokeOpacity="0.35" />
        </svg>
      );
    case 'hsbc-prism':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points="210,120 275,55 340,120 275,185" fill={accent} fillOpacity="0.14" />
          <polygon points="275,55 340,120 340,55" fill={accent} fillOpacity="0.22" />
          <polygon points="275,185 340,120 340,185" fill={accent2} fillOpacity="0.16" />
        </svg>
      );
    case 'apple-titanium':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="apple-sheen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
              <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#A1A1AA" stopOpacity="0.18" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="380" height="240" fill="url(#apple-sheen)" />
        </svg>
      );
    case 'sapphire-prism':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points="0,0 185,0 115,240 0,240" fill={accent2} fillOpacity="0.1" />
          <polygon points="185,0 380,0 260,240 115,240" fill={accent} fillOpacity="0.12" />
          <polygon points="260,0 380,120 260,240" fill="#FFFFFF" fillOpacity="0.07" />
        </svg>
      );
    case 'atome-volt':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="315" cy="64" r="88" fill={accent} fillOpacity="0.1" />
          <path d="M225 240 L310 0 L345 0 L260 240 Z" fill={accent} fillOpacity="0.12" />
        </svg>
      );
    case 'ew-wing':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M165 240 Q 255 130 390 45 L 390 115 Q 290 170 230 240 Z" fill={accent} fillOpacity="0.2" />
          <path d="M195 240 Q 275 148 390 76" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.6" />
          <path d="M220 240 Q 295 168 390 108" fill="none" stroke={accent2} strokeWidth="1.2" strokeOpacity="0.4" />
        </svg>
      );
    case 'wise-mesh':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M230 0 L380 0 L380 240 L175 240 Z" fill={accent2} fillOpacity="0.32" />
          <path d="M255 0 L200 240" stroke={accent} strokeWidth="1.5" strokeOpacity="0.18" />
        </svg>
      );
    case 'platinum-arcs':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="330" cy="190" r="145" fill="none" stroke={accent} strokeWidth="1.4" strokeOpacity="0.22" />
          <circle cx="330" cy="190" r="110" fill="none" stroke={accent2} strokeWidth="1.1" strokeOpacity="0.35" />
          <circle cx="330" cy="190" r="75" fill="none" stroke={accent} strokeWidth="0.9" strokeOpacity="0.2" />
        </svg>
      );
    case 'gold-brushed':
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M-20 40 L400 185" stroke={accent} strokeWidth="1.5" strokeOpacity="0.24" />
          <path d="M-20 55 L400 200" stroke={accent2} strokeWidth="0.8" strokeOpacity="0.2" />
          <circle cx="335" cy="48" r="84" fill={accent} fillOpacity="0.1" />
        </svg>
      );
    case 'stakd-obsidian':
    default:
      return (
        <svg viewBox="0 0 380 240" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="325" cy="40" r="96" fill={accent} fillOpacity="0.18" />
          <circle cx="48" cy="215" r="80" fill={accent2} fillOpacity="0.09" />
          <path d="M-10 190 Q 170 115 390 155" fill="none" stroke={accent2} strokeWidth="1.2" strokeOpacity="0.25" />
        </svg>
      );
  }
};

const NetworkEmblem: React.FC<{network: CardNetwork; ink: 'light' | 'dark'; compact?: boolean}> = ({
  network,
  ink,
  compact,
}) => {
  const color = ink === 'dark' ? '#18181B' : '#FFFFFF';
  if (network === 'visa') {
    return (
      <span
        className={`font-black italic tracking-[-0.06em] leading-none select-none ${
          compact ? 'text-[13px]' : 'text-[20px] sm:text-[22px]'
        }`}
        style={{color}}
      >
        VISA
      </span>
    );
  }
  if (network === 'mastercard') {
    const r = compact ? 8 : 12;
    return (
      <svg
        width={r * 3.2}
        height={r * 2}
        viewBox="0 0 38 24"
        aria-label="Mastercard"
        className="shrink-0"
      >
        <circle cx="13" cy="12" r="10" fill="#EB001B" fillOpacity="0.92" />
        <circle cx="25" cy="12" r="10" fill="#F79E1B" fillOpacity="0.9" />
        <path
          d="M19 4.2 A10 10 0 0 1 19 19.8 A10 10 0 0 1 19 4.2 Z"
          fill="#FF5F00"
        />
      </svg>
    );
  }
  if (network === 'amex') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-[4px] border px-1.5 py-0.5 font-extrabold tracking-[0.06em] leading-none ${
          compact ? 'text-[8px]' : 'text-[10px]'
        }`}
        style={{
          color,
          borderColor: ink === 'dark' ? 'rgba(24,24,27,0.45)' : 'rgba(255,255,255,0.55)',
        }}
      >
        AMEX
      </span>
    );
  }
  if (network === 'jcb') {
    return (
      <span className="inline-flex items-center gap-[2px]" aria-label="JCB">
        <span className={`inline-flex items-center justify-center rounded-[3px] bg-[#0F4C81] font-bold text-white ${compact ? 'h-3.5 w-3 text-[7px]' : 'h-5 w-4 text-[9px]'}`}>J</span>
        <span className={`inline-flex items-center justify-center rounded-[3px] bg-[#C8102E] font-bold text-white ${compact ? 'h-3.5 w-3 text-[7px]' : 'h-5 w-4 text-[9px]'}`}>C</span>
        <span className={`inline-flex items-center justify-center rounded-[3px] bg-[#007A33] font-bold text-white ${compact ? 'h-3.5 w-3 text-[7px]' : 'h-5 w-4 text-[9px]'}`}>B</span>
      </span>
    );
  }
  return null;
};

const EmvChip: React.FC<{tone: CreditCardArtSpec['chipTone']; compact?: boolean}> = ({tone, compact}) => {
  const bg =
    tone === 'gold'
      ? 'linear-gradient(135deg, #F8E8B0 0%, #DFC06E 45%, #A68332 100%)'
      : tone === 'obsidian'
        ? 'linear-gradient(135deg, #52525B 0%, #27272A 50%, #18181B 100%)'
        : 'linear-gradient(135deg, #F4F4F5 0%, #D4D4D8 48%, #A1A1AA 100%)';
  const stroke = tone === 'obsidian' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.24)';

  return (
    <span
      aria-hidden="true"
      className={`relative inline-block overflow-hidden rounded-[6px] border border-white/30 shadow-inner ${
        compact ? 'h-4 w-5' : 'h-7 w-9 sm:h-[30px] sm:w-[40px]'
      }`}
      style={{background: bg}}
    >
      <svg viewBox="0 0 40 30" className="h-full w-full">
        <rect x="13" y="8" width="14" height="14" rx="2.5" fill="none" stroke={stroke} strokeWidth="1" />
        <line x1="0" y1="11" x2="13" y2="11" stroke={stroke} strokeWidth="1" />
        <line x1="0" y1="19" x2="13" y2="19" stroke={stroke} strokeWidth="1" />
        <line x1="27" y1="11" x2="40" y2="11" stroke={stroke} strokeWidth="1" />
        <line x1="27" y1="19" x2="40" y2="19" stroke={stroke} strokeWidth="1" />
        <line x1="20" y1="0" x2="20" y2="8" stroke={stroke} strokeWidth="1" />
        <line x1="20" y1="22" x2="20" y2="30" stroke={stroke} strokeWidth="1" />
      </svg>
    </span>
  );
};

const ContactlessWave: React.FC<{ink: 'light' | 'dark'; compact?: boolean}> = ({ink, compact}) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden="true"
    className={compact ? 'h-3 w-3' : 'h-4 w-4'}
    fill="none"
    stroke={ink === 'dark' ? 'rgba(24,24,27,0.48)' : 'rgba(255,255,255,0.62)'}
    strokeWidth="1.6"
    strokeLinecap="round"
  >
    <path d="M6.5 7.2a4.4 4.4 0 0 1 0 5.6" />
    <path d="M9.7 5.2a7.2 7.2 0 0 1 0 9.6" />
    <path d="M12.9 3.2a10 10 0 0 1 0 13.6" />
  </svg>
);

export const CreditCardFace: React.FC<CreditCardFaceProps> = ({
  name,
  issuer,
  artId,
  last4,
  customArtDataUrl,
  compact = false,
  interactive = false,
  flipped = false,
  onToggleFlip,
  backDetails,
  className = '',
}) => {
  const art = resolveCreditCardArt({artId, issuer, name});
  const isDarkInk = art.ink === 'dark';
  const cleanLast4 = (last4 || '').replace(/\D/g, '').slice(-4);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || flipped || e.pointerType !== 'mouse') return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const px = ((e.clientX - r.left) / r.width) * 100;
    const py = ((e.clientY - r.top) / r.height) * 100;
    const rx = ((py - 50) / 50) * -4.5;
    const ry = ((px - 50) / 50) * 5.5;
    el.style.transition = 'none';
    el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const sheen = el.querySelector<HTMLElement>('[data-cc-sheen]');
    if (sheen) {
      sheen.style.opacity = '1';
      sheen.style.background = `radial-gradient(260px circle at ${px.toFixed(1)}% ${py.toFixed(1)}%, rgba(255,255,255,0.26), transparent 64%)`;
    }
  };

  const resetTilt = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const el = e.currentTarget;
    el.style.transition = 'transform 220ms var(--ease-out)';
    el.style.transform = '';
    const sheen = el.querySelector<HTMLElement>('[data-cc-sheen]');
    if (sheen) sheen.style.opacity = '0';
  };

  const frontContent = customArtDataUrl ? (
    <div className="relative h-full w-full overflow-hidden rounded-[18px] bg-[#141418] shadow-[0_14px_34px_-12px_rgba(12,10,28,0.45)] ring-1 ring-inset ring-white/25">
      <img
        src={customArtDataUrl}
        alt={`${name || issuer || 'Credit card'} artwork`}
        className="h-full w-full object-cover select-none"
        draggable={false}
      />
      <span
        data-cc-sheen
        aria-hidden="true"
        style={{opacity: 0}}
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
      />
      {cleanLast4 && !compact && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent px-4 pb-3 pt-6 flex items-end justify-between">
          <span className="font-mono text-xs font-medium tracking-[0.22em] text-white/95 drop-shadow">
            •••• {cleanLast4}
          </span>
        </div>
      )}
    </div>
  ) : (
    <div
      className={`relative h-full w-full overflow-hidden rounded-[18px] select-none shadow-[0_14px_34px_-12px_rgba(12,10,28,0.45)] ${
        isDarkInk
          ? 'text-[#18181B] ring-1 ring-inset ring-black/15'
          : 'text-white ring-1 ring-inset ring-white/20'
      }`}
      style={{background: art.background}}
    >
      {/* Signature card artwork motif */}
      <CardMotifSvg motif={art.motif} accent={art.accent} accent2={art.accent2} ink={art.ink} />

      {/* Subtle brushed-metal top specular rim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[18px]"
        style={{
          boxShadow: isDarkInk
            ? 'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(0,0,0,0.08)'
            : 'inset 0 1px 0 rgba(255,255,255,0.32), inset 0 -1px 0 rgba(0,0,0,0.28)',
        }}
      />

      {/* Pointer specular foil sheen */}
      <span
        data-cc-sheen
        aria-hidden="true"
        style={{opacity: 0}}
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
      />

      {/* Card interior layout — pure Apple Wallet proportions, zero dashboard clutter */}
      <div
        className={`relative flex h-full flex-col justify-between ${
          compact ? 'p-2.5' : 'p-4 sm:p-5'
        }`}
      >
        {/* Top row: Bank Logo + Issuer / Tier */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {art.logoPath && (
              <span
                className={`shrink-0 overflow-hidden rounded-lg bg-white/95 p-0.5 shadow-sm ring-1 ring-black/10 ${
                  compact ? 'h-5 w-5' : 'h-7 w-7'
                }`}
              >
                <img
                  src={art.logoPath}
                  alt=""
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              </span>
            )}
            <div className="min-w-0">
              <p
                className={`truncate font-bold uppercase tracking-[0.14em] leading-none ${
                  compact ? 'text-[8px]' : 'text-[10px]'
                } ${isDarkInk ? 'text-[#18181B]/75' : 'text-white/80'}`}
              >
                {issuer || art.issuer}
              </p>
              {!compact && (
                <p
                  className={`mt-1 truncate text-[12px] sm:text-[13px] font-semibold leading-tight ${
                    isDarkInk ? 'text-[#18181B]' : 'text-white'
                  }`}
                >
                  {name || art.label}
                </p>
              )}
            </div>
          </div>

          {!compact && art.tier && (
            <span
              className={`shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                isDarkInk ? 'text-[#18181B]/60' : 'text-white/70'
              }`}
            >
              {art.tier}
            </span>
          )}
        </div>

        {/* Middle row: EMV Chip + Contactless NFC */}
        <div className="flex items-center gap-2">
          <EmvChip tone={art.chipTone} compact={compact} />
          <ContactlessWave ink={art.ink} compact={compact} />
        </div>

        {/* Bottom row: Last 4 digits + Network Emblem */}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            {cleanLast4 ? (
              <p
                className={`font-mono font-medium tracking-[0.22em] tabular-nums ${
                  compact ? 'text-[9px]' : 'text-[13px] sm:text-[14px]'
                } ${isDarkInk ? 'text-[#18181B]/85' : 'text-white/90'}`}
              >
                •••• {cleanLast4}
              </p>
            ) : (
              <p
                className={`truncate font-medium ${
                  compact ? 'text-[9px]' : 'text-[11px]'
                } ${isDarkInk ? 'text-[#18181B]/55' : 'text-white/60'}`}
              >
                {compact ? name || art.label : 'CREDIT'}
              </p>
            )}
          </div>
          <NetworkEmblem network={art.network} ink={art.ink} compact={compact} />
        </div>
      </div>
    </div>
  );

  // Non-flippable simple mode (for pickers / previews)
  if (!backDetails) {
    return (
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerUp={resetTilt}
        className={`aspect-[1.586/1] w-full motion-reduce:transform-none ${className}`}
      >
        {frontContent}
      </div>
    );
  }

  // Interactive 3D Flippable Card (Apple Wallet Front ↔ Back)
  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onPointerUp={resetTilt}
      style={{perspective: '1100px'}}
      className={`aspect-[1.586/1] w-full motion-reduce:transform-none ${className}`}
    >
      <div
        onClick={onToggleFlip}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={flipped ? `Flip ${name} to front` : `Flip ${name} to back for details`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleFlip?.();
          }
        }}
        className="relative h-full w-full cursor-pointer transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
        style={{
          transformStyle: 'preserve-3d',
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
      >
        {/* FRONT */}
        <div
          className="absolute inset-0"
          style={{backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden'}}
        >
          {frontContent}
        </div>

        {/* BACK — Matte dark physical card back with magstripe */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[18px] bg-gradient-to-br from-[#23222A] via-[#17171D] to-[#0E0E12] text-white shadow-[0_14px_34px_-12px_rgba(12,10,28,0.5)] ring-1 ring-inset ring-white/15"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
        >
          {/* Magnetic stripe */}
          <div className="mt-4 h-8 w-full bg-[#09090B] border-y border-white/[0.06]" />

          <div className="flex h-[calc(100%-3rem)] flex-col justify-between p-4">
            {/* Signature strip + statement cycle */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-[11px] text-white/80 truncate">
                {backDetails.note || `${issuer || art.issuer} · ${name}`}
              </div>
              {backDetails.onEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    backDetails.onEdit?.();
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 text-[11px] font-semibold text-white hover:bg-white/25 transition"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
              )}
            </div>

            {/* Key card metadata */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/50">Statement Day</p>
                <p className="font-semibold tabular-nums text-white">
                  Every {formatOrdinal(backDetails.statementDay)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/50">Due Day</p>
                <p className="font-semibold tabular-nums text-white">
                  Every {formatOrdinal(backDetails.dueDay)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/50">Credit Limit</p>
                <p className="font-semibold tabular-nums text-white">{backDetails.limitText}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-white/50">Available</p>
                <p className="font-semibold tabular-nums text-[#4ADEA8]">{backDetails.availableText}</p>
              </div>
            </div>

            <p className="text-[10px] text-white/45 text-right">Tap card to flip back</p>
          </div>
        </div>
      </div>
    </div>
  );
};
