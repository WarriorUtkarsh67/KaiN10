import { useEffect, useRef } from 'react';

interface BackEntry {
  id: string;
  close: () => void;
}

const stack: BackEntry[] = [];
let listenerAttached = false;
let sentinelActive = false;
let skipPopCount = 0;
let releaseTimer: number | null = null;
let idCounter = 0;

function cancelPendingRelease() {
  if (releaseTimer !== null) {
    window.clearTimeout(releaseTimer);
    releaseTimer = null;
  }
}

function pushSentinel() {
  if (typeof window === 'undefined' || sentinelActive) return;
  try {
    window.history.pushState({ __kaiChatSentinel: true, n: ++idCounter }, '');
    sentinelActive = true;
  } catch {
    // Ignore restricted history environments
  }
}

function scheduleReleaseIfEmpty() {
  if (typeof window === 'undefined') return;
  if (stack.length > 0 || !sentinelActive) return;
  cancelPendingRelease();
  releaseTimer = window.setTimeout(() => {
    releaseTimer = null;
    if (stack.length === 0 && sentinelActive) {
      sentinelActive = false;
      skipPopCount += 1;
      try {
        window.history.back();
      } catch {
        skipPopCount = Math.max(0, skipPopCount - 1);
      }
    }
  }, 80);
}

function handlePopState() {
  if (skipPopCount > 0) {
    skipPopCount -= 1;
    return;
  }

  // The browser just popped the active sentinel entry.
  sentinelActive = false;
  cancelPendingRelease();

  if (stack.length === 0) {
    return;
  }

  const top = stack.pop();
  if (top) {
    try {
      top.close();
    } catch {
      // Never leave history broken if a close callback throws
    }
  }

  // Re-arm immediately if deeper in-app views remain open beneath the one we just closed.
  if (stack.length > 0) {
    pushSentinel();
  }
}

function ensureListener() {
  if (typeof window === 'undefined' || listenerAttached) return;
  window.addEventListener('popstate', handlePopState);
  listenerAttached = true;
}

/**
 * Registers an in-app screen, modal, sheet, or tab layer with the browser/hardware
 * Back button using a single debounced history sentinel (safe under StrictMode
 * and simultaneous React state updates).
 */
export function useBackHandler(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  const idRef = useRef<string>('');

  if (!idRef.current) {
    idRef.current = `back-${++idCounter}`;
  }

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    ensureListener();
    cancelPendingRelease();

    const id = idRef.current;
    // Remove any duplicate before pushing to the top (LIFO order)
    const existingIdx = stack.findIndex((entry) => entry.id === id);
    if (existingIdx !== -1) stack.splice(existingIdx, 1);

    stack.push({
      id,
      close: () => onCloseRef.current(),
    });

    pushSentinel();

    return () => {
      const idx = stack.findIndex((entry) => entry.id === id);
      if (idx !== -1) {
        stack.splice(idx, 1);
      }
      scheduleReleaseIfEmpty();
    };
  }, [isOpen]);
}
