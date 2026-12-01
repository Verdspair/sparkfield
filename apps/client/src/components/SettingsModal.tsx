import React, { useEffect, useMemo, useState } from 'react';
import type { ArenaThemeId, CoursePackManifest, TacticianId } from '@pkg/contracts';
import { useDescriptionMode } from '@pkg/learning-ui';
import { httpClient } from '../api/httpClient.js';
import { STARTER_COURSE_PACKS } from '../content/starterPacks.js';
import {
  TACTICIAN_CATALOG,
  bakePortraitNow,
  getArenaPreviewUrl,
} from '../stage/index.js';
import {
  getSharedWebAudioEngine,
  type AudioSettings,
} from '../audio/WebAudioEngine.js';
import { DEFAULT_GRAPHICS_SETTINGS } from '../stage/graphicsSettings.js';
import {
  useAppStore,
  type SettingsTab,
  type ShopDockPosition,
} from '../store/appStore.js';
import { GameUiIcon } from './GameUiIcons.js';
import { ARENA_THEME_OPTIONS } from './PersistentStageCanvas.js';
import { TacticianPortrait } from './UnitPortrait.js';

const SETTINGS_SCOPED_CSS = `
.sf-set-shell {
  width: min(860px, calc(100vw - 24px - var(--sf-safe-left, 0px) - var(--sf-safe-right, 0px)));
  height: min(604px, calc(100dvh - 24px - var(--sf-safe-top, 0px) - var(--sf-safe-bottom, 0px)));
  border-radius: var(--sf-radius-modal, 10px);
  border: 1px solid rgba(216, 194, 148, 0.24);
  background: linear-gradient(180deg, rgba(16, 25, 44, 0.95) 0%, rgba(11, 18, 33, 0.97) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 250, 236, 0.1), 0 24px 60px rgba(3, 7, 16, 0.68);
  backdrop-filter: blur(18px);
}

.sf-set-header {
  height: 54px;
  padding: 0 22px;
  border-bottom: 1px solid rgba(216, 194, 148, 0.13);
  background: rgba(15, 23, 40, 0.72);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.sf-set-header__title {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--accent-gold, #dec592);
}

.sf-set-header__title h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-primary, #f2f5fa);
}

.sf-set-close {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  border: 1px solid rgba(216, 194, 148, 0.14);
  background: rgba(18, 28, 48, 0.64);
  color: var(--text-secondary, #c2cde0);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-close:hover {
    border-color: rgba(216, 194, 148, 0.42);
    color: var(--gold-light, #f2e1bc);
    background: rgba(216, 194, 148, 0.1);
  }
}

.sf-set-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 152px minmax(0, 1fr);
}

.sf-set-nav {
  padding: 16px 10px;
  border-right: 1px solid rgba(216, 194, 148, 0.12);
  background: rgba(9, 15, 28, 0.48);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sf-set-nav__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: #9cb0cc;
  font-family: var(--font-sans);
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-nav__item:hover {
    background: rgba(255, 255, 255, 0.045);
    color: var(--text-primary, #f2f5fa);
  }
}

.sf-set-nav__item--active {
  background: rgba(216, 194, 148, 0.11);
  border-color: rgba(216, 194, 148, 0.28);
  color: var(--gold-light, #f2e1bc);
  font-weight: 600;
}

.sf-set-nav__item--active::before {
  content: "";
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 2.5px;
  border-radius: 0 3px 3px 0;
  background: var(--accent-gold, #dec592);
}

.sf-set-panel {
  padding: 24px 28px;
  overflow-y: auto;
  min-height: 0;
}

.sf-set-stack {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.sf-set-group {
  display: flex;
  flex-direction: column;
}

.sf-set-group__label {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--text-muted, #93a3bd);
}

.sf-set-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 52px;
  padding: 12px 0;
  border-bottom: 1px solid rgba(216, 194, 148, 0.1);
}

.sf-set-row--plain {
  border-bottom: 0;
}

.sf-set-row--last {
  border-bottom: 0;
}

.sf-set-row__title {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary, #f2f5fa);
  white-space: nowrap;
}

.sf-set-row__meta {
  font-size: 13px;
  color: var(--text-secondary, #c2cde0);
  font-variant-numeric: tabular-nums;
}

.sf-set-seg {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  gap: 2px;
  border-radius: 6px;
  border: 1px solid rgba(216, 194, 148, 0.16);
  background: rgba(9, 15, 28, 0.72);
}

.sf-set-seg__btn {
  min-width: 60px;
  height: 30px;
  padding: 0 14px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary, #c2cde0);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-seg__btn:hover:not(:disabled) {
    color: var(--text-primary, #f2f5fa);
    background: rgba(255, 255, 255, 0.04);
  }
}

.sf-set-seg__btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.sf-set-seg__btn--active {
  background: rgba(216, 194, 148, 0.16);
  border-color: rgba(216, 194, 148, 0.44);
  color: var(--gold-light, #f2e1bc);
  font-weight: 600;
}

.sf-set-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 42px;
  height: 24px;
  padding: 3px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(9, 15, 28, 0.84);
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.sf-set-switch--on {
  border-color: rgba(222, 197, 146, 0.62);
  background: rgba(222, 197, 146, 0.24);
}

.sf-set-switch__thumb {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: #8899b3;
  transform: translateX(0);
  transition: transform 160ms var(--ease-out-quart, cubic-bezier(0.22, 1, 0.36, 1)), background-color 160ms ease;
}

.sf-set-switch--on .sf-set-switch__thumb {
  transform: translateX(18px);
  background: var(--gold-light, #f2e1bc);
}

.sf-set-diagram-wrap {
  margin: 10px 0 6px;
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid rgba(216, 194, 148, 0.14);
  background: rgba(8, 13, 25, 0.72);
}

.sf-set-diagram-svg {
  width: 100%;
  height: auto;
  display: block;
}

.sf-set-slider-row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) 46px;
  align-items: center;
  gap: 16px;
  min-height: 50px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(216, 194, 148, 0.1);
}

.sf-set-slider-row:last-child {
  border-bottom: 0;
}

.sf-set-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 4px;
  margin: 0;
  border-radius: 5px;
  outline: none;
  cursor: pointer;
}

.sf-set-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: var(--gold-light, #f2e1bc);
  border: 1px solid rgba(23, 30, 43, 0.85);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  cursor: pointer;
  transition: transform 120ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-range::-webkit-slider-thumb:hover {
    transform: scale(1.1);
  }
}

.sf-set-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: var(--gold-light, #f2e1bc);
  border: 1px solid rgba(23, 30, 43, 0.85);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  cursor: pointer;
}

.sf-set-slider-pct {
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary, #c2cde0);
  text-align: right;
}

.sf-set-arena-card {
  padding: 8px;
  border-radius: 8px;
  border: 1px solid rgba(216, 194, 148, 0.16);
  background: rgba(15, 24, 42, 0.72);
  color: var(--text-primary, #f2f5fa);
  font-family: var(--font-sans);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transition: border-color 150ms ease, transform 150ms var(--ease-out-quart, ease), background-color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-arena-card:hover {
    border-color: rgba(216, 194, 148, 0.48);
    transform: translate3d(0, -1px, 0);
  }
}

.sf-set-arena-card--active {
  border-color: rgba(222, 197, 146, 0.72);
  background: rgba(24, 36, 62, 0.86);
}

.sf-set-arena-card__thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.sf-set-arena-card--active .sf-set-arena-card__thumb {
  border-color: rgba(222, 197, 146, 0.42);
}

.sf-set-arena-card__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-set-arena-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(14, 22, 38, 0.82);
  border: 1px solid rgba(222, 197, 146, 0.56);
  color: var(--gold-light, #f2e1bc);
  font-size: 11px;
  font-weight: 600;
  backdrop-filter: blur(6px);
}

.sf-set-arena-name {
  padding: 0 2px 2px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #f2f5fa);
}

.sf-set-arena-card--active .sf-set-arena-name {
  color: var(--gold-light, #f2e1bc);
}

.sf-set-tactician-card {
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid rgba(216, 194, 148, 0.16);
  background: rgba(15, 24, 42, 0.72);
  color: var(--text-primary, #f2f5fa);
  font-family: var(--font-sans);
  text-align: left;
  display: flex;
  align-items: center;
  gap: 11px;
  cursor: pointer;
  transition: border-color 150ms ease, transform 150ms var(--ease-out-quart, ease), background-color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-tactician-card:hover:not(:disabled) {
    border-color: rgba(216, 194, 148, 0.48);
    transform: translate3d(0, -1px, 0);
  }
}

.sf-set-tactician-card--active {
  border-color: rgba(222, 197, 146, 0.72);
  background: rgba(24, 36, 62, 0.86);
}

.sf-set-tactician-card .sf-tactician-portrait--md {
  width: 50px;
  height: 50px;
  border-radius: 6px;
  border-color: rgba(216, 194, 148, 0.34);
}

.sf-set-tactician-card--active .sf-tactician-portrait--md {
  border-color: rgba(222, 197, 146, 0.74);
}

.sf-set-tactician-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.sf-set-tactician-info strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, #f2f5fa);
  white-space: nowrap;
}

.sf-set-tactician-card--active .sf-set-tactician-info strong {
  color: var(--gold-light, #f2e1bc);
}

.sf-set-tactician-tag {
  padding: 1.5px 6px;
  border-radius: 5px;
  background: rgba(222, 197, 146, 0.14);
  border: 1px solid rgba(222, 197, 146, 0.42);
  color: var(--gold-light, #f2e1bc);
  font-size: 11px;
  font-weight: 600;
}

.sf-set-tactician-muted {
  font-size: 11.5px;
  color: var(--text-muted, #93a3bd);
}

.sf-set-select-row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding: 10px 0;
}

.sf-set-actions-end {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 12px;
}

.sf-set-danger-btn {
  border-color: rgba(224, 122, 134, 0.36);
  background: rgba(48, 24, 34, 0.42);
  color: #eab5bc;
  box-shadow: none;
}

@media (hover: hover) and (pointer: fine) {
  .sf-set-danger-btn:hover:not(:disabled) {
    border-color: rgba(224, 122, 134, 0.68);
    background: rgba(184, 72, 88, 0.22);
    color: #ffe4e8;
    box-shadow: none;
  }
}

.sf-set-seg__btn:focus-visible,
.sf-set-switch:focus-visible,
.sf-set-nav__item:focus-visible,
.sf-set-close:focus-visible,
.sf-set-arena-card:focus-visible,
.sf-set-tactician-card:focus-visible {
  outline: 2px solid var(--accent-gold, #dec592);
  outline-offset: 2px;
}

.sf-set-panel {
  -webkit-overflow-scrolling: touch;
}

.sf-set-nav::-webkit-scrollbar {
  display: none;
}

html[data-input-mode="touch"] .sf-set-range {
  height: 6px;
  touch-action: none;
}

html[data-input-mode="touch"] .sf-set-range::-webkit-slider-thumb {
  width: 26px;
  height: 26px;
  border-radius: 7px;
}

html[data-input-mode="touch"] .sf-set-range::-moz-range-thumb {
  width: 26px;
  height: 26px;
  border-radius: 7px;
}

html[data-input-mode="touch"] .sf-set-close {
  width: 40px;
  height: 40px;
}

html[data-input-mode="touch"] .sf-set-nav__item {
  min-height: 40px;
}

html[data-input-mode="touch"] .sf-set-seg__btn {
  min-height: 38px;
}

html[data-input-mode="touch"] .sf-set-switch {
  width: 48px;
  height: 28px;
}

html[data-input-mode="touch"] .sf-set-switch__thumb {
  width: 20px;
  height: 20px;
}

html[data-input-mode="touch"] .sf-set-switch--on .sf-set-switch__thumb {
  transform: translateX(20px);
}

@media (pointer: coarse) {
  .sf-set-range {
    height: 6px;
    touch-action: none;
  }

  .sf-set-range::-webkit-slider-thumb {
    width: 26px;
    height: 26px;
    border-radius: 7px;
  }

  .sf-set-range::-moz-range-thumb {
    width: 26px;
    height: 26px;
    border-radius: 7px;
  }
}

html[data-viewport-tier="phone"] .sf-set-shell {
  width: calc(100vw - 16px - var(--sf-safe-left, 0px) - var(--sf-safe-right, 0px));
  height: calc(100dvh - 16px - var(--sf-safe-top, 0px) - var(--sf-safe-bottom, 0px));
}

html[data-viewport-tier="phone"] .sf-set-header {
  height: 44px;
  padding: 0 14px;
}

html[data-viewport-tier="phone"] .sf-set-body {
  grid-template-columns: 1fr;
  grid-template-rows: auto minmax(0, 1fr);
}

html[data-viewport-tier="phone"] .sf-set-nav {
  flex-direction: row;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  padding: 8px 10px;
  gap: 4px;
  border-right: 0;
  border-bottom: 1px solid rgba(216, 194, 148, 0.14);
}

html[data-viewport-tier="phone"] .sf-set-nav__item {
  flex: 0 0 auto;
  width: auto;
  height: 36px;
  padding: 0 11px;
  gap: 6px;
  font-size: 12.5px;
  white-space: nowrap;
  scroll-snap-align: start;
}

html[data-viewport-tier="phone"] .sf-set-nav__item--active::before {
  left: 10px;
  right: 10px;
  top: auto;
  bottom: 0;
  width: auto;
  height: 2px;
  border-radius: 2px 2px 0 0;
}

html[data-viewport-tier="phone"] .sf-set-panel {
  padding: 12px 14px 16px;
}

html[data-viewport-tier="phone"] .sf-set-stack {
  gap: 14px;
}

html[data-viewport-tier="phone"] .sf-set-row {
  flex-wrap: wrap;
  gap: 8px 12px;
  min-height: 44px;
  padding: 9px 0;
}

html[data-viewport-tier="phone"] .sf-set-slider-row {
  grid-template-columns: 96px minmax(0, 1fr) 40px;
  gap: 10px;
  min-height: 46px;
}

html[data-viewport-tier="phone"] .sf-set-select-row {
  grid-template-columns: 60px minmax(0, 1fr);
  gap: 10px;
}

@media (max-width: 980px), (max-height: 540px) {
  .sf-set-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }

  .sf-set-nav {
    flex-direction: row;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    scroll-snap-type: x proximity;
    padding: 8px 12px;
    gap: 4px;
    border-right: 0;
    border-bottom: 1px solid rgba(216, 194, 148, 0.14);
  }

  .sf-set-nav__item {
    flex: 0 0 auto;
    width: auto;
    white-space: nowrap;
    scroll-snap-align: start;
  }

  .sf-set-nav__item--active::before {
    left: 10px;
    right: 10px;
    top: auto;
    bottom: 0;
    width: auto;
    height: 2px;
    border-radius: 2px 2px 0 0;
  }

  .sf-set-panel {
    padding: 16px;
  }
}

html[data-viewport-tier="ultrawide"] .sf-set-shell {
  width: min(920px, 68vw);
  height: min(650px, 82dvh);
}
`;

const SETTINGS_TABS: readonly {
  id: SettingsTab;
  label: string;
}[] = [
  { id: 'match', label: '对局' },
  { id: 'display', label: '画面' },
  { id: 'audio', label: '声音' },
  { id: 'cosmetics', label: '装扮' },
  { id: 'learning', label: '学习' },
  { id: 'account', label: '账号' },
];

const ARENA_ACCENT_BY_ID: Readonly<Record<ArenaThemeId, string>> = {
  orbital_elevator_port: '#222d40',
  mercury_dyson_forge: '#312a29',
  event_horizon_observatory: '#292638',
};

function readInitialArenaPreviews(): Record<ArenaThemeId, string> {
  return {
    orbital_elevator_port: getArenaPreviewUrl('orbital_elevator_port', { size: 256 }),
    mercury_dyson_forge: getArenaPreviewUrl('mercury_dyson_forge', { size: 256 }),
    event_horizon_observatory: getArenaPreviewUrl('event_horizon_observatory', { size: 256 }),
  };
}

function TabIconSvg({ id }: { readonly id: SettingsTab }): React.JSX.Element {
  switch (id) {
    case 'match':
      return <GameUiIcon name="coin" size={15} />;
    case 'display':
      return (
        <svg width="15" height="15" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <rect
            x="2.2"
            y="3.1"
            width="13.6"
            height="9.4"
            rx="1.8"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path d="M6.4 15.1H11.6M9 12.5V15.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'audio':
      return <AudioGlyphSvg kind="master" />;
    case 'cosmetics':
      return <GameUiIcon name="wardrobe" size={15} />;
    case 'learning':
      return <GameUiIcon name="spark" size={15} />;
    case 'account':
      return (
        <svg width="15" height="15" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <circle
            cx="9"
            cy="6.1"
            r="2.65"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M3.7 14.8C4.3 12.1 6.35 10.6 9 10.6C11.65 10.6 13.7 12.1 14.3 14.8"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function AudioGlyphSvg({
  kind,
  muted = false,
}: {
  readonly kind: 'master' | 'bgm' | 'sfx';
  readonly muted?: boolean;
}): React.JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      {kind === 'master' ? (
        <>
          <path
            d="M3.2 7.1H6.2L10.3 3.7V14.3L6.2 10.9H3.2V7.1Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {muted ? (
            <path
              d="M12.6 6.8L15.6 11.2M15.6 6.8L12.6 11.2"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ) : (
            <>
              <path d="M12.4 6.6C13.3 7.4 13.8 8.2 13.8 9C13.8 9.8 13.3 10.6 12.4 11.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M14.3 4.8C15.6 6 16.3 7.4 16.3 9C16.3 10.6 15.6 12 14.3 13.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </>
          )}
        </>
      ) : null}
      {kind === 'bgm' ? (
        <>
          <path
            d="M7 13.2V4.8L14.5 3.4V11.8"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="5.2" cy="13.4" r="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.35" />
          <circle cx="12.7" cy="12" r="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.35" />
        </>
      ) : null}
      {kind === 'sfx' ? (
        <path
          d="M9 2.2L10.9 6.8L15.8 9L10.9 11.2L9 15.8L7.1 11.2L2.2 9L7.1 6.8Z"
          fill="currentColor"
          fillOpacity="0.2"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}

function ShopLayoutDiagramSvg({
  position,
}: {
  readonly position: ShopDockPosition;
}): React.JSX.Element {
  const isBottom = position === 'bottom';
  const boardY = isBottom ? 24 : 62;
  const benchY = isBottom ? 94 : 132;
  const shopY = isBottom ? 118 : 22;

  return (
    <div className="sf-set-diagram-wrap" data-testid="shop-layout-diagram" data-position={position}>
      <svg
        className="sf-set-diagram-svg"
        viewBox="0 0 440 160"
        role="img"
        aria-label={isBottom ? '商店位于底部' : '商店位于顶部'}
      >
        <rect x="1" y="1" width="438" height="158" rx="6" fill="#0b111d" stroke="rgba(148,163,184,0.16)" />

        <rect x="164" y="8" width="112" height="7" rx="3" fill="rgba(148,163,184,0.16)" />

        {[0, 1, 2].map((idx) => (
          <rect
            key={idx}
            x="14"
            y={30 + idx * 18}
            width="32"
            height="11"
            rx="3"
            fill="rgba(148,163,184,0.12)"
          />
        ))}

        {[0, 1, 2, 3].map((idx) => (
          <rect
            key={idx}
            x="394"
            y={28 + idx * 17}
            width="32"
            height="11"
            rx="3"
            fill="rgba(148,163,184,0.12)"
          />
        ))}

        <g>
          <polygon
            points={`114,${boardY} 326,${boardY} 348,${boardY + 62} 92,${boardY + 62}`}
            fill="#151f32"
            stroke="rgba(148,163,184,0.34)"
            strokeWidth="1.1"
          />
          <line
            x1="104"
            y1={boardY + 31}
            x2="336"
            y2={boardY + 31}
            stroke="rgba(148,163,184,0.18)"
            strokeDasharray="4 4"
          />
          <text
            x="220"
            y={boardY + 35}
            textAnchor="middle"
            fill="#9db0ca"
            fontSize="10"
            fontWeight="600"
          >
            棋盘
          </text>
        </g>

        <g>
          <rect
            x="94"
            y={benchY}
            width="252"
            height="15"
            rx="4"
            fill="rgba(148,163,184,0.08)"
            stroke="rgba(148,163,184,0.28)"
            strokeWidth="1"
          />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
            <rect
              key={slot}
              x={101 + slot * 26.8}
              y={benchY + 3.5}
              width="21"
              height="8"
              rx="2"
              fill="rgba(148,163,184,0.22)"
            />
          ))}
        </g>

        <g>
          <rect
            x="78"
            y={shopY}
            width="284"
            height="32"
            rx="6"
            fill="rgba(222, 197, 146, 0.14)"
            stroke="#dec592"
            strokeWidth="1.35"
          />
          <rect x="86" y={shopY + 6} width="32" height="20" rx="3" fill="rgba(222, 197, 146, 0.24)" />
          {[0, 1, 2, 3, 4].map((card) => (
            <rect
              key={card}
              x={124 + card * 46}
              y={shopY + 5.5}
              width="42"
              height="21"
              rx="4"
              fill="rgba(14, 22, 38, 0.88)"
              stroke="rgba(222, 197, 146, 0.44)"
              strokeWidth="0.9"
            />
          ))}
          <text
            x="239"
            y={shopY + 19.5}
            textAnchor="middle"
            fill="#f2e1bc"
            fontSize="10"
            fontWeight="600"
          >
            商店
          </text>
        </g>
      </svg>
    </div>
  );
}

function SettingSwitch({
  checked,
  label,
  testId,
  onToggle,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly testId: string;
  readonly onToggle: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      className={`sf-set-switch ${checked ? 'sf-set-switch--on' : ''}`.trim()}
      onClick={onToggle}
    >
      <span className="sf-set-switch__thumb" aria-hidden="true" />
    </button>
  );
}

export function SettingsModal(): React.JSX.Element | null {
  const store = useAppStore();
  const {
    settingsModalOpen,
    settingsInitialTab,
    closeSettings,
    shopDockPosition,
    setShopDockPosition,
    preferredTacticianId,
    setPreferredTacticianId,
    arenaTheme,
    setArenaThemeLive,
    getStageEngine,
    profile,
    authMode,
    audioBus,
    patchUserProfile,
    updateSelfRoomPrefs,
    lobbyState,
    inActiveMatch,
    isOfflineSandboxMatch,
    exitMatchToLobby,
    openOnboarding,
    logout,
    pushToast,
    setActiveTab,
    closeRedemption,
    setViewingPrepRoom,
  } = store;

  const audioEngine = store.audioEngine ?? getSharedWebAudioEngine();
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => audioEngine.getSettings());
  const graphicsSettings = store.graphicsSettings ?? DEFAULT_GRAPHICS_SETTINGS;
  const updateGraphicsSettings = store.updateGraphicsSettings ?? (() => {});

  const [tab, setTab] = useState<SettingsTab>(settingsInitialTab);
  const [packs, setPacks] = useState<readonly CoursePackManifest[]>(() =>
    STARTER_COURSE_PACKS.map((p) => p.manifest),
  );
  const [englishNode, setEnglishNode] = useState<string>(
    profile?.learningStartSelections?.english ??
      STARTER_COURSE_PACKS[0]!.manifest.knowledgeGraph[0]!.nodeId,
  );
  const [mathNode, setMathNode] = useState<string>(
    profile?.learningStartSelections?.math ??
      STARTER_COURSE_PACKS[1]!.manifest.knowledgeGraph[0]!.nodeId,
  );
  const [savingLearning, setSavingLearning] = useState<boolean>(false);
  const [learningSaveError, setLearningSaveError] = useState<string | null>(null);
  const [savingDisplay, setSavingDisplay] = useState<boolean>(false);
  const [savingTacticianId, setSavingTacticianId] = useState<TacticianId | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState<string>(profile?.nickname ?? '');
  const [savingNickname, setSavingNickname] = useState<boolean>(false);
  const [arenaPreviews, setArenaPreviews] = useState<Record<ArenaThemeId, string>>(readInitialArenaPreviews);
  const { mode: descMode, setMode: setDescMode } = useDescriptionMode();

  const isOffline = authMode === 'offline_practice';
  const isStaff = profile?.role === 'admin' || profile?.role === 'editor';
  const isFullscreen = Boolean(profile?.displaySettings?.fullscreen);

  useEffect(() => {
    setAudioSettings(audioEngine.getSettings());
    return audioEngine.subscribe(setAudioSettings);
  }, [audioEngine]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    setTab(settingsInitialTab);
    setNicknameDraft(profile?.nickname ?? '');
    setLearningSaveError(null);
    const engDefault = STARTER_COURSE_PACKS[0]!.manifest.knowledgeGraph[0]!.nodeId;
    const mathDefault = STARTER_COURSE_PACKS[1]!.manifest.knowledgeGraph[0]!.nodeId;
    setEnglishNode(
      lobbyState.selfPrefs?.learningStartSelections?.english ??
        profile?.learningStartSelections?.english ??
        engDefault,
    );
    setMathNode(
      lobbyState.selfPrefs?.learningStartSelections?.math ??
        profile?.learningStartSelections?.math ??
        mathDefault,
    );

    if (authMode === 'authenticated') {
      void httpClient
        .getCoursePacks()
        .then((rows) => {
          if (rows.length > 0) setPacks(rows.map((r) => r.manifest));
        })
        .catch(() => undefined);
    }
  }, [
    authMode,
    lobbyState.selfPrefs?.learningStartSelections?.english,
    lobbyState.selfPrefs?.learningStartSelections?.math,
    profile?.learningStartSelections?.english,
    profile?.learningStartSelections?.math,
    profile?.nickname,
    settingsInitialTab,
    settingsModalOpen,
  ]);

  useEffect(() => {
    if (!settingsModalOpen || tab !== 'cosmetics') return;
    const current = readInitialArenaPreviews();
    setArenaPreviews(current);
    const renderer = getStageEngine()?.getRenderer() ?? null;
    if (!renderer) return;

    const pending = ARENA_THEME_OPTIONS.filter((opt) =>
      current[opt.id].startsWith('data:image/svg'),
    );
    if (pending.length === 0) return;

    let cancelled = false;
    let rafId = 0;
    let idx = 0;

    const bakeNext = () => {
      if (cancelled || idx >= pending.length) return;
      const opt = pending[idx]!;
      idx += 1;
      const baked = bakePortraitNow('arena', opt.id, { size: 256, renderer });
      if (!cancelled && baked) {
        setArenaPreviews((prev) =>
          prev[opt.id] === baked ? prev : { ...prev, [opt.id]: baked },
        );
      }
      if (!cancelled && idx < pending.length) {
        rafId = window.requestAnimationFrame(bakeNext);
      }
    };

    rafId = window.requestAnimationFrame(bakeNext);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [getStageEngine, settingsModalOpen, tab]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeSettings, settingsModalOpen]);

  const englishManifest = useMemo(
    () =>
      packs.find((m) => m.subject === 'english') ??
      STARTER_COURSE_PACKS[0]!.manifest,
    [packs],
  );
  const mathManifest = useMemo(
    () =>
      packs.find((m) => m.subject === 'math') ??
      STARTER_COURSE_PACKS[1]!.manifest,
    [packs],
  );

  if (!settingsModalOpen) return null;

  const handleToggleDisplayMode = async (fullscreen: boolean) => {
    if (savingDisplay) return;
    if (isFullscreen !== fullscreen) {
      audioBus.emit('onUiFeedback', { kind: 'toggle' });
    }
    setSavingDisplay(true);
    try {
      await patchUserProfile({
        displaySettings: { fullscreen, orientation: 'landscape' },
      });
      pushToast(fullscreen ? '已切换至全屏横屏' : '已切换至窗口横屏', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '显示模式切换失败', 'warning');
    } finally {
      setSavingDisplay(false);
    }
  };

  const handleSelectTactician = async (id: TacticianId) => {
    if (savingTacticianId || id === preferredTacticianId) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setSavingTacticianId(id);
    try {
      await setPreferredTacticianId(id);
      const chosen = TACTICIAN_CATALOG.find((item) => item.id === id);
      pushToast(`已切换领航员：${chosen?.name ?? id}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '领航员切换失败', 'error');
    } finally {
      setSavingTacticianId(null);
    }
  };

  const handleSaveLearningStart = async () => {
    if (savingLearning) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setSavingLearning(true);
    setLearningSaveError(null);
    const selections = {
      english: englishNode,
      math: mathNode,
    };
    try {
      if (authMode === 'authenticated' && lobbyState.prepRoom?.status === 'idle') {
        await updateSelfRoomPrefs({ learningStartSelections: selections });
      } else {
        await patchUserProfile({ learningStartSelections: selections });
      }
      pushToast('学习起始章节已保存', 'success');
    } catch {
      const msg = '保存失败，请检查连接后重试。';
      setLearningSaveError(msg);
      pushToast(msg, 'error');
    } finally {
      setSavingLearning(false);
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nicknameDraft.trim();
    if (!trimmed || savingNickname) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setSavingNickname(true);
    try {
      await patchUserProfile({ nickname: trimmed });
      pushToast('昵称已更新', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '更新昵称失败', 'error');
    } finally {
      setSavingNickname(false);
    }
  };

  const handleJumpWorkbench = () => {
    closeSettings();
    closeRedemption();
    setViewingPrepRoom(false);
    setActiveTab('profile');
  };

  const handleLogout = () => {
    closeSettings();
    void logout();
  };

  const soundEnabled = !audioSettings.muted;

  return (
    <div
      className="blc-modal-backdrop sf-settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="系统设置"
      data-testid="settings-modal"
      onClick={closeSettings}
    >
      <style>{SETTINGS_SCOPED_CSS}</style>
      <div
        className="ui-metal-frame sf-settings-shell sf-set-shell"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sf-set-header">
          <div className="sf-set-header__title">
            <GameUiIcon name="gear" size={16} />
            <h2>设置</h2>
          </div>
          <button
            type="button"
            className="sf-set-close"
            aria-label="关闭设置"
            onClick={closeSettings}
            data-testid="settings-close-btn"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="sf-set-body">
          <nav className="sf-set-nav" aria-label="设置分类">
            {SETTINGS_TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sf-set-nav__item ${active ? 'sf-set-nav__item--active' : ''}`.trim()}
                  onClick={() => {
                    if (tab !== item.id) {
                      audioBus.emit('onUiFeedback', { kind: 'click' });
                      setTab(item.id);
                    }
                  }}
                  data-testid={`settings-tab-${item.id}`}
                >
                  <TabIconSvg id={item.id} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <section className="sf-set-panel">
            {tab === 'match' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group">
                  <div className="sf-set-row sf-set-row--plain">
                    <span className="sf-set-row__title">商店位置</span>
                    <div className="sf-set-seg" role="radiogroup" aria-label="英雄商店位置">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={shopDockPosition === 'bottom'}
                        className={`sf-set-seg__btn ${shopDockPosition === 'bottom' ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => setShopDockPosition('bottom')}
                        data-testid="shop-dock-bottom-btn"
                      >
                        底部
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={shopDockPosition === 'top'}
                        className={`sf-set-seg__btn ${shopDockPosition === 'top' ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => setShopDockPosition('top')}
                        data-testid="shop-dock-top-btn"
                      >
                        顶部
                      </button>
                    </div>
                  </div>

                  <ShopLayoutDiagramSvg position={shopDockPosition} />

                  <div
                    className={`sf-set-row ${inActiveMatch && isOfflineSandboxMatch ? '' : 'sf-set-row--last'}`.trim()}
                    data-testid="desc-mode-settings-card"
                  >
                    <span className="sf-set-row__title">说明模式</span>
                    <div className="sf-set-seg" role="group" aria-label="描述展示模式">
                      <button
                        type="button"
                        aria-pressed={descMode === 'compact'}
                        className={`sf-set-seg__btn ${descMode === 'compact' ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => {
                          if (descMode !== 'compact') {
                            audioBus.emit('onUiFeedback', { kind: 'toggle' });
                            setDescMode('compact');
                          }
                        }}
                        data-testid="desc-mode-compact-btn"
                      >
                        简洁
                      </button>
                      <button
                        type="button"
                        aria-pressed={descMode === 'detailed'}
                        className={`sf-set-seg__btn ${descMode === 'detailed' ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => {
                          if (descMode !== 'detailed') {
                            audioBus.emit('onUiFeedback', { kind: 'toggle' });
                            setDescMode('detailed');
                          }
                        }}
                        data-testid="desc-mode-detailed-btn"
                      >
                        详细
                      </button>
                    </div>
                  </div>

                  {inActiveMatch && isOfflineSandboxMatch ? (
                    <div className="sf-set-row sf-set-row--last">
                      <span className="sf-set-row__title">离线练习</span>
                      <button
                        type="button"
                        className="blc-btn blc-btn--sm sf-set-danger-btn"
                        onClick={() => {
                          closeSettings();
                          exitMatchToLobby();
                        }}
                        data-testid="quit-offline-match-btn"
                      >
                        退出当前练习
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {tab === 'display' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group" data-testid="graphics-settings-card">
                  <div className="sf-set-row">
                    <span className="sf-set-row__title">显示模式</span>
                    <div className="sf-set-seg" role="group" aria-label="显示模式">
                      <button
                        type="button"
                        aria-pressed={!isFullscreen}
                        disabled={savingDisplay}
                        className={`sf-set-seg__btn ${!isFullscreen ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => void handleToggleDisplayMode(false)}
                        data-testid="display-landscape-window-btn"
                      >
                        窗口
                      </button>
                      <button
                        type="button"
                        aria-pressed={isFullscreen}
                        disabled={savingDisplay}
                        className={`sf-set-seg__btn ${isFullscreen ? 'sf-set-seg__btn--active' : ''}`.trim()}
                        onClick={() => void handleToggleDisplayMode(true)}
                        data-testid="display-landscape-fullscreen-btn"
                      >
                        全屏
                      </button>
                    </div>
                  </div>

                  <div className="sf-set-row">
                    <span className="sf-set-row__title">渲染画质</span>
                    <div className="sf-set-seg" role="group" aria-label="渲染画质">
                      {(
                        [
                          { id: 'performance', label: '流畅' },
                          { id: 'balanced', label: '均衡' },
                          { id: 'cinema', label: '电影' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={graphicsSettings.qualityPreset === opt.id}
                          className={`sf-set-seg__btn ${graphicsSettings.qualityPreset === opt.id ? 'sf-set-seg__btn--active' : ''}`.trim()}
                          data-testid={`graphics-quality-${opt.id}-btn`}
                          onClick={() => {
                            audioBus.emit('onUiFeedback', { kind: 'toggle' });
                            updateGraphicsSettings({ qualityPreset: opt.id });
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sf-set-row">
                    <span className="sf-set-row__title">棋子描边</span>
                    <div className="sf-set-seg" role="group" aria-label="棋子描边">
                      {(
                        [
                          { id: 'off', label: '关闭' },
                          { id: 'subtle', label: '细腻' },
                          { id: 'standard', label: '标准' },
                          { id: 'strong', label: '清晰' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={graphicsSettings.outlineLevel === opt.id}
                          className={`sf-set-seg__btn ${graphicsSettings.outlineLevel === opt.id ? 'sf-set-seg__btn--active' : ''}`.trim()}
                          data-testid={`graphics-outline-${opt.id}-btn`}
                          onClick={() => {
                            audioBus.emit('onUiFeedback', { kind: 'toggle' });
                            updateGraphicsSettings({ outlineLevel: opt.id });
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sf-set-row sf-set-row--last">
                    <span className="sf-set-row__title">舞台泛光</span>
                    <SettingSwitch
                      checked={graphicsSettings.bloomEnabled}
                      label="舞台泛光"
                      testId="graphics-bloom-toggle"
                      onToggle={() => {
                        audioBus.emit('onUiFeedback', { kind: 'toggle' });
                        updateGraphicsSettings({ bloomEnabled: !graphicsSettings.bloomEnabled });
                      }}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'audio' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group" data-testid="audio-settings-card">
                  <div className="sf-set-row">
                    <span className="sf-set-row__title">
                      <span style={{ color: 'var(--accent-gold, #dec592)', display: 'inline-flex' }}>
                        <AudioGlyphSvg kind="master" muted={!soundEnabled} />
                      </span>
                      <span>开启声音</span>
                    </span>
                    <SettingSwitch
                      checked={soundEnabled}
                      label="开启声音"
                      testId="audio-mute-switch"
                      onToggle={() => {
                        const nextMuted = !audioSettings.muted;
                        audioEngine.updateSettings({ muted: nextMuted });
                        if (!nextMuted) audioEngine.playPreviewSfx();
                      }}
                    />
                  </div>

                  <div
                    style={{
                      opacity: soundEnabled ? 1 : 0.44,
                      transition: 'opacity 150ms ease',
                    }}
                  >
                    {(
                      [
                        {
                          key: 'masterVolume' as const,
                          kind: 'master' as const,
                          label: '主音量',
                          testId: 'audio-master-slider',
                          value: audioSettings.masterVolume,
                        },
                        {
                          key: 'bgmVolume' as const,
                          kind: 'bgm' as const,
                          label: '背景音乐',
                          testId: 'audio-bgm-slider',
                          value: audioSettings.bgmVolume,
                        },
                        {
                          key: 'sfxVolume' as const,
                          kind: 'sfx' as const,
                          label: '交互音效',
                          testId: 'audio-sfx-slider',
                          value: audioSettings.sfxVolume,
                        },
                      ] as const
                    ).map((track) => {
                      const pct = Math.round(track.value * 100);
                      return (
                        <label key={track.key} className="sf-set-slider-row">
                          <span className="sf-set-row__title">
                            <span style={{ color: 'var(--accent-gold, #dec592)', display: 'inline-flex' }}>
                              <AudioGlyphSvg kind={track.kind} muted={track.kind === 'master' && !soundEnabled} />
                            </span>
                            <span>{track.label}</span>
                          </span>

                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={pct}
                            aria-label={track.label}
                            data-testid={track.testId}
                            className="sf-set-range"
                            style={{
                              background: `linear-gradient(90deg, var(--accent-gold, #dec592) ${pct}%, rgba(148, 163, 184, 0.22) ${pct}%)`,
                            }}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value) / 100;
                              audioEngine.updateSettings({ [track.key]: nextVal });
                              if (track.key === 'sfxVolume') {
                                audioEngine.playPreviewSfx();
                              }
                            }}
                          />

                          <span className="sf-set-slider-pct">{pct}%</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'cosmetics' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group">
                  <p className="sf-set-group__label">竞技场舞台</p>
                  <div className="sf-settings-arena-grid">
                    {ARENA_THEME_OPTIONS.map((opt) => {
                      const active = arenaTheme === opt.id;
                      const previewUrl = arenaPreviews[opt.id] ?? getArenaPreviewUrl(opt.id, { size: 256 });
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`sf-set-arena-card ${active ? 'sf-set-arena-card--active' : ''}`.trim()}
                          onClick={() => {
                            if (arenaTheme !== opt.id) {
                              audioBus.emit('onUiFeedback', { kind: 'click' });
                            }
                            void setArenaThemeLive(opt.id);
                          }}
                          data-testid={`settings-arena-${opt.id}`}
                        >
                          <div
                            className="sf-set-arena-card__thumb"
                            style={{ background: ARENA_ACCENT_BY_ID[opt.id] }}
                          >
                            <img src={previewUrl} alt={opt.name} draggable={false} />
                            {active ? <span className="sf-set-arena-badge">使用中</span> : null}
                          </div>
                          <span className="sf-set-arena-name">{opt.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sf-set-group">
                  <p className="sf-set-group__label">小小领航员</p>
                  <div className="sf-settings-tactician-grid">
                    {TACTICIAN_CATALOG.map((item) => {
                      const active = preferredTacticianId === item.id;
                      const busy = savingTacticianId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={Boolean(savingTacticianId)}
                          className={`sf-set-tactician-card ${active ? 'sf-set-tactician-card--active' : ''}`.trim()}
                          onClick={() => void handleSelectTactician(item.id)}
                          data-testid={`settings-tactician-${item.id}`}
                        >
                          <TacticianPortrait
                            tacticianId={item.id}
                            size="md"
                            alt={item.name}
                          />
                          <div className="sf-set-tactician-info">
                            <strong>{item.name}</strong>
                            {busy ? (
                              <span className="sf-set-tactician-muted">切换中…</span>
                            ) : active ? (
                              <span className="sf-set-tactician-tag">出战中</span>
                            ) : (
                              <span className="sf-set-tactician-muted">点击出战</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'learning' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group" data-testid="learning-start-selector">
                  <p className="sf-set-group__label">起始章节</p>

                  <label className="sf-set-select-row">
                    <span className="sf-set-row__title">英语</span>
                    <select
                      className="blc-select"
                      value={englishNode}
                      onChange={(e) => setEnglishNode(e.target.value)}
                      data-testid="settings-english-start-select"
                    >
                      {englishManifest.knowledgeGraph.map((node, idx) => (
                        <option key={node.nodeId} value={node.nodeId}>
                          第 {idx + 1} 节 · {node.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sf-set-select-row">
                    <span className="sf-set-row__title">数学</span>
                    <select
                      className="blc-select"
                      value={mathNode}
                      onChange={(e) => setMathNode(e.target.value)}
                      data-testid="settings-math-start-select"
                    >
                      {mathManifest.knowledgeGraph.map((node, idx) => (
                        <option key={node.nodeId} value={node.nodeId}>
                          第 {idx + 1} 节 · {node.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="sf-set-actions-end">
                    <button
                      type="button"
                      className="blc-btn blc-btn--primary blc-btn--sm"
                      disabled={savingLearning}
                      onClick={() => void handleSaveLearningStart()}
                      data-testid="save-learning-start-btn"
                    >
                      {savingLearning ? '保存中…' : '保存章节'}
                    </button>
                  </div>

                  {learningSaveError ? (
                    <div
                      className="blc-alert blc-alert--error"
                      role="alert"
                      style={{ marginTop: 10 }}
                      data-testid="learning-start-save-error"
                    >
                      {learningSaveError}
                    </div>
                  ) : null}
                </div>

                <div
                  className="sf-set-row sf-set-row--last"
                  style={{ borderTop: '1px solid rgba(216, 194, 148, 0.1)', paddingTop: 18 }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span className="sf-set-row__title">新手引导</span>
                    {inActiveMatch ? (
                      <span className="sf-set-tactician-muted">对局结束后可用</span>
                    ) : null}
                  </div>
                  <div className="sf-settings-inline-actions">
                    <button
                      type="button"
                      className="blc-btn blc-btn--ghost blc-btn--sm"
                      disabled={inActiveMatch}
                      onClick={() => {
                        closeSettings();
                        openOnboarding('cards');
                      }}
                      data-testid="replay-onboarding-choice-btn"
                    >
                      图文速览
                    </button>
                    <button
                      type="button"
                      className="blc-btn blc-btn--metal blc-btn--sm"
                      disabled={inActiveMatch}
                      onClick={() => {
                        closeSettings();
                        openOnboarding('micro_match');
                      }}
                      data-testid="replay-micro-scenario-btn"
                    >
                      90秒体验
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'account' ? (
              <div className="sf-set-stack">
                <div className="sf-set-group">
                  <div className="sf-set-row">
                    <span className="sf-set-row__title">当前账号</span>
                    <span className="sf-set-row__meta">
                      {isOffline ? '离线练习' : profile?.username ?? '—'}
                    </span>
                  </div>

                  <form
                    className={`sf-set-row ${isStaff ? '' : 'sf-set-row--last'}`.trim()}
                    onSubmit={(e) => void handleSaveNickname(e)}
                  >
                    <span className="sf-set-row__title">昵称</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 'min(340px, 68%)' }}>
                      <input
                        type="text"
                        className="blc-input"
                        style={{ minHeight: 38 }}
                        maxLength={24}
                        required
                        aria-label="昵称"
                        disabled={savingNickname}
                        value={nicknameDraft}
                        onChange={(e) => setNicknameDraft(e.target.value)}
                        data-testid="settings-nickname-input"
                      />
                      <button
                        type="submit"
                        className="blc-btn blc-btn--primary blc-btn--sm"
                        style={{ flexShrink: 0 }}
                        disabled={savingNickname || !nicknameDraft.trim()}
                        data-testid="settings-save-nickname-btn"
                      >
                        {savingNickname ? '保存中…' : '保存'}
                      </button>
                    </div>
                  </form>

                  {isStaff ? (
                    <div className="sf-set-row">
                      <span className="sf-set-row__title">
                        <span>题库管理</span>
                        <span className="sf-set-tactician-muted">
                          {profile?.role === 'admin' ? '管理员' : '编辑'}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="blc-btn blc-btn--metal blc-btn--sm"
                        disabled={inActiveMatch}
                        onClick={handleJumpWorkbench}
                        data-testid="settings-goto-workbench-btn"
                      >
                        题库管理
                      </button>
                    </div>
                  ) : null}

                  <div className="sf-set-row sf-set-row--last" style={{ paddingTop: 18 }}>
                    <span className="sf-set-row__title">账号会话</span>
                    <button
                      type="button"
                      className="blc-btn blc-btn--sm sf-set-danger-btn"
                      onClick={handleLogout}
                      data-testid="explicit-logout-btn"
                    >
                      退出登录
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
