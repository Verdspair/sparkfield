import React, { useEffect, useRef, useState } from 'react';
import {
  checkServerCompatibility,
  resolveApiOrigin,
  resolveDefaultNativeServerOrigin,
  writeStoredServerOrigin,
  type ServerCompatibilityProbe,
} from '../api/httpClient.js';
import { TacticianPortrait } from '../components/UnitPortrait.js';
import { isTauriHost } from '../platform/hostBridge.js';
import { useAppStore } from '../store/appStore.js';
import './lobbyPrep.css';

type AuthFormStage = 'intent' | 'login' | 'register';

function BrandCrestSvg(): React.JSX.Element {
  return (
    <svg className="sf-auth-crest sf-auth-crest--compact" width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 2.8 29 16 16 29.2 3 16Z" stroke="var(--accent-gold)" strokeWidth="1.3" />
      <circle cx="16" cy="16" r="3" fill="var(--accent-gold)" />
    </svg>
  );
}

function PlusIconSvg(): React.JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 2.2v7.6M2.2 6h7.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function AlertIconSvg(): React.JSX.Element {
  return (
    <svg className="sf-auth-alert-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.7v3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11.15" r="0.85" fill="currentColor" />
    </svg>
  );
}

export function AuthPage(): React.JSX.Element {
  const {
    authMode,
    profile,
    preferredTacticianId,
    audioBus,
    login,
    registerAndLogin,
    logout,
    enterGameFromStartScreen,
    supersededBanner,
    dismissSupersededBanner,
  } = useAppStore();

  const isPreLoginGate = authMode === 'authenticated';

  const [stage, setStage] = useState<AuthFormStage>(() =>
    !isPreLoginGate && supersededBanner ? 'login' : 'intent',
  );
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [nickname, setNickname] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [showOptionalEmail, setShowOptionalEmail] = useState<boolean>(false);
  const [showForgotHelp, setShowForgotHelp] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const nativeClient = isTauriHost();
  const [serverProbe, setServerProbe] = useState<ServerCompatibilityProbe | null>(null);
  const [showServerConfig, setShowServerConfig] = useState<boolean>(false);
  const [serverOriginDraft, setServerOriginDraft] = useState<string>(() =>
    nativeClient ? resolveApiOrigin() : '',
  );
  const isModalOpen = !isPreLoginGate && (stage === 'login' || stage === 'register');
  const prevModalOpenRef = useRef<boolean>(isModalOpen);

  useEffect(() => {
    if (prevModalOpenRef.current === isModalOpen) return;
    prevModalOpenRef.current = isModalOpen;
    audioBus.emit('onUiFeedback', { kind: isModalOpen ? 'open' : 'close' });
  }, [audioBus, isModalOpen]);

  useEffect(() => {
    if (!nativeClient || !isModalOpen) return;
    let active = true;
    void checkServerCompatibility().then((probe) => {
      if (active) setServerProbe(probe);
    });
    return () => {
      active = false;
    };
  }, [isModalOpen, nativeClient]);

  const handleSaveServerOrigin = async () => {
    audioBus.emit('onUiFeedback', { kind: 'click' });
    writeStoredServerOrigin(serverOriginDraft);
    const nextOrigin = resolveApiOrigin();
    setServerOriginDraft(nextOrigin);
    const probe = await checkServerCompatibility(nextOrigin);
    setServerProbe(probe);
    if (probe.reachable && probe.compatibility?.compatible) {
      setShowServerConfig(false);
    }
  };

  useEffect(() => {
    if (isPreLoginGate) {
      setStage('intent');
      setErrorText(null);
      setShowForgotHelp(false);
    }
  }, [isPreLoginGate]);

  useEffect(() => {
    if (!isPreLoginGate && supersededBanner) {
      setStage((prev) => (prev === 'intent' ? 'login' : prev));
    }
  }, [isPreLoginGate, supersededBanner]);

  useEffect(() => {
    if (isPreLoginGate || (stage !== 'login' && stage !== 'register')) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setStage('intent');
        setErrorText(null);
        setShowForgotHelp(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPreLoginGate, stage]);

  const switchFormMode = (next: 'login' | 'register') => {
    if (stage !== next) {
      audioBus.emit('onUiFeedback', { kind: 'click' });
    }
    setStage(next);
    setErrorText(null);
    setShowForgotHelp(false);
  };

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setLoggingOut(true);
    try {
      await logout();
      setStage('intent');
      setErrorText(null);
    } finally {
      setLoggingOut(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setErrorText(null);
    setSubmitting(true);
    try {
      if (nativeClient) {
        const probe = await checkServerCompatibility();
        setServerProbe(probe);
        if (probe.reachable && probe.compatibility && !probe.compatibility.compatible) {
          setErrorText(
            `客户端版本 (${probe.clientVersion}) 与服务器协议版本 (${probe.compatibility.serverProtocolVersion ?? '未知'}) 不一致，请更新客户端或核对服务器地址。`,
          );
          return;
        }
      }
      if (stage === 'login') {
        await login(username.trim(), password);
      } else {
        const result = await registerAndLogin({
          username: username.trim(),
          password,
          nickname: nickname.trim(),
          email: showOptionalEmail && email.trim() ? email.trim() : null,
        });
        if (result?.loginRequired) {
          setStage('login');
          setErrorText(`账号已创建，请登录。${result.message}`);
        }
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '连接失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const displayName = profile?.nickname ?? profile?.username ?? '指挥官';

  return (
    <div
      className={`blc-auth-viewport ${isPreLoginGate ? 'sf-auth-stage--prelogin' : `sf-auth-stage--${stage}`}`}
      data-testid="auth-page"
    >
      <header className="sf-start-topbar">
        <div className="sf-start-logo">
          <BrandCrestSvg />
          <div className="sf-start-logo__copy">
            <h1 className="sf-start-logo__title">SparkField · 灵光之野</h1>
            <span className="sf-start-logo__season">S1 · 光锥之外</span>
          </div>
        </div>

        {isPreLoginGate ? (
          <button
            type="button"
            className="sf-start-logout-btn"
            disabled={loggingOut}
            onClick={() => void handleLogoutClick()}
            data-testid="start-gate-logout-btn"
          >
            {loggingOut ? '退出中…' : '退出登录'}
          </button>
        ) : null}
      </header>

      {isPreLoginGate ? (
        <div className="sf-start-bottom-dock">
          <div className="sf-start-account-plate" data-testid="start-gate-account-plate">
            <TacticianPortrait
              tacticianId={preferredTacticianId}
              size="sm"
              alt={displayName}
              className="sf-start-account-avatar"
            />
            <span className="sf-start-account-dot" aria-hidden="true" />
            <span className="sf-start-account-name">{displayName}</span>
          </div>

          <button
            type="button"
            className="sf-start-game-btn"
            onClick={() => {
              audioBus.emit('onUiFeedback', { kind: 'click' });
              enterGameFromStartScreen();
            }}
            data-testid="splash-enter-btn"
          >
            <span className="sf-start-game-btn__label">开始游戏</span>
          </button>
        </div>
      ) : null}

      {!isPreLoginGate && stage === 'intent' ? (
        <div className="sf-start-bottom-dock">
          <nav className="sf-auth-dual-dock" aria-label="选择启航入口">
            <button
              type="button"
              className="sf-auth-action-btn sf-auth-action-btn--gold"
              onClick={() => switchFormMode('login')}
              data-testid="auth-tab-login"
            >
              账号登录
            </button>

            <button
              type="button"
              className="sf-auth-action-btn sf-auth-action-btn--azure"
              onClick={() => switchFormMode('register')}
              data-testid="auth-tab-register"
            >
              注册新账号
            </button>
          </nav>
        </div>
      ) : null}

      {isModalOpen ? (
        <div
          className="sf-auth-modal-backdrop"
          onClick={() => {
            setStage('intent');
            setErrorText(null);
            setShowForgotHelp(false);
          }}
        >
          <section
            className="ui-metal-frame sf-auth-modal"
            aria-label={stage === 'login' ? '账号登录' : '注册新账号'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sf-auth-modal__top">
              <button
                type="button"
                className="sf-auth-back-link"
                onClick={() => {
                  setStage('intent');
                  setErrorText(null);
                  setShowForgotHelp(false);
                }}
              >
                ← 返回
              </button>

              <div className="sf-auth-switch" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={stage === 'login'}
                  className={`sf-auth-switch__btn ${
                    stage === 'login' ? 'sf-auth-switch__btn--active' : ''
                  }`.trim()}
                  onClick={() => switchFormMode('login')}
                  data-testid="auth-tab-login"
                >
                  账号登录
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={stage === 'register'}
                  className={`sf-auth-switch__btn ${
                    stage === 'register' ? 'sf-auth-switch__btn--active' : ''
                  }`.trim()}
                  onClick={() => switchFormMode('register')}
                  data-testid="auth-tab-register"
                >
                  注册新账号
                </button>
              </div>
            </div>

            {supersededBanner ? (
              <div className="blc-alert blc-alert--warning sf-auth-alert" data-testid="session-superseded-banner">
                <AlertIconSvg />
                <span className="sf-auth-alert__text">{supersededBanner}</span>
                <button
                  type="button"
                  className="blc-btn blc-btn--ghost blc-btn--xs"
                  onClick={() => {
                    audioBus.emit('onUiFeedback', { kind: 'click' });
                    dismissSupersededBanner();
                  }}
                >
                  关闭
                </button>
              </div>
            ) : null}

            {nativeClient && serverProbe && (!serverProbe.reachable || !serverProbe.compatibility?.compatible) ? (
              <div className="blc-alert blc-alert--warning sf-auth-alert" data-testid="native-server-version-banner">
                <AlertIconSvg />
                <span className="sf-auth-alert__text">
                  {!serverProbe.reachable
                    ? `${serverProbe.errorMessage ?? '无法连接默认服务器'}（${serverProbe.origin}）`
                    : `客户端 v${serverProbe.clientVersion} 与服务器协议 v${serverProbe.compatibility?.serverProtocolVersion ?? '?'} 不一致，请更新客户端。`}
                </span>
                <button
                  type="button"
                  className="blc-btn blc-btn--ghost blc-btn--xs"
                  onClick={() => setShowServerConfig((v) => !v)}
                >
                  {showServerConfig ? '收起' : '服务器'}
                </button>
              </div>
            ) : null}

            {nativeClient && showServerConfig ? (
              <div className="blc-alert sf-auth-alert" data-testid="native-server-config-panel">
                <input
                  type="text"
                  className="blc-input"
                  value={serverOriginDraft}
                  onChange={(e) => setServerOriginDraft(e.target.value)}
                  placeholder={resolveDefaultNativeServerOrigin()}
                />
                <button
                  type="button"
                  className="blc-btn blc-btn--primary blc-btn--xs"
                  onClick={() => void handleSaveServerOrigin()}
                >
                  测试并直连
                </button>
              </div>
            ) : null}

            <form className="blc-auth-form sf-auth-form" onSubmit={(e) => void handleSubmit(e)}>
              <label className="blc-field">
                <span className="blc-field__label">用户名</span>
                <input
                  type="text"
                  className="blc-input"
                  required
                  minLength={3}
                  maxLength={32}
                  autoComplete="username"
                  placeholder="3–32 位字母或数字"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  data-testid="auth-username-input"
                />
              </label>

              {stage === 'register' ? (
                <label className="blc-field">
                  <span className="blc-field__label">昵称</span>
                  <input
                    type="text"
                    className="blc-input"
                    required
                    minLength={1}
                    maxLength={24}
                    placeholder="输入昵称"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    data-testid="auth-nickname-input"
                  />
                </label>
              ) : null}

              <label className="blc-field">
                <span className="blc-field__label">密码</span>
                <input
                  type="password"
                  className="blc-input"
                  required
                  minLength={stage === 'register' ? 6 : 1}
                  maxLength={128}
                  autoComplete={stage === 'login' ? 'current-password' : 'new-password'}
                  placeholder={stage === 'register' ? '至少 6 位字符' : '输入密码'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-testid="auth-password-input"
                />
              </label>

              {stage === 'register' ? (
                showOptionalEmail ? (
                  <div className="sf-auth-optional-wrap">
                    <label className="blc-field sf-auth-optional-field">
                      <span className="blc-field__label">
                        邮箱 <small>选填</small>
                      </span>
                      <input
                        type="email"
                        className="blc-input"
                        placeholder="用于找回密码"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        data-testid="auth-email-input"
                      />
                    </label>
                    <button
                      type="button"
                      className="sf-auth-collapse-email"
                      onClick={() => {
                        audioBus.emit('onUiFeedback', { kind: 'toggle' });
                        setShowOptionalEmail(false);
                        setEmail('');
                      }}
                    >
                      收起
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="sf-auth-add-email-btn"
                    onClick={() => {
                      audioBus.emit('onUiFeedback', { kind: 'toggle' });
                      setShowOptionalEmail(true);
                    }}
                    data-testid="toggle-optional-email-btn"
                  >
                    <PlusIconSvg />
                    <span>选填邮箱</span>
                  </button>
                )
              ) : null}

              {errorText ? (
                <div className="blc-alert blc-alert--error sf-auth-alert" role="alert" data-testid="auth-error-msg">
                  <AlertIconSvg />
                  <span className="sf-auth-alert__text">{errorText}</span>
                </div>
              ) : null}

              <button
                type="submit"
                className="blc-btn blc-btn--primary blc-btn--block sf-auth-submit-btn"
                disabled={submitting}
                data-testid="auth-submit-btn"
              >
                {submitting
                  ? stage === 'login'
                    ? '登录中…'
                    : '注册中…'
                  : stage === 'login'
                    ? '登录'
                    : '注册并进入'}
              </button>
            </form>

            {stage === 'login' ? (
              <div className="sf-auth-modal__footer">
                <button
                  type="button"
                  className="blc-link-btn sf-auth-forgot-btn"
                  onClick={() => {
                    audioBus.emit('onUiFeedback', { kind: 'toggle' });
                    setShowForgotHelp((prev) => !prev);
                  }}
                  data-testid="forgot-password-help-btn"
                >
                  忘记密码
                </button>

                {showForgotHelp ? (
                  <div className="blc-help-note sf-auth-help-note" data-testid="forgot-password-help-box">
                    未绑定邮箱请联系管理员重置。
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
