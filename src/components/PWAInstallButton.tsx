import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Share, PlusSquare, Smartphone, Check, X, WifiOff, MoreVertical, ExternalLink } from 'lucide-react';
import { usePWAInstall, useOnlineStatus, KAI_CHAT_APK_DOWNLOAD_URL } from '../utils/pwa';
import { useBackHandler } from '../utils/backHistory';

interface PWAInstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({ open, isIOS, onClose }) => {
  useBackHandler(open, onClose, 'pwa-install-guide');

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[10020] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm glass-modal p-5 space-y-4 text-[#F5F5F7]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-[12px] bg-[#0A84FF]/20 border border-[#64D2FF]/35 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#64D2FF]" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.02em]">Install Kai Chat</h3>
                  <p className="text-[11px] text-[#F5F5F7]/65">
                    {isIOS ? 'iPhone & iPad (Safari)' : 'Add to your home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/16 border border-white/12 flex items-center justify-center text-[#F5F5F7]/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-[#F5F5F7]/85">
                <div className="flex items-start gap-3 p-3 rounded-[16px] bg-white/6 border border-white/10">
                  <div className="w-7 h-7 rounded-full bg-[#0A84FF]/22 border border-[#64D2FF]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Share className="w-3.5 h-3.5 text-[#64D2FF]" />
                  </div>
                  <p className="leading-relaxed">
                    Tap the <strong className="text-white">Share</strong> button at the bottom of Safari.
                  </p>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-[16px] bg-white/6 border border-white/10">
                  <div className="w-7 h-7 rounded-full bg-[#30D158]/20 border border-[#30D158]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <PlusSquare className="w-3.5 h-3.5 text-[#30D158]" />
                  </div>
                  <p className="leading-relaxed">
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then tap <strong className="text-white">Add</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-[#F5F5F7]/85">
                <div className="flex items-start gap-3 p-3 rounded-[16px] bg-white/6 border border-white/10">
                  <div className="w-7 h-7 rounded-full bg-[#0A84FF]/22 border border-[#64D2FF]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <MoreVertical className="w-3.5 h-3.5 text-[#64D2FF]" />
                  </div>
                  <p className="leading-relaxed">
                    Open your browser menu (three dots or address bar install icon).
                  </p>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-[16px] bg-white/6 border border-white/10">
                  <div className="w-7 h-7 rounded-full bg-[#30D158]/20 border border-[#30D158]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Download className="w-3.5 h-3.5 text-[#30D158]" />
                  </div>
                  <p className="leading-relaxed">
                    Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong> for full-screen standalone mode without the browser bar.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 text-xs font-semibold glass-btn-primary cursor-pointer"
            >
              Got it
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

interface PWAInstallButtonProps {
  variant?: 'settings-row' | 'compact' | 'header';
  onStatusChange?: (message: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'settings-row',
  onStatusChange,
}) => {
  const { canPrompt, isInstalled, isIOS, isAndroid, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [showAndroidTip, setShowAndroidTip] = useState(false);

  const handleClick = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onStatusChange?.('Kai Chat installed! Launch it from your home screen.');
      }
      return;
    }
    if (isAndroid) {
      setShowAndroidTip((prev) => !prev);
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'header') {
    if (isInstalled) return null;
    if (!canPrompt && !isAndroid) return null;

    return (
      <div className="relative w-full">
        <button
          type="button"
          onClick={handleClick}
          className="w-full h-9 px-3.5 rounded-full bg-white/10 hover:bg-white/18 backdrop-blur-xl border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_16px_rgba(10,132,255,0.25)] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.97]"
        >
          <Download className="w-3.5 h-3.5 text-[#64D2FF] shrink-0" />
          <span>Install App</span>
        </button>

        <AnimatePresence>
          {showAndroidTip && !canPrompt && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              className="mt-2 px-3 py-2.5 rounded-[16px] bg-[#141724]/96 backdrop-blur-2xl border border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.6)] text-[11.5px] text-[#F5F5F7]/90 flex items-start justify-between gap-2 text-left"
            >
              <span className="leading-snug flex items-start gap-1.5">
                <MoreVertical className="w-3.5 h-3.5 text-[#64D2FF] shrink-0 mt-0.5" />
                <span>
                  Tap Chrome menu (<strong className="text-white">&#8942;</strong>) → <strong className="text-white">&ldquo;Install app&rdquo;</strong>
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowAndroidTip(false)}
                aria-label="Close hint"
                className="text-white/55 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  if (variant === 'compact') {
    if (isInstalled) return null;

    if (canPrompt) {
      return (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-xl border border-white/24 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_16px_rgba(10,132,255,0.24)] text-xs font-semibold text-white cursor-pointer transition-all active:scale-[0.97]"
        >
          <Download className="w-3.5 h-3.5 text-[#64D2FF]" />
          <span>Install App</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/6 border border-white/12 text-[11px] font-medium text-[#F5F5F7]/70">
          <Share className="w-3 h-3 text-[#64D2FF] shrink-0" />
          <span>iPhone: Share → Add to Home Screen</span>
        </span>
      );
    }

    if (isAndroid) {
      return (
        <div className="relative inline-flex flex-col items-center">
          <button
            type="button"
            onClick={() => setShowAndroidTip((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 backdrop-blur-xl border border-white/20 text-xs font-semibold text-white cursor-pointer transition-all active:scale-[0.97]"
          >
            <Download className="w-3.5 h-3.5 text-[#64D2FF]" />
            <span>Install App</span>
          </button>

          <AnimatePresence>
            {showAndroidTip && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="mt-2 max-w-[260px] px-3 py-2 rounded-[14px] bg-[#141724]/96 backdrop-blur-2xl border border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.65)] text-[11px] text-[#F5F5F7]/90 flex items-center gap-2 text-left"
              >
                <MoreVertical className="w-3.5 h-3.5 text-[#64D2FF] shrink-0" />
                <span className="leading-snug">
                  Chrome menu (<strong className="text-white">&#8942;</strong>) → <strong className="text-white">&ldquo;Install app&rdquo;</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowAndroidTip(false)}
                  aria-label="Close hint"
                  className="text-white/55 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    return null;
  }

  return (
    <>
      <div className="px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[12px] bg-[#0A84FF]/18 border border-[#64D2FF]/25 flex items-center justify-center shrink-0">
            {isInstalled ? (
              <Check className="w-4 h-4 text-[#30D158]" />
            ) : (
              <Smartphone className="w-4 h-4 text-[#64D2FF]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#F5F5F7]">
              {isInstalled ? 'Installed as App' : 'Install App'}
            </p>
            <p className="text-[11px] text-[#F5F5F7]/60">
              {isInstalled
                ? 'Running in full-screen standalone mode'
                : !canPrompt && isIOS
                ? 'iPhone: Share → Add to Home Screen'
                : !canPrompt && isAndroid
                ? 'Chrome menu → "Install app"'
                : 'Add to your home screen for full-screen mode & alerts'}
            </p>
          </div>
        </div>

        {!isInstalled && canPrompt && (
          <button
            type="button"
            onClick={handleClick}
            className="px-3.5 py-1.5 rounded-full bg-[#0A84FF]/22 hover:bg-[#0A84FF]/34 border border-[#64D2FF]/35 text-xs font-semibold text-[#64D2FF] hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install App</span>
          </button>
        )}

        {!isInstalled && !canPrompt && (
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/16 text-[11px] font-semibold text-[#F5F5F7]/80 hover:text-white cursor-pointer shrink-0 transition-colors"
          >
            How to
          </button>
        )}
      </div>

      <PWAInstallGuideModal open={showGuide} isIOS={isIOS} onClose={() => setShowGuide(false)} />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          key="offline-indicator"
          initial={{ opacity: 0, y: -24, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          role="status"
          aria-live="polite"
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[10010] pointer-events-none px-3.5 py-1.5 rounded-full bg-[#1C1214]/90 backdrop-blur-xl border border-[#FF453A]/45 shadow-[0_8px_28px_rgba(0,0,0,0.55)] flex items-center gap-2 text-[11.5px] font-semibold text-[#FFD2CF] whitespace-nowrap"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#FF6961] shrink-0" />
          <span>You&rsquo;re offline — reconnecting</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface APKDownloadButtonProps {
  variant?: 'settings-row' | 'compact';
}

export const APKDownloadButton: React.FC<APKDownloadButtonProps> = ({
  variant = 'settings-row',
}) => {
  if (variant === 'compact') {
    return (
      <a
        href={KAI_CHAT_APK_DOWNLOAD_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#30D158]/12 hover:bg-[#30D158]/22 border border-[#30D158]/30 text-xs font-semibold text-[#7CE599] hover:text-white cursor-pointer transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Android APK</span>
      </a>
    );
  }

  return (
    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-[12px] bg-[#30D158]/16 border border-[#30D158]/25 flex items-center justify-center shrink-0">
          <Download className="w-4 h-4 text-[#30D158]" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[#F5F5F7]">Download Android APK</p>
          <p className="text-[11px] text-[#F5F5F7]/60">
            Get the Kai Chat APK installer for Android
          </p>
        </div>
      </div>

      <a
        href={KAI_CHAT_APK_DOWNLOAD_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="px-3.5 py-1.5 rounded-full bg-[#30D158]/18 hover:bg-[#30D158]/28 border border-[#30D158]/35 text-xs font-semibold text-[#7CE599] hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
      >
        <span>APK</span>
        <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  );
};
