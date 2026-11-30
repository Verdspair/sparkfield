import React, { useId } from 'react';
import {
  resolveRankTier,
  type ModeStandingSummary,
  type RankTierId,
} from '@pkg/contracts';
import { resolveEffectiveRankScore } from '../utils/antiFakeZero.js';
import './rankLadder.css';

export type RankEmblemTier = RankTierId | 'offline';

export interface RankEmblemSvgProps {
  readonly tierId?: RankEmblemTier | null;
  readonly size?: number;
  readonly className?: string;
}

export function RankEmblemSvg({
  tierId = 'iron',
  size = 28,
  className = '',
}: RankEmblemSvgProps): React.JSX.Element {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const tier: RankEmblemTier = tierId ?? 'iron';
  const cls = `sf-rank-emblem ${className}`.trim();
  const gradMain = `sf-rank-main-${uid}`;
  const gradCore = `sf-rank-core-${uid}`;

  switch (tier) {
    case 'iron':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8d96a5" />
              <stop offset="100%" stopColor="#3a414d" />
            </linearGradient>
          </defs>
          <polygon
            points="18,4 29,10.5 29,24.5 18,32 7,24.5 7,10.5"
            fill={`url(#${gradMain})`}
            stroke="#adb6c4"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="18,8 25,12.2 25,22.8 18,27.5 11,22.8 11,12.2"
            fill="#1f2530"
            fillOpacity="0.6"
            stroke="#7a8391"
            strokeWidth="0.9"
          />
          <path d="M18 9.5V26.5" stroke="#c7d0dc" strokeWidth="1.35" strokeLinecap="round" />
          <polygon points="18,13.5 21.2,18 18,22.5 14.8,18" fill="#9ba5b4" stroke="#dce3ed" strokeWidth="0.9" />
        </svg>
      );

    case 'bronze':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#cf9465" />
              <stop offset="100%" stopColor="#653f25" />
            </linearGradient>
          </defs>
          <path
            d="M18 4L29.5 9.5L27.5 23.5L18 32L8.5 23.5L6.5 9.5L18 4Z"
            fill={`url(#${gradMain})`}
            stroke="#e2b48c"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M11 13L18 19.5L25 13"
            stroke="#f3d2b3"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polygon points="18,10.5 21.5,15.5 18,24 14.5,15.5" fill="#eec7a3" fillOpacity="0.82" />
        </svg>
      );

    case 'silver':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="5" y1="4" x2="31" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#dbe6f2" />
              <stop offset="100%" stopColor="#5d6f85" />
            </linearGradient>
          </defs>
          <path
            d="M18 3.5L24 8L30.5 9.5L28 23.5L18 32.5L8 23.5L5.5 9.5L12 8L18 3.5Z"
            fill={`url(#${gradMain})`}
            stroke="#eef4fb"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <path
            d="M18 7.5L25.5 12.5L23.8 22L18 27.5L12.2 22L10.5 12.5L18 7.5Z"
            fill="#1d2838"
            fillOpacity="0.58"
            stroke="#cbd9e8"
            strokeWidth="0.9"
          />
          <polygon points="18,10.5 21.5,17.5 18,24.5 14.5,17.5" fill="#f4f8fc" />
        </svg>
      );

    case 'gold':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="5" y1="3" x2="31" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f5de9c" />
              <stop offset="55%" stopColor="#d4ae5e" />
              <stop offset="100%" stopColor="#8b6826" />
            </linearGradient>
          </defs>
          <path
            d="M18 3L22.5 8L31 8.5L28.5 18L30 24.5L18 33L6 24.5L7.5 18L5 8.5L13.5 8L18 3Z"
            fill={`url(#${gradMain})`}
            stroke="#fbe9ba"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <polygon
            points="18,9.5 24,15 22,24 18,28 14,24 12,15"
            fill="#241c10"
            fillOpacity="0.52"
            stroke="#f5dfb0"
            strokeWidth="0.9"
          />
          <polygon points="18,12 21.5,18 18,24.5 14.5,18" fill="#fff3cf" />
        </svg>
      );

    case 'platinum':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#94eae3" />
              <stop offset="55%" stopColor="#4aa6a0" />
              <stop offset="100%" stopColor="#235458" />
            </linearGradient>
          </defs>
          <path
            d="M18 3L23.5 10L32 10.5L27.5 20L29 26.5L18 33L7 26.5L8.5 20L4 10.5L12.5 10L18 3Z"
            fill={`url(#${gradMain})`}
            stroke="#c1f6f1"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="18,8.5 24.5,17.5 18,28 11.5,17.5"
            fill="#102930"
            fillOpacity="0.56"
            stroke="#9eece5"
            strokeWidth="0.95"
          />
          <polygon points="18,11.5 21.5,17.5 18,23.5 14.5,17.5" fill="#e6fcf9" />
        </svg>
      );

    case 'emerald':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="5" y1="3" x2="31" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#72e4b0" />
              <stop offset="55%" stopColor="#35a975" />
              <stop offset="100%" stopColor="#18593d" />
            </linearGradient>
          </defs>
          <path
            d="M18 3L24 9L31.5 8L29.5 20.5L18 33L6.5 20.5L4.5 8L12 9L18 3Z"
            fill={`url(#${gradMain})`}
            stroke="#a4f4cf"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="18,8.5 25,13.5 23.5,23 18,28 12.5,23 11,13.5"
            fill="#0d2a1f"
            fillOpacity="0.58"
            stroke="#8de8be"
            strokeWidth="0.9"
          />
          <polygon points="18,11.5 21.8,15.5 21.8,20.5 18,24.5 14.2,20.5 14.2,15.5" fill="#d9fcee" />
        </svg>
      );

    case 'diamond':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#b0d1ff" />
              <stop offset="55%" stopColor="#5a94e4" />
              <stop offset="100%" stopColor="#274e91" />
            </linearGradient>
            <linearGradient id={gradCore} x1="12" y1="10" x2="24" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f2f8ff" />
              <stop offset="100%" stopColor="#8cc0ff" />
            </linearGradient>
          </defs>
          <path
            d="M18 2.5L23.5 9L32.5 9.5L29 19.5L31 25L18 33.5L5 25L7 19.5L3.5 9.5L12.5 9L18 2.5Z"
            fill={`url(#${gradMain})`}
            stroke="#d7e8ff"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="18,7.5 26,17.5 18,28.5 10,17.5"
            fill="#122346"
            fillOpacity="0.56"
            stroke="#b6d6ff"
            strokeWidth="0.95"
          />
          <polygon points="18,10.5 22.8,17.5 18,25 13.2,17.5" fill={`url(#${gradCore})`} />
        </svg>
      );

    case 'master':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#d3b5ff" />
              <stop offset="52%" stopColor="#9567d8" />
              <stop offset="100%" stopColor="#482b7d" />
            </linearGradient>
          </defs>
          <path
            d="M18 3L21.5 9.5L29 5.5L32.5 14L28.5 22.5L18 33.5L7.5 22.5L3.5 14L7 5.5L14.5 9.5L18 3Z"
            fill={`url(#${gradMain})`}
            stroke="#e9d8ff"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M11 13.5L18 9L25 13.5L23 23.5L18 28.5L13 23.5L11 13.5Z"
            fill="#1a1133"
            fillOpacity="0.6"
            stroke="#f0d99e"
            strokeWidth="0.95"
          />
          <path d="M18 12L21.2 18L18 24.5L14.8 18L18 12Z" fill="#f7efff" />
        </svg>
      );

    case 'grandmaster':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f49ca7" />
              <stop offset="52%" stopColor="#c74e5e" />
              <stop offset="100%" stopColor="#66202c" />
            </linearGradient>
          </defs>
          <path
            d="M18 2.5L22.5 8.5L31 5L33 14.5L28 24L18 33.5L8 24L3 14.5L5 5L13.5 8.5L18 2.5Z"
            fill={`url(#${gradMain})`}
            stroke="#f2d39c"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <polygon
            points="18,8.5 25.5,14 23.5,24 18,29 12.5,24 10.5,14"
            fill="#280d14"
            fillOpacity="0.62"
            stroke="#f2d39c"
            strokeWidth="1"
          />
          <polygon points="18,11.5 21.8,18 18,24.8 14.2,18" fill="#ffe3e7" />
        </svg>
      );

    case 'challenger':
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradMain} x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fff1c4" />
              <stop offset="48%" stopColor="#e8c36c" />
              <stop offset="100%" stopColor="#946e26" />
            </linearGradient>
            <linearGradient id={gradCore} x1="12" y1="10" x2="24" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#65b2f8" />
              <stop offset="100%" stopColor="#1e4687" />
            </linearGradient>
          </defs>
          <path
            d="M18 2L22 8.5L28.5 4.5L33.5 13L29.5 22L24 27L18 34L12 27L6.5 22L2.5 13L7.5 4.5L14 8.5L18 2Z"
            fill={`url(#${gradMain})`}
            stroke="#fff6dc"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <polygon
            points="18,8.5 25.5,14 23.5,23.5 18,29 12.5,23.5 10.5,14"
            fill={`url(#${gradCore})`}
            stroke="#f9e6b2"
            strokeWidth="1"
          />
          <path
            d="M18 11.5L19.8 16.2L24.5 18L19.8 19.8L18 24.5L16.2 19.8L11.5 18L16.2 16.2L18 11.5Z"
            fill="#fff9e6"
          />
        </svg>
      );

    case 'offline':
    default:
      return (
        <svg className={cls} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <polygon
            points="18,4.5 28.5,10.5 28.5,24.5 18,31.5 7.5,24.5 7.5,10.5"
            fill="#152036"
            fillOpacity="0.82"
            stroke="#60718d"
            strokeWidth="1.25"
            strokeDasharray="3.2 2.2"
            strokeLinejoin="round"
          />
          <polygon
            points="18,11 22.8,18 18,25 13.2,18"
            fill="#283854"
            stroke="#8a9cb8"
            strokeWidth="1"
          />
          <circle cx="18" cy="18" r="1.8" fill="#9fb0c7" />
        </svg>
      );
  }
}

export interface RankBadgeButtonProps {
  readonly standing: ModeStandingSummary | null | undefined;
  readonly onClick?: () => void;
  readonly compact?: boolean;
  readonly loading?: boolean;
  readonly offline?: boolean;
  readonly className?: string;
  readonly testId?: string;
  readonly ariaLabel?: string;
}

export function RankBadgeButton({
  standing,
  onClick,
  compact = false,
  loading = false,
  offline = false,
  className = '',
  testId = 'rank-badge-button',
  ariaLabel,
}: RankBadgeButtonProps): React.JSX.Element {
  const isOffline = offline;
  const score = loading || isOffline ? null : resolveEffectiveRankScore(standing);
  const resolved = score !== null ? resolveRankTier(score) : null;
  const tierId: RankEmblemTier = loading ? 'iron' : resolved ? resolved.tierId : 'offline';
  const defaultAriaLabel = loading
    ? '加载中'
    : isOffline
      ? '离线'
      : `${resolved!.displayLabel} ${score}`;

  return (
    <button
      type="button"
      className={`sf-rank-badge-btn ${compact ? 'sf-rank-badge-btn--compact' : ''} ${className}`.trim()}
      onClick={onClick}
      data-testid={testId}
      data-tier-id={tierId}
      aria-label={ariaLabel ?? defaultAriaLabel}
    >
      <RankEmblemSvg tierId={tierId} size={compact ? 22 : 28} />
      {loading ? (
        <span className="stat-skeleton" style={{ width: compact ? 70 : 92, height: 14 }} aria-label="加载中" />
      ) : isOffline ? (
        <span className="sf-rank-badge-btn__tier sf-rank-badge-btn__tier--muted">离线</span>
      ) : (
        <>
          <span className="sf-rank-badge-btn__tier">{resolved!.displayLabel}</span>
          <span className="sf-rank-badge-btn__score">{score}</span>
        </>
      )}
      <span className="sf-rank-badge-btn__arrow" aria-hidden="true">
        <svg width={compact ? 12 : 14} height={compact ? 12 : 14} viewBox="0 0 16 16" fill="none">
          <path
            d="M6 3.5L10.5 8L6 12.5"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
