export const LEARNING_UI_STYLE_ID = 'pkg-learning-ui-styles';

export const LEARNING_UI_CSS = `
@keyframes lui-step-enter {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes lui-panel-reveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.lui-paper-shell {
  --lui-shell-bg: var(--sf-surface-elevated, #141b28);
  --lui-header-bg: #121826;
  --lui-footer-bg: #121826;
  --lui-body-bg: #101622;
  --lui-card-bg: #1a2333;
  --lui-card-elevated: #1e283a;
  --lui-scaffold-bg: #161f2e;
  --lui-scaffold-head-bg: #192334;
  --lui-card-muted: #141c2b;
  --lui-card-border: rgba(180, 198, 226, 0.14);
  --lui-card-gold-border: rgba(212, 191, 146, 0.24);
  --lui-ink-primary: var(--text-primary, #f2f5fa);
  --lui-ink-secondary: #9aa8bf;
  --lui-ink-muted: #7e8da6;
  --lui-heading-ink: #edf2f8;
  --lui-gold-hi: #e8d8b5;
  --lui-gold-base: #d4bf92;
  --lui-gold-deep: #9c865b;
  --lui-azure-hi: #9bc4dc;
  --lui-azure: #6ea8c9;
  --lui-azure-deep: #4c82a3;
  --lui-emerald: #6fa98a;
  --lui-emerald-bg: rgba(111, 169, 138, 0.1);
  --lui-emerald-ink: #d4e8dc;
  --lui-warn: #cfa564;
  --lui-warn-bg: rgba(207, 165, 100, 0.11);
  --lui-warn-ink: #ebdab9;
  --lui-err: #c97c78;
  --lui-err-bg: rgba(201, 124, 120, 0.1);
  --lui-err-ink: #efd1cf;
  --lui-code-bg: #121a28;
  --lui-quote-bg: #162030;
  --lui-katex-bg: #131b29;
  --lui-option-bg: #1a2333;
  --lui-option-hover-bg: #202b3e;
  --lui-option-sel-bg: #222d40;
  --lui-option-diamond-bg: #141b28;
  --lui-option-diamond-border: rgba(180, 198, 226, 0.24);
  --lui-option-diamond-ink: #cfd9e8;
  --lui-input-bg: #131b29;
  --lui-subtle-pill-bg: rgba(110, 168, 201, 0.1);
  --lui-subtle-pill-ink: #9bc4dc;
  --lui-subtle-pill-border: rgba(110, 168, 201, 0.22);
  --lui-ref-bg: #182132;
  --lui-ref-ink: #d4bf92;
  --lui-ref-border: rgba(180, 198, 226, 0.18);
  --lui-match-stroke: #d4bf92;
  --lui-match-node: #6ea8c9;
  --lui-ease: cubic-bezier(0.22, 1, 0.36, 1);

  position: relative;
  box-sizing: border-box;
  background: var(--lui-shell-bg);
  color: var(--lui-ink-primary);
  border: 1px solid rgba(180, 198, 226, 0.14);
  box-shadow: 0 16px 40px rgba(6, 10, 18, 0.42);
  border-radius: 12px;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  line-height: 1.8;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.lui-paper-shell--cosmos {
  --lui-shell-bg: #141b28;
  --lui-header-bg: #121826;
  --lui-footer-bg: #121826;
  --lui-body-bg: #101622;
  --lui-card-bg: #1a2333;
  --lui-ink-primary: #e5ebf4;
  --lui-ink-secondary: #9aa8bf;
  --lui-ink-muted: #7e8da6;
  --lui-heading-ink: #edf2f8;
}

.lui-paper-shell--parchment {
  --lui-shell-bg: #e5decb;
  --lui-header-bg: #dfd7c3;
  --lui-footer-bg: #dfd7c3;
  border-color: rgba(122, 97, 54, 0.24);
}

.lui-paper-shell--parchment .lui-header,
.lui-paper-shell--parchment .lui-footer {
  border-color: rgba(122, 97, 54, 0.2);
}

.lui-paper-shell--parchment .lui-stage-title,
.lui-paper-shell--parchment .lui-step-pill--active {
  color: #1f2836;
}

.lui-paper-shell--parchment .lui-step-pill,
.lui-paper-shell--parchment .lui-question-progress,
.lui-paper-shell--parchment .lui-difficulty-tag {
  color: #546072;
}

.lui-paper-shell--parchment .lui-step-pill--done {
  color: #344052;
}

.lui-paper-shell--parchment .lui-difficulty-tag {
  background: rgba(122, 97, 54, 0.1);
  border-color: rgba(122, 97, 54, 0.22);
}

.lui-paper-shell--parchment .lui-clock-box {
  background: #ede7d8;
  border-color: rgba(122, 97, 54, 0.28);
}

.lui-paper-shell--parchment .lui-clock-time {
  color: #2b3545;
}

.lui-paper-shell--parchment .lui-btn--ghost {
  background: rgba(122, 97, 54, 0.08);
  border-color: rgba(122, 97, 54, 0.3);
  color: #4b3a1d;
}

.lui-paper-shell--parchment .lui-btn--ghost:hover:not(:disabled) {
  background: rgba(122, 97, 54, 0.16);
  color: #2b2110;
}

.lui-paper-shell--parchment .lui-body {
  --lui-body-bg: #eae4d6;
  --lui-card-bg: #f4efe4;
  --lui-card-elevated: #f8f4ea;
  --lui-scaffold-bg: #efe9dc;
  --lui-scaffold-head-bg: #e7e0d0;
  --lui-card-muted: #e4ddcd;
  --lui-card-border: rgba(122, 97, 54, 0.2);
  --lui-card-gold-border: rgba(154, 109, 40, 0.36);
  --lui-ink-primary: #212a38;
  --lui-ink-secondary: #495568;
  --lui-ink-muted: #697588;
  --lui-heading-ink: #17202e;
  --lui-gold-base: #8f6524;
  --lui-gold-deep: #6f4d18;
  --lui-azure: #1d6b85;
  --lui-emerald: #2f7d52;
  --lui-emerald-bg: rgba(47, 125, 82, 0.09);
  --lui-emerald-ink: #1c4e32;
  --lui-warn: #995f1e;
  --lui-warn-bg: #f5ead6;
  --lui-warn-ink: #5c370f;
  --lui-err: #a8484e;
  --lui-err-bg: rgba(168, 72, 78, 0.09);
  --lui-err-ink: #6b2228;
  --lui-code-bg: rgba(33, 42, 56, 0.08);
  --lui-quote-bg: #e8e1d1;
  --lui-katex-bg: #f8f4ea;
  --lui-option-bg: #f6f2e8;
  --lui-option-hover-bg: #fbf8f1;
  --lui-option-sel-bg: #efe6d4;
  --lui-option-diamond-bg: #e7dfd0;
  --lui-option-diamond-border: rgba(122, 97, 54, 0.34);
  --lui-option-diamond-ink: #2c3748;
  --lui-input-bg: #fbf9f3;
  --lui-subtle-pill-bg: rgba(29, 107, 133, 0.1);
  --lui-subtle-pill-ink: #18566b;
  --lui-subtle-pill-border: rgba(29, 107, 133, 0.24);
  --lui-ref-bg: #f7f3e8;
  --lui-ref-ink: #6d4d19;
  --lui-ref-border: rgba(154, 109, 40, 0.34);
  --lui-match-stroke: #8f6524;
  --lui-match-node: #1d6b85;
  color: var(--lui-ink-primary);
  box-shadow: inset 0 1px 4px rgba(33, 42, 56, 0.08);
}

.lui-paper-shell--overlay {
  width: min(1180px, calc(100vw - 24px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px))));
  max-width: 1180px;
  min-height: min(620px, 76vh);
  max-height: min(840px, calc(100dvh - 24px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px))));
  height: auto;
  margin: auto;
}

.lui-paper-shell--standalone {
  width: 100%;
  max-width: min(1180px, calc(100vw - 24px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px))));
  min-height: min(620px, 78vh);
  margin-inline: auto;
}

.lui-paper-shell--sandbox {
  width: 100%;
  max-width: min(1140px, calc(100vw - 24px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px))));
  margin-inline: auto;
}

.lui-paper-shell--compact {
  width: 100%;
}

.lui-header {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 24px 15px;
  background: var(--lui-header-bg);
  border-bottom: 1px solid rgba(180, 198, 226, 0.12);
}

.lui-header-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}

.lui-stage-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--lui-heading-ink);
  letter-spacing: 0.01em;
}

.lui-question-progress {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--lui-ink-secondary);
  font-variant-numeric: tabular-nums;
  padding-left: 10px;
  border-left: 1px solid rgba(180, 198, 226, 0.18);
}

.lui-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.lui-difficulty-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--lui-ink-secondary);
  background: rgba(180, 198, 226, 0.08);
  border: 1px solid rgba(180, 198, 226, 0.14);
  letter-spacing: 0.02em;
}

.lui-header-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: rgba(180, 198, 226, 0.1);
  overflow: hidden;
}

.lui-header-progress__fill {
  height: 100%;
  background: var(--lui-gold-base);
  transition: width 260ms var(--lui-ease);
}

.lui-step-rail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0;
  list-style: none;
  margin: 0;
  padding: 0;
}

.lui-step-item {
  display: inline-flex;
  align-items: center;
}

.lui-step-line {
  width: 18px;
  height: 1px;
  margin: 0 6px;
  background: rgba(180, 198, 226, 0.18);
  transition: background 200ms var(--lui-ease);
}

.lui-step-line--done {
  background: rgba(212, 191, 146, 0.56);
}

.lui-step-line--active {
  background: rgba(110, 168, 201, 0.56);
}

.lui-step-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 3px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--lui-ink-muted);
  letter-spacing: 0.02em;
  transition: color 180ms var(--lui-ease);
}

.lui-step-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 1px solid rgba(180, 198, 226, 0.36);
  background: transparent;
  transition: background-color 200ms var(--lui-ease), border-color 200ms var(--lui-ease);
}

.lui-step-pill--active {
  color: var(--lui-heading-ink);
  font-weight: 600;
}

.lui-step-pill--active .lui-step-dot {
  border-color: var(--lui-gold-base);
  background: var(--lui-gold-base);
}

.lui-step-pill--done {
  color: var(--lui-ink-secondary);
}

.lui-step-pill--done .lui-step-dot {
  border-color: var(--lui-emerald);
  background: var(--lui-emerald);
}

.lui-clock-box {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px 3px 6px;
  border-radius: 6px;
  background: #1a2333;
  color: var(--lui-ink-primary);
  border: 1px solid rgba(180, 198, 226, 0.16);
  font-variant-numeric: tabular-nums;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
}

.lui-clock-box--urgent {
  border-color: rgba(207, 165, 100, 0.5);
  background: rgba(207, 165, 100, 0.1);
}

.lui-clock-ring {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
}

.lui-clock-time {
  color: var(--lui-ink-primary);
  line-height: 1;
}

.lui-clock-box--urgent .lui-clock-time {
  color: var(--lui-warn-ink);
}

.lui-theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(180, 198, 226, 0.16);
  background: #1a2333;
  color: var(--lui-gold-base);
  cursor: pointer;
  transition: border-color 160ms var(--lui-ease), background 160ms var(--lui-ease), color 160ms var(--lui-ease);
}

.lui-theme-toggle:hover {
  border-color: rgba(212, 191, 146, 0.45);
  color: var(--lui-gold-hi);
  background: #202b3e;
}

.lui-theme-toggle--parchment {
  background: #d4bf92;
  border-color: #c2aa79;
  color: #1a2333;
}

.lui-theme-toggle--parchment:hover {
  background: #decb9f;
  color: #101622;
}

.lui-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  padding: 26px 28px 28px;
  background: var(--lui-body-bg);
  display: flex;
  flex-direction: column;
  gap: 18px;
  scrollbar-width: thin;
  scrollbar-color: rgba(180, 198, 226, 0.22) transparent;
  transition: background 180ms var(--lui-ease), color 180ms var(--lui-ease);
}

.lui-body::-webkit-scrollbar {
  width: 6px;
}

.lui-body::-webkit-scrollbar-track {
  background: transparent;
}

.lui-body::-webkit-scrollbar-thumb {
  background: rgba(180, 198, 226, 0.2);
  border-radius: 3px;
}

.lui-stage-anim {
  display: flex;
  flex-direction: column;
  gap: 16px;
  animation: lui-step-enter 160ms var(--lui-ease) both;
}

.lui-utility-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 28px;
}

.lui-utility-left,
.lui-utility-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.lui-subtle-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--lui-subtle-pill-ink);
  background: var(--lui-subtle-pill-bg);
  border: 1px solid var(--lui-subtle-pill-border);
  font-variant-numeric: tabular-nums;
}

.lui-lock-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: var(--lui-card-muted);
  border: 1px solid var(--lui-card-border);
  color: var(--lui-ink-muted);
}

.lui-badge-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.lui-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 600;
  background: #1a2333;
  color: #b7c3d4;
  border: 1px solid rgba(180, 198, 226, 0.16);
  font-variant-numeric: tabular-nums;
}

.lui-badge--role {
  background: #1a2333;
  color: #e8d8b5;
  border-color: rgba(212, 191, 146, 0.32);
}

.lui-badge--locked {
  background: rgba(110, 168, 201, 0.1);
  color: #9bc4dc;
  border-color: rgba(110, 168, 201, 0.24);
}

.lui-badge--stars {
  background: #1a2333;
  color: #d4bf92;
  border-color: rgba(212, 191, 146, 0.34);
  letter-spacing: 0.06em;
}

.lui-cost-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 10px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  border: 1px solid transparent;
}

.lui-cost-badge--1 {
  background: #1a2333;
  border-color: rgba(180, 198, 226, 0.28);
  color: #e5ebf4;
}

.lui-cost-badge--2 {
  background: #1a2333;
  border-color: rgba(111, 169, 138, 0.38);
  color: #9ccbb1;
}

.lui-cost-badge--3 {
  background: #1a2333;
  border-color: rgba(110, 168, 201, 0.4);
  color: #9bc4dc;
}

.lui-cost-badge--4 {
  background: #1a2333;
  border-color: rgba(173, 152, 204, 0.4);
  color: #d7c7ee;
}

.lui-cost-badge--5 {
  background: #1a2333;
  border-color: rgba(212, 191, 146, 0.44);
  color: #e8d8b5;
}

.lui-ref-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 6px;
  border: 1px solid var(--lui-ref-border);
  background: var(--lui-ref-bg);
  color: var(--lui-ref-ink);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms var(--lui-ease), border-color 160ms var(--lui-ease), color 160ms var(--lui-ease);
}

.lui-ref-btn:hover {
  border-color: var(--lui-card-gold-border);
  background: var(--lui-option-hover-bg);
}

.lui-ref-btn--highlight {
  border-color: var(--lui-card-gold-border);
  background: var(--lui-ref-bg);
}

.lui-study-workspace {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
}

.lui-study-workspace--single {
  max-width: 740px;
  width: 100%;
  margin: 0 auto;
}

.lui-study-workspace--dual {
  display: grid;
  grid-template-columns: minmax(0, 1.28fr) minmax(290px, 0.92fr);
  gap: 24px;
  align-items: start;
  max-width: 1120px;
  width: 100%;
  margin: 0 auto;
}

.lui-mobile-pane-bar {
  display: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--lui-card-muted);
  border: 1px solid var(--lui-card-border);
  width: 100%;
  box-sizing: border-box;
}

.lui-mobile-pane-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--lui-ink-secondary);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 150ms var(--lui-ease), color 150ms var(--lui-ease), border-color 150ms var(--lui-ease);
}

.lui-mobile-pane-tab--active {
  background: var(--lui-card-elevated);
  border-color: var(--lui-card-gold-border);
  color: var(--lui-heading-ink);
}

.lui-mobile-pane-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.lui-mobile-pane-dot--correct {
  background: var(--lui-emerald);
}

.lui-mobile-pane-dot--incorrect {
  background: var(--lui-err);
}

.lui-mobile-pane-dot--warn {
  background: var(--lui-warn);
}

.lui-paper-shell--parchment .lui-mobile-pane-bar {
  background: #e2dac9;
  border-color: rgba(122, 97, 54, 0.24);
}

.lui-paper-shell--parchment .lui-mobile-pane-tab {
  color: #4d596b;
}

.lui-paper-shell--parchment .lui-mobile-pane-tab--active {
  background: #f8f4ea;
  border-color: rgba(154, 109, 40, 0.36);
  color: #17202e;
}

@media (min-width: 721px) and (max-width: 1180px) {
  .lui-study-workspace--dual {
    grid-template-columns: minmax(0, 1.25fr) minmax(248px, 0.9fr);
    gap: 20px;
  }
}

html[data-viewport-tier="tablet"] .lui-study-workspace--dual {
  grid-template-columns: minmax(0, 1.25fr) minmax(248px, 0.9fr);
  gap: 20px;
}

.lui-study-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.lui-study-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.lui-material-scaffold {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-radius: 10px;
  border: 1px solid var(--lui-card-border);
  background: var(--lui-scaffold-bg);
  overflow: hidden;
  animation: lui-panel-reveal 160ms var(--lui-ease) both;
}

.lui-material-scaffold__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 16px;
  background: var(--lui-scaffold-head-bg);
  border-bottom: 1px solid var(--lui-card-border);
}

.lui-material-scaffold__title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--lui-gold-base);
  letter-spacing: 0.02em;
}

.lui-scaffold-collapse-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 2px 9px;
  border-radius: 6px;
  border: 1px solid var(--lui-card-border);
  background: transparent;
  color: var(--lui-ink-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 150ms var(--lui-ease), border-color 150ms var(--lui-ease), color 150ms var(--lui-ease);
}

.lui-scaffold-collapse-btn:hover {
  border-color: var(--lui-card-gold-border);
  color: var(--lui-ink-primary);
  background: rgba(180, 198, 226, 0.06);
}

.lui-material-scaffold__body {
  padding: 18px 20px;
  max-height: min(520px, 56vh);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(180, 198, 226, 0.2) transparent;
}

.lui-material-scaffold__body::-webkit-scrollbar {
  width: 5px;
}

.lui-material-scaffold__body::-webkit-scrollbar-track {
  background: transparent;
}

.lui-material-scaffold__body::-webkit-scrollbar-thumb {
  background: rgba(180, 198, 226, 0.2);
  border-radius: 3px;
}

@media (max-width: 919px) {
  .lui-material-scaffold__body {
    max-height: 280px;
  }
}

.lui-material-scaffold__body .lui-md {
  font-size: 14.5px;
  line-height: 1.8;
  max-width: 66ch;
}

.lui-briefing-canvas {
  max-width: 760px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lui-briefing-title {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--lui-heading-ink);
  letter-spacing: 0.01em;
}

.lui-briefing-diamond {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  flex: 0 0 auto;
  background: var(--lui-gold-base);
}

.lui-metal-divider {
  height: 1px;
  width: 100%;
  background: var(--lui-card-border);
  border: 0;
  margin: 2px 0;
}

.lui-stem-card {
  position: relative;
  padding: 22px 26px;
  background: var(--lui-card-bg);
  color: var(--lui-ink-primary);
  border: 1px solid var(--lui-card-border);
  border-radius: 10px;
}

.lui-stem-card .lui-md {
  font-size: 16.5px;
  line-height: 1.8;
  max-width: 66ch;
}

.lui-stem-card--briefing {
  padding: 24px 28px;
}

.lui-stem-card--briefing .lui-md {
  font-size: 15.5px;
  line-height: 1.8;
  max-width: 66ch;
}

.lui-remediation-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 760px;
  width: 100%;
  margin: 0 auto;
}

.lui-remediation-submitted {
  margin: 10px 0 4px;
  padding: 5px 11px;
  border-radius: 6px;
  display: inline-block;
  font-size: 13px;
  font-weight: 500;
  background: var(--lui-warn-bg);
  color: var(--lui-warn-ink);
  border: 1px solid rgba(207, 165, 100, 0.24);
}

.lui-md {
  color: var(--lui-ink-primary);
  font-size: 15.5px;
  line-height: 1.8;
  max-width: min(66ch, 100%);
  min-width: 0;
  word-break: break-word;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
}
.lui-md--inline {
  display: inline;
  max-width: none;
  font-size: inherit;
  line-height: 1.65;
}
.lui-md h1, .lui-md h2, .lui-md h3, .lui-md h4 {
  margin: 0.85em 0 0.45em;
  color: var(--lui-heading-ink);
  font-weight: 600;
  line-height: 1.42;
}
.lui-md h1:first-child, .lui-md h2:first-child, .lui-md h3:first-child, .lui-md h4:first-child {
  margin-top: 0;
}
.lui-md h1 { font-size: 1.22em; }
.lui-md h2 { font-size: 1.12em; }
.lui-md h3 { font-size: 1.04em; color: var(--lui-gold-base); }
.lui-md p { margin: 0.65em 0; }
.lui-md p:first-child { margin-top: 0; }
.lui-md p:last-child { margin-bottom: 0; }
.lui-md strong {
  color: var(--lui-heading-ink);
  font-weight: 600;
}
.lui-md ul, .lui-md ol {
  margin: 0.65em 0;
  padding-left: 1.5em;
}
.lui-md li {
  margin: 0.45em 0;
}
.lui-md li::marker {
  color: var(--lui-gold-base);
}
.lui-md hr {
  border: 0;
  height: 1px;
  margin: 1em 0;
  background: var(--lui-card-border);
}
.lui-md blockquote {
  margin: 0.75em 0;
  padding: 11px 16px;
  background: var(--lui-quote-bg);
  border-left: 2.5px solid var(--lui-gold-base);
  color: var(--lui-ink-primary);
  border-radius: 0 6px 6px 0;
}
.lui-md pre {
  margin: 0.75em 0;
  padding: 12px 15px;
  background: #101724;
  color: #e5ebf4;
  border: 1px solid rgba(180, 198, 226, 0.16);
  border-radius: 8px;
  overflow-x: auto;
  font-family: "JetBrains Mono", "SFMono-Regular", Consolas, monospace;
  font-size: 13.5px;
  line-height: 1.65;
}
.lui-md code {
  padding: 1px 6px;
  background: var(--lui-code-bg);
  border-radius: 4px;
  font-family: "JetBrains Mono", "SFMono-Regular", Consolas, monospace;
  font-size: 0.9em;
}
.lui-md pre code {
  padding: 0;
  background: transparent;
  color: inherit;
}
.lui-md table {
  width: 100%;
  border-collapse: collapse;
  margin: 0.75em 0;
  font-size: 14px;
}
.lui-md th, .lui-md td {
  border: 1px solid var(--lui-card-border);
  padding: 8px 11px;
  text-align: left;
}
.lui-md th {
  background: var(--lui-card-muted);
  color: var(--lui-heading-ink);
  font-weight: 600;
}
.lui-katex-block {
  margin: 12px 0;
  padding: 12px 16px;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  text-align: center;
  background: var(--lui-katex-bg);
  border: 1px solid var(--lui-card-border);
  border-radius: 8px;
  line-height: 1.55;
}
.lui-katex-inline {
  display: inline-block;
  max-width: 100%;
  padding: 0 3px;
  vertical-align: baseline;
}
.lui-md .katex-display {
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 2px;
}
.lui-option-btn .lui-md--inline {
  min-width: 0;
  flex: 1 1 auto;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
}
.katex .katex-mathml {
  position: absolute;
  clip: rect(1px, 1px, 1px, 1px);
  padding: 0;
  border: 0;
  height: 1px;
  width: 1px;
  overflow: hidden;
}

.lui-options-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (max-width: 640px) {
  .lui-body {
    padding: 16px 16px 20px;
  }
  .lui-header,
  .lui-footer {
    padding-inline: 16px;
  }
}

.lui-option-btn {
  position: relative;
  min-height: 54px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 13px 18px;
  border-radius: 10px;
  background: var(--lui-option-bg);
  color: var(--lui-ink-primary);
  border: 1px solid var(--lui-card-border);
  font-size: 15.5px;
  line-height: 1.65;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition: border-color 160ms var(--lui-ease), background-color 160ms var(--lui-ease), color 160ms var(--lui-ease);
}

.lui-option-btn::before {
  content: "";
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: transparent;
  transition: background-color 160ms var(--lui-ease);
}

.lui-option-btn:hover:not(:disabled) {
  border-color: rgba(212, 191, 146, 0.4);
  background: var(--lui-option-hover-bg);
}

.lui-option-btn--selected {
  border-color: rgba(212, 191, 146, 0.56);
  background: var(--lui-option-sel-bg);
}

.lui-option-btn--selected::before {
  background: var(--lui-gold-base);
}

.lui-option-btn--correct {
  border-color: rgba(111, 169, 138, 0.48);
  background: var(--lui-emerald-bg);
  color: var(--lui-emerald-ink);
}

.lui-option-btn--correct::before {
  background: var(--lui-emerald);
}

.lui-option-btn--incorrect {
  border-color: rgba(201, 124, 120, 0.48);
  background: var(--lui-err-bg);
  color: var(--lui-err-ink);
}

.lui-option-btn--incorrect::before {
  background: var(--lui-err);
}

.lui-option-btn:disabled {
  cursor: default;
  opacity: 0.94;
}

.lui-option-diamond {
  position: relative;
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.lui-option-diamond-frame {
  position: absolute;
  inset: 0;
  border-radius: 6px;
  background: var(--lui-option-diamond-bg);
  border: 1px solid var(--lui-option-diamond-border);
  transition: background-color 160ms var(--lui-ease), border-color 160ms var(--lui-ease);
}

.lui-option-key {
  position: relative;
  z-index: 1;
  font-weight: 700;
  font-size: 13px;
  line-height: 1;
  color: var(--lui-option-diamond-ink);
  transition: color 160ms var(--lui-ease);
}

.lui-option-btn:hover:not(:disabled) .lui-option-diamond-frame {
  border-color: var(--lui-gold-base);
}

.lui-option-btn--selected .lui-option-diamond-frame {
  background: var(--lui-gold-base);
  border-color: var(--lui-gold-base);
}

.lui-option-btn--selected .lui-option-key {
  color: #141b28;
}

.lui-option-btn--correct .lui-option-diamond-frame {
  background: var(--lui-emerald);
  border-color: var(--lui-emerald);
}

.lui-option-btn--correct .lui-option-key {
  color: #0f1d16;
}

.lui-option-btn--incorrect .lui-option-diamond-frame {
  background: var(--lui-err);
  border-color: var(--lui-err);
}

.lui-option-btn--incorrect .lui-option-key {
  color: #241010;
}

.lui-matching-board {
  display: grid;
  grid-template-columns: 1fr 72px 1fr;
  align-items: stretch;
  gap: 10px;
}
.lui-matching-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lui-matching-item {
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--lui-option-bg);
  color: var(--lui-ink-primary);
  border: 1px solid var(--lui-card-border);
  font-size: 14.5px;
  cursor: pointer;
  text-align: left;
  transition: border-color 160ms var(--lui-ease), background-color 160ms var(--lui-ease);
}
.lui-matching-item:hover:not(:disabled) {
  border-color: rgba(212, 191, 146, 0.45);
  background: var(--lui-option-hover-bg);
}
.lui-matching-item--active {
  border-color: var(--lui-azure);
  background: var(--lui-option-hover-bg);
}
.lui-matching-item--paired {
  border-color: rgba(212, 191, 146, 0.52);
  background: var(--lui-option-sel-bg);
}
.lui-matching-svg {
  width: 100%;
  height: 100%;
  min-height: 136px;
}
.lui-matching-curve {
  fill: none;
  stroke: var(--lui-match-stroke);
  stroke-width: 2;
}
.lui-matching-node {
  fill: var(--lui-match-node);
}
.lui-pair-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 700;
  background: var(--lui-gold-base);
  color: #141b28;
  font-variant-numeric: tabular-nums;
}

.lui-input-field {
  min-height: 46px;
  width: 100%;
  max-width: 440px;
  box-sizing: border-box;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid var(--lui-card-border);
  background: var(--lui-input-bg);
  color: var(--lui-ink-primary);
  font-size: 15.5px;
  font-family: inherit;
  transition: border-color 160ms var(--lui-ease);
}
.lui-input-field::placeholder {
  color: var(--lui-ink-muted);
}
.lui-input-field:focus {
  outline: none;
  border-color: var(--lui-azure);
}

.lui-multistep-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lui-multistep-row {
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--lui-card-bg);
  border: 1px solid var(--lui-card-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lui-multistep-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
  color: var(--lui-heading-ink);
}

.lui-hint-box {
  padding: 14px 18px;
  border-radius: 10px;
  background: var(--lui-card-bg);
  border: 1px solid var(--lui-card-border);
  border-left: 3px solid var(--lui-warn);
  color: var(--lui-ink-primary);
  animation: lui-panel-reveal 160ms var(--lui-ease) both;
}

.lui-hint-box .lui-md {
  color: var(--lui-ink-primary);
}

.lui-feedback-box {
  padding: 18px 20px;
  border-radius: 10px;
  border: 1px solid var(--lui-card-border);
  border-left: 3.5px solid var(--lui-emerald);
  background: var(--lui-card-bg);
  color: var(--lui-ink-primary);
  animation: lui-panel-reveal 180ms var(--lui-ease) both;
}

.lui-feedback-box--correct {
  border-left-color: var(--lui-emerald);
}

.lui-feedback-box--correct .lui-feedback-head {
  color: var(--lui-emerald);
}

.lui-feedback-box--incorrect {
  border-left-color: var(--lui-err);
}

.lui-feedback-box--incorrect .lui-feedback-head {
  color: var(--lui-err);
}

.lui-feedback-box--skipped {
  border-left-color: var(--lui-warn);
}

.lui-feedback-box--skipped .lui-feedback-head {
  color: var(--lui-warn);
}

.lui-feedback-head {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 700;
  font-size: 14.5px;
  color: var(--lui-emerald);
}

.lui-feedback-answer {
  margin-top: 12px;
  padding: 9px 12px;
  border-radius: 6px;
  background: var(--lui-card-muted);
  border: 1px solid var(--lui-card-border);
  font-size: 14px;
  line-height: 1.6;
  color: var(--lui-ink-primary);
}

.lui-feedback-answer__label {
  color: var(--lui-ink-secondary);
  font-weight: 500;
}

.lui-feedback-answer__value {
  color: var(--lui-heading-ink);
  font-weight: 600;
}

.lui-feedback-explain {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--lui-card-border);
}

.lui-feedback-explain__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--lui-ink-muted);
  letter-spacing: 0.04em;
  margin-bottom: 8px;
}

.lui-feedback-box .lui-md {
  font-size: 14.5px;
  line-height: 1.8;
  max-width: 66ch;
  color: var(--lui-ink-primary);
}

.lui-wait-banner {
  padding: 12px 18px;
  border-radius: 10px;
  background: var(--lui-card-bg);
  border: 1px solid var(--lui-card-border);
  border-left: 3px solid var(--lui-emerald);
  color: var(--lui-ink-primary);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13.5px;
  font-weight: 500;
}

.lui-footer {
  position: sticky;
  bottom: 0;
  z-index: 5;
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 24px;
  background: var(--lui-footer-bg);
  border-top: 1px solid rgba(180, 198, 226, 0.12);
}

.lui-btn-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.lui-btn {
  position: relative;
  overflow: hidden;
  min-height: 38px;
  padding: 7px 18px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  border: 1px solid rgba(180, 198, 226, 0.18);
  background: #1a2333;
  color: #e5ebf4;
  transition: background-color 160ms var(--lui-ease), border-color 160ms var(--lui-ease), color 160ms var(--lui-ease);
}
.lui-btn:hover:not(:disabled) {
  border-color: rgba(212, 191, 146, 0.45);
  background: #202b3e;
}
.lui-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.lui-btn--primary {
  background: #d4bf92;
  color: #141b28;
  border-color: #d4bf92;
}
.lui-btn--primary:hover:not(:disabled) {
  background: #e2cfa4;
  border-color: #e2cfa4;
}
.lui-btn--ghost {
  background: transparent;
  border-color: rgba(180, 198, 226, 0.2);
  color: #c2cde0;
}
.lui-btn--ghost:hover:not(:disabled) {
  background: rgba(180, 198, 226, 0.08);
  border-color: rgba(212, 191, 146, 0.42);
  color: #edf2f8;
}
.lui-btn--active-soft {
  background: rgba(212, 191, 146, 0.14);
  border-color: rgba(212, 191, 146, 0.48);
  color: #e8d8b5;
}

.lui-lore-title {
  font-size: 17.5px;
  font-weight: 700;
  color: #f2e1bc;
  letter-spacing: 0.05em;
}
.lui-lore-subtitle {
  font-size: 12.5px;
  color: #7f8a9c;
  margin-top: 2px;
}

.lui-lore-layout {
  display: grid;
  grid-template-columns: 236px 1fr;
  gap: 20px;
}
@media (max-width: 860px) {
  .lui-lore-layout {
    grid-template-columns: 1fr;
  }
}
.lui-era-nav {
  display: flex;
  flex-direction: column;
  gap: 5px;
  border-left: 1px solid rgba(216, 194, 148, 0.36);
  padding-left: 14px;
}
.lui-era-btn {
  position: relative;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: var(--sf-radius-card, 8px);
  border: 1px solid transparent;
  background: transparent;
  color: #b7c0ce;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  transition:
    background-color 180ms var(--lui-ease),
    border-color 180ms var(--lui-ease),
    color 180ms var(--lui-ease);
}
.lui-era-btn::before {
  content: "";
  position: absolute;
  left: -18.5px;
  top: 50%;
  transform: translateY(-50%);
  width: 7px;
  height: 7px;
  border-radius: 1px;
  background: #0f1a30;
  border: 1.5px solid rgba(216, 194, 148, 0.56);
  transition: background-color 180ms var(--lui-ease), transform 180ms var(--lui-ease), box-shadow 180ms var(--lui-ease);
}
.lui-era-btn:hover {
  background: rgba(216, 194, 148, 0.08);
  color: #eef1f5;
}
.lui-era-btn--active {
  background: var(--sf-surface-card, rgba(22, 34, 58, 0.88));
  color: #eef1f5;
  border-color: rgba(216, 194, 148, 0.52);
  box-shadow: inset 0 1px 0 rgba(232, 210, 162, 0.14);
}
.lui-era-btn--active::before {
  background: #89a3b8;
  border-color: #f2e1bc;
  transform: translateY(-50%);
  box-shadow: none;
}
.lui-era-scale {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #dec592;
  font-variant-numeric: tabular-nums;
}
.lui-era-name {
  font-size: 13.5px;
  font-weight: 600;
}
.lui-era-heading {
  margin: 0 0 12px;
  font-size: 19px;
  color: #eef1f5;
  letter-spacing: 0.02em;
}

.lui-factions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(248px, 1fr));
  gap: 14px;
}
.lui-faction-card {
  padding: 15px 17px;
  border-radius: var(--sf-radius-card, 8px);
  background: var(--sf-surface-card, rgba(22, 34, 58, 0.88));
  border: 1px solid rgba(216, 194, 148, 0.32);
  box-shadow: inset 0 1px 0 rgba(232, 210, 162, 0.1);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lui-faction-title {
  font-size: 15.5px;
  font-weight: 700;
  color: #eef1f5;
  letter-spacing: 0.02em;
}
.lui-faction-motto {
  font-style: italic;
  color: #dec592;
  font-weight: 500;
  font-size: 13.5px;
  padding-left: 10px;
  border-left: 2px solid rgba(216, 194, 148, 0.52);
}
.lui-faction-summary {
  margin: 2px 0 4px;
  font-size: 13.5px;
  color: #b7c0ce;
  line-height: 1.62;
}
.lui-faction-units {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
  padding-top: 6px;
}

.lui-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  border-bottom: 1px solid rgba(216, 194, 148, 0.24);
  padding-bottom: 10px;
}

.lui-unit-name {
  font-size: 17px;
  font-weight: 700;
  color: #eef1f5;
  letter-spacing: 0.02em;
}
.lui-unit-silhouette {
  font-size: 13.5px;
  color: #b7c0ce;
  margin-bottom: 10px;
  line-height: 1.58;
}
.lui-unit-skill-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.04em;
  color: #dec592;
  margin-bottom: 6px;
}
.lui-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: 7px;
  margin-top: 12px;
}
.lui-stat-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 10px;
  border-radius: var(--sf-radius-slot, 6px);
  background: rgba(11, 20, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.22);
}
.lui-stat-label {
  font-size: 11px;
  color: #7f8a9c;
  letter-spacing: 0.03em;
}
.lui-stat-value {
  font-size: 14px;
  font-weight: 700;
  color: #eef1f5;
  font-variant-numeric: tabular-nums;
}

.lui-voice-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.lui-voice-card {
  padding: 12px 15px;
  border-radius: var(--sf-radius-card, 8px);
  background: var(--sf-surface-card, rgba(22, 34, 58, 0.88));
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-left: 3px solid #dec592;
}
.lui-voice-trigger {
  font-size: 11.5px;
  font-weight: 700;
  color: #dec592;
  margin-bottom: 4px;
  letter-spacing: 0.05em;
}
.lui-voice-text {
  font-size: 14.5px;
  color: #eef1f5;
  line-height: 1.6;
}

.lui-recipe-tree {
  padding: 12px 14px;
  border-radius: var(--sf-radius-card, 8px);
  background: var(--sf-surface-card, rgba(22, 34, 58, 0.88));
  border: 1px solid rgba(216, 194, 148, 0.34);
  color: #eef1f5;
  box-shadow: inset 0 1px 0 rgba(232, 210, 162, 0.1);
}
.lui-recipe-head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #dec592;
  margin-bottom: 9px;
}
.lui-recipe-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.lui-recipe-chip {
  min-height: 34px;
  padding: 5px 11px;
  border-radius: var(--sf-radius-slot, 6px);
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(16, 28, 52, 0.9);
  color: #eef1f5;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  transition:
    border-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    background 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.lui-recipe-chip:hover {
  transform: translateY(-1px);
  border-color: rgba(216, 194, 148, 0.72);
  color: #f2e1bc;
}
.lui-recipe-chip--active {
  border-color: #dec592;
  background: var(--sf-surface-card, rgba(22, 34, 58, 0.88));
  color: #f2e1bc;
  box-shadow: none;
}
.lui-recipe-formula-card {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: var(--sf-radius-card, 8px);
  background: rgba(11, 20, 38, 0.82);
  border: 1px solid rgba(216, 194, 148, 0.32);
  animation: lui-panel-reveal 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.lui-recipe-formula-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.lui-recipe-formula-name {
  font-size: 14px;
  font-weight: 700;
  color: #f2e1bc;
}
.lui-recipe-formula-desc {
  font-size: 12.5px;
  margin: 5px 0 9px;
  color: #b7c0ce;
  line-height: 1.55;
}
.lui-recipe-chain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.lui-recipe-plus {
  font-weight: 800;
  color: #dec592;
}
.lui-recipe-comp {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: var(--sf-radius-slot, 6px);
  font-size: 12px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(24, 38, 66, 0.9);
  color: #eef1f5;
}
.lui-recipe-comp--owned {
  border-color: rgba(114, 163, 138, 0.62);
  background: rgba(16, 54, 46, 0.82);
  color: #d1fae5;
  font-weight: 600;
}
.lui-owned-tag {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: var(--sf-radius-slot, 6px);
  background: rgba(114, 163, 138, 0.22);
  border: 1px solid rgba(114, 163, 138, 0.42);
  color: #9cc2ae;
}
.lui-item-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 0;
  vertical-align: middle;
  box-sizing: border-box;
  border-radius: var(--sf-radius-card, 8px);
  overflow: hidden;
  background: #131e32;
  border: 1px solid color-mix(in srgb, var(--lui-item-accent, #dec592) 50%, #222d40);
}
.lui-item-icon--xs {
  width: 20px;
  height: 20px;
  border-radius: var(--sf-radius-slot, 6px);
}
.lui-item-icon--sm {
  width: 26px;
  height: 26px;
  border-radius: var(--sf-radius-slot, 6px);
}
.lui-item-icon--md {
  width: 38px;
  height: 38px;
  border-radius: var(--sf-radius-card, 8px);
}
.lui-item-icon--lg {
  width: 44px;
  height: 44px;
  border-radius: var(--sf-radius-card, 8px);
}
.lui-item-icon__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
  pointer-events: none;
}
.lui-item-icon__dots {
  position: absolute;
  right: 2px;
  bottom: 2px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 1.5px;
  padding: 1.5px 2.5px;
  border-radius: 2px;
  background: rgba(7, 11, 22, 0.84);
  border: 0;
  pointer-events: none;
}
.lui-item-icon__dot {
  display: block;
  width: 4.5px;
  height: 4.5px;
  border-radius: 2px;
  box-shadow: none;
}
.lui-item-icon--sm .lui-item-icon__dots {
  right: 1px;
  bottom: 1px;
  padding: 1px 2px;
}
.lui-item-icon--sm .lui-item-icon__dot {
  width: 3.5px;
  height: 3.5px;
}
.lui-unit-skill-desc {
  font-size: 13.5px;
  line-height: 1.65;
  color: inherit;
}
.lui-rich-game-text {
  line-height: inherit;
  word-break: break-word;
}
.lui-stat-token {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  vertical-align: baseline;
  font-weight: 600;
  padding: 0 2px;
  border-radius: 4px;
  line-height: 1.35;
}
.lui-stat-icon {
  display: inline-block;
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  vertical-align: -2px;
  transform: translateY(0.5px);
}
.lui-stat-num {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.lui-stat-token--phys {
  color: #eb9d62;
}
.lui-stat-token--magic {
  color: #6bc0f5;
}
.lui-stat-token--true {
  color: #f4f7fb;
}
.lui-stat-token--shield {
  color: #98c7f5;
}
.lui-stat-token--hp {
  color: #5cc498;
}
.lui-stat-token--as {
  color: #ecd175;
}
.lui-stat-token--crit {
  color: #e67f8e;
}
.lui-stat-token--armor {
  color: #e2aa5e;
}
.lui-stat-token--mr {
  color: #c2a0f2;
}
.lui-stat-token--mana {
  color: #70b2f5;
}
.lui-stat-token--gold {
  color: #e8cb88;
}
.lui-paper-shell--parchment .lui-stat-token--phys {
  color: #c2410c;
}
.lui-paper-shell--parchment .lui-stat-token--magic {
  color: #5a7286;
}
.lui-paper-shell--parchment .lui-stat-token--true {
  color: #1e293b;
}
.lui-paper-shell--parchment .lui-stat-token--shield {
  color: #1d4ed8;
}
.lui-paper-shell--parchment .lui-stat-token--hp {
  color: #047857;
}
.lui-paper-shell--parchment .lui-stat-token--as {
  color: #a16207;
}
.lui-paper-shell--parchment .lui-stat-token--crit {
  color: #be123c;
}
.lui-paper-shell--parchment .lui-stat-token--armor {
  color: #b45309;
}
.lui-paper-shell--parchment .lui-stat-token--mr {
  color: #7e22ce;
}
.lui-paper-shell--parchment .lui-stat-token--mana {
  color: #1d4ed8;
}
.lui-paper-shell--parchment .lui-stat-token--gold {
  color: #92400e;
}
.lui-arc-ribbon {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 8px 24px;
  background: #101622;
  border-bottom: 1px solid rgba(180, 198, 226, 0.1);
}
.lui-arc-ribbon__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 260px;
  flex-wrap: wrap;
}
.lui-arc-counter {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 5px;
  background: rgba(212, 191, 146, 0.12);
  border: 1px solid rgba(212, 191, 146, 0.24);
  color: #e8d8b5;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.lui-arc-topic {
  color: #d6e0ee;
  font-size: 12.5px;
  line-height: 1.45;
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}
.lui-arc-tags {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.lui-arc-tag {
  padding: 1px 7px;
  border-radius: 4px;
  background: rgba(180, 198, 226, 0.07);
  color: #9aa8bf;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}
.lui-arc-ribbon__right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-left: auto;
}
.lui-arc-branch {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
.lui-arc-branch--remediate {
  background: rgba(207, 165, 100, 0.12);
  border: 1px solid rgba(207, 165, 100, 0.3);
  color: #ebdab9;
}
.lui-arc-branch--stretch {
  background: rgba(110, 168, 201, 0.12);
  border: 1px solid rgba(110, 168, 201, 0.3);
  color: #b7d7ea;
}
.lui-arc-outline {
  margin: 0;
  padding: 0;
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 0;
}
.lui-arc-outline-item {
  display: inline-flex;
  align-items: center;
}
.lui-arc-connector {
  width: 12px;
  height: 1px;
  margin: 0 4px;
  background: rgba(180, 198, 226, 0.2);
}
.lui-arc-connector--done {
  background: rgba(111, 169, 138, 0.56);
}
.lui-arc-node {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  border: 1px solid transparent;
  white-space: nowrap;
}
.lui-arc-node-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
}
.lui-arc-node--done {
  color: #9ccbb1;
}
.lui-arc-node--done .lui-arc-node-dot {
  background: #6fa98a;
}
.lui-arc-node--active {
  color: #edf2f8;
  font-weight: 600;
  background: rgba(212, 191, 146, 0.12);
  border-color: rgba(212, 191, 146, 0.28);
}
.lui-arc-node--active .lui-arc-node-dot {
  background: #d4bf92;
}
.lui-arc-node--upcoming {
  color: #7e8da6;
}
.lui-arc-node--upcoming .lui-arc-node-dot {
  background: rgba(180, 198, 226, 0.32);
}
.sf-matte-modal-backdrop {
  background: rgba(10, 15, 25, 0.78) !important;
  backdrop-filter: blur(4px);
}
.sf-matte-modal-frame {
  background: #141b28 !important;
  border: 1px solid rgba(180, 198, 226, 0.16) !important;
  box-shadow: 0 18px 42px rgba(5, 9, 18, 0.48) !important;
  color: #e5ebf4;
}
.sf-matte-choice-card {
  background: #1a2333 !important;
  border-color: rgba(180, 198, 226, 0.18) !important;
  box-shadow: 0 10px 26px rgba(5, 9, 18, 0.32) !important;
  backdrop-filter: none !important;
}
.sf-matte-choice-card .sf-augment-desc-box {
  color: #d6e0ee;
  line-height: 1.72;
}
.sf-matte-choice-card .sf-augment-name {
  color: #edf2f8;
}
.lui-desc-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #a9b8cf;
  font-family: inherit;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition: color 160ms ease;
}
.lui-desc-toggle:hover {
  color: #e6ecf5;
}
.lui-desc-toggle--xs {
  height: 22px;
  font-size: 11px;
  gap: 6px;
}
.lui-desc-toggle--sm {
  height: 26px;
  font-size: 12px;
  gap: 8px;
}
.lui-desc-toggle--detailed {
  color: #ead7ae;
}
.lui-desc-toggle__track {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: rgba(148, 179, 224, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 1px 2px rgba(4, 8, 18, 0.45);
  transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease;
}
.lui-desc-toggle--xs .lui-desc-toggle__track {
  width: 28px;
  height: 16px;
}
.lui-desc-toggle__thumb {
  width: 14px;
  height: 14px;
  margin-left: 1px;
  border-radius: 50%;
  background: #edf2f8;
  box-shadow: 0 1px 3px rgba(3, 7, 16, 0.45);
  transform: translateX(0);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms ease;
}
.lui-desc-toggle--xs .lui-desc-toggle__thumb {
  width: 12px;
  height: 12px;
}
.lui-desc-toggle--detailed .lui-desc-toggle__track {
  background: #cfa968;
  border-color: rgba(246, 224, 174, 0.6);
}
.lui-desc-toggle--detailed .lui-desc-toggle__thumb {
  background: #fffdf7;
  transform: translateX(14px);
}
.lui-desc-toggle--xs.lui-desc-toggle--detailed .lui-desc-toggle__thumb {
  transform: translateX(12px);
}
.lui-unit-skill-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.lui-unit-skill-head .lui-unit-skill-label {
  margin-bottom: 0;
}
.lui-recipe-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 9px;
}
.lui-recipe-head-row .lui-recipe-head {
  margin-bottom: 0;
}
.lui-option-btn {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  touch-action: manipulation;
}
.lui-matching-item {
  min-width: 0;
  touch-action: manipulation;
}
.lui-matching-item .lui-md--inline {
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
}
.lui-stem-card,
.lui-feedback-box,
.lui-hint-box {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.lui-arc-outline,
.lui-step-rail {
  max-width: 100%;
  overflow-x: auto;
  flex-wrap: nowrap;
  scrollbar-width: none;
}
.lui-arc-outline::-webkit-scrollbar,
.lui-step-rail::-webkit-scrollbar {
  display: none;
}

@media (max-height: 760px) and (min-width: 721px) {
  .lui-paper-shell--overlay {
    min-height: min(500px, calc(100dvh - 24px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px))));
    max-height: calc(100dvh - 20px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
  }
  .lui-arc-ribbon {
    padding: 6px 20px;
  }
  .lui-header {
    padding: 10px 20px 12px;
  }
  .lui-body {
    padding: 18px 22px 20px;
    gap: 14px;
  }
  .lui-stem-card {
    padding: 18px 22px;
  }
  .lui-footer {
    padding: 10px 20px;
  }
}

@media (min-width: 721px) and (max-width: 1180px) {
  .lui-paper-shell--overlay,
  .lui-paper-shell--standalone {
    max-width: min(1080px, calc(100vw - 24px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px))));
  }
  .lui-body {
    padding: 20px 22px 24px;
  }
  .lui-stem-card {
    padding: 18px 22px;
  }
  .lui-material-scaffold__body {
    padding: 16px 18px;
  }
}

@media (min-width: 2101px) {
  .lui-paper-shell--overlay,
  .lui-paper-shell--standalone,
  .lui-paper-shell--sandbox {
    max-width: 1180px;
    margin-inline: auto;
  }
  .lui-study-workspace--dual {
    max-width: 1120px;
  }
}

html[data-viewport-tier="ultrawide"] .lui-paper-shell--overlay,
html[data-viewport-tier="ultrawide"] .lui-paper-shell--standalone,
html[data-viewport-tier="ultrawide"] .lui-paper-shell--sandbox {
  max-width: 1180px;
  margin-inline: auto;
}

@media (max-width: 720px), (max-height: 500px) {
  .lui-paper-shell {
    max-height: calc(100dvh - 16px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
    border-radius: 10px;
  }
  .lui-paper-shell--overlay,
  .lui-paper-shell--standalone,
  .lui-paper-shell--sandbox {
    width: 100%;
    max-width: calc(100vw - 12px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px)));
    min-height: 0;
    max-height: calc(100dvh - 16px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
  }
  .lui-arc-ribbon {
    padding: 6px 14px;
    gap: 6px 10px;
  }
  .lui-arc-tags {
    display: none;
  }
  .lui-header {
    padding: 8px 14px 10px;
    gap: 8px;
  }
  .lui-header-main {
    gap: 8px;
  }
  .lui-stage-title {
    font-size: 13.5px;
  }
  .lui-question-progress {
    font-size: 12px;
    padding-left: 8px;
  }
  .lui-body {
    padding: 12px 14px 16px;
    gap: 12px;
  }
  .lui-stage-anim {
    gap: 12px;
  }
  .lui-study-workspace--dual {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-width: 100%;
  }
  .lui-mobile-pane-bar {
    display: grid;
    position: sticky;
    top: 0;
    z-index: 3;
  }
  .lui-study-workspace--dual.lui-study-workspace--mobile-main .lui-study-side {
    display: none;
  }
  .lui-study-workspace--dual.lui-study-workspace--mobile-side .lui-study-main {
    display: none;
  }
  .lui-material-scaffold__body {
    max-height: none;
    overflow-y: visible;
    padding: 14px 16px;
  }
  .lui-stem-card {
    padding: 14px 16px;
  }
  .lui-stem-card .lui-md {
    font-size: 15px;
    line-height: 1.75;
  }
  .lui-option-btn {
    min-height: 48px;
    padding: 11px 14px;
    gap: 11px;
    font-size: 14.5px;
  }
  .lui-matching-board {
    grid-template-columns: minmax(0, 1fr) 40px minmax(0, 1fr);
    gap: 6px;
  }
  .lui-matching-item {
    min-height: 46px;
    padding: 8px 10px;
    font-size: 13.5px;
  }
  .lui-input-field {
    min-height: 46px;
    max-width: 100%;
    font-size: 15px;
  }
  .lui-feedback-box {
    padding: 14px 16px;
  }
  .lui-footer {
    padding: 9px 14px max(9px, var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
    gap: 8px;
  }
  .lui-btn-row {
    gap: 8px;
  }
  .lui-btn {
    min-height: 42px;
    padding: 8px 16px;
  }
  .lui-ref-btn,
  .lui-scaffold-collapse-btn {
    min-height: 38px;
  }
  .lui-theme-toggle {
    width: 36px;
    height: 36px;
  }
  .lui-era-nav {
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    border-left: 0;
    border-bottom: 1px solid rgba(216, 194, 148, 0.28);
    padding-left: 0;
    padding-bottom: 8px;
    scrollbar-width: none;
  }
  .lui-era-nav::-webkit-scrollbar {
    display: none;
  }
  .lui-era-btn {
    flex-shrink: 0;
    min-height: 42px;
  }
  .lui-era-btn::before {
    display: none;
  }
}

@media (max-height: 500px) {
  .lui-arc-ribbon {
    padding: 4px 12px;
  }
  .lui-header {
    padding: 6px 12px 8px;
  }
  .lui-body {
    padding: 10px 12px 12px;
    gap: 10px;
  }
  .lui-mobile-pane-tab {
    min-height: 36px;
    padding: 4px 10px;
    font-size: 13px;
  }
  .lui-stem-card {
    padding: 12px 14px;
  }
  .lui-options-grid {
    gap: 8px;
  }
  .lui-option-btn {
    min-height: 46px;
    padding: 9px 12px;
  }
  .lui-footer {
    padding: 7px 12px max(7px, var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
  }
  .lui-btn {
    min-height: 40px;
    padding: 6px 14px;
  }
}

html[data-viewport-tier="phone"] .lui-paper-shell {
  max-height: calc(100dvh - 16px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
  border-radius: 10px;
}
html[data-viewport-tier="phone"] .lui-paper-shell--overlay,
html[data-viewport-tier="phone"] .lui-paper-shell--standalone,
html[data-viewport-tier="phone"] .lui-paper-shell--sandbox {
  width: 100%;
  max-width: calc(100vw - 12px - var(--sf-safe-left, env(safe-area-inset-left, 0px)) - var(--sf-safe-right, env(safe-area-inset-right, 0px)));
  min-height: 0;
  max-height: calc(100dvh - 16px - var(--sf-safe-top, env(safe-area-inset-top, 0px)) - var(--sf-safe-bottom, env(safe-area-inset-bottom, 0px)));
}
html[data-viewport-tier="phone"] .lui-study-workspace--dual {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 100%;
}
html[data-viewport-tier="phone"] .lui-mobile-pane-bar {
  display: grid;
  position: sticky;
  top: 0;
  z-index: 3;
}
html[data-viewport-tier="phone"] .lui-study-workspace--dual.lui-study-workspace--mobile-main .lui-study-side {
  display: none;
}
html[data-viewport-tier="phone"] .lui-study-workspace--dual.lui-study-workspace--mobile-side .lui-study-main {
  display: none;
}
html[data-viewport-tier="phone"] .lui-material-scaffold__body {
  max-height: none;
  overflow-y: visible;
}
html[data-viewport-tier="phone"] .lui-option-btn {
  min-height: 46px;
}
html[data-input-mode="touch"] .lui-option-btn,
html[data-input-mode="hybrid"] .lui-option-btn {
  min-height: 48px;
}
html[data-input-mode="touch"] .lui-btn,
html[data-input-mode="hybrid"] .lui-btn {
  min-height: 42px;
}
html[data-input-mode="touch"] .lui-mobile-pane-tab,
html[data-input-mode="hybrid"] .lui-mobile-pane-tab {
  min-height: 42px;
}
html[data-input-mode="touch"] .lui-theme-toggle,
html[data-input-mode="hybrid"] .lui-theme-toggle {
  width: 38px;
  height: 38px;
}
`;

export function ensureLearningUiStyles(targetDoc?: Document | null): void {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : null);
  if (!doc || !doc.head) return;
  if (doc.getElementById(LEARNING_UI_STYLE_ID)) return;
  const styleEl = doc.createElement('style');
  styleEl.id = LEARNING_UI_STYLE_ID;
  styleEl.textContent = LEARNING_UI_CSS;
  doc.head.appendChild(styleEl);
}
