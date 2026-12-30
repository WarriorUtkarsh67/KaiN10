import { useEffect, useRef } from 'react';

interface BackEntry {
  id: string;
  label: string;
  close: () => void;
}

const EXIT_WINDOW_MS = 2500;

const stack: BackEntry[] = [];
let listenerAttached = false;
let rootInitialized = false;
let guardArmed = false;
let pushedEntries = 0; // Exact count of entries pushed ABOVE the browser's original entry
let pendingPopDelta = 0;
let flushTimer: number | null = null;
let skipPopEvents = 0;
let lastExitWarningAt = 0;
let idCounter = 0;
let baseUrl = '';
let exitWarningListener: (() => void) | null = null;

function getBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  if (!baseUrl) {
    baseUrl = `${window.location.pathname}${window.location.search}`;
  }
  return baseUrl;
}

function clearFlushTimer() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
}

function ensureRootState() {
  if (typeof window === 'undefined' || rootInitialized) return;
  rootInitialized = true;
  try {
    const existing = window.history.state;
    if (!existing || (!existing.__kaiRoot && !existing.__kaiGuard && !existing.__kaiLayer)) {
      window.history.replaceState({ __kaiRoot: true }, '', getBaseUrl());
    }
  } catch {
    // Ignore restricted history environments
  }
}

function armGuard() {
  if (typeof window === 'undefined' || guardArmed) return;
  ensureRootState();
  try {
    window.history.pushState({ __kaiGuard: true }, '', `${getBaseUrl()}#app`);
    guardArmed = true;
    pushedEntries += 1;
  } catch {
    // Ignore restricted history environments
  }
}

function pushLayerEntry(label: string, entryId: string) {
  if (typeof window === 'undefined') return;
  ensureRootState();
  // Ensure the guard entry sits underneath all pushed layer entries
  if (!guardArmed) {
    armGuard();
  }
  try {
    const safeLabel = label.replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'view';
    window.history.pushState(
      { __kaiLayer: true, entryId, depth: stack.length },
      '',
      `${getBaseUrl()}#${safeLabel}`
    );
    pushedEntries += 1;
  } catch {
    // Ignore restricted history environments
  }
}

function scheduleHistoryRewind(steps: number) {
  if (typeof window === 'undefined' || steps <= 0) return;
  pendingPopDelta += steps;
  clearFlushTimer();
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    // Never rewind past the guard entry (keep at least 1 entry if guard is armed)
    const maxSafe = guardArmed ? Math.max(0, pushedEntries - 1) : pushedEntries;
    const safeDelta = Math.min(pendingPopDelta, maxSafe);
    pendingPopDelta = 0;
    if (safeDelta <= 0) return;

    skipPopEvents += 1;
    pushedEntries = Math.max(0, pushedEntries - safeDelta);
    try {
      window.history.go(-safeDelta);
    } catch {
      skipPopEvents = Math.max(0, skipPopEvents - 1);
      pushedEntries += safeDelta;
    }
  }, 60);
}

function handleUserGesture() {
  if (!guardArmed && stack.length === 0) {
    armGuard();
  }
}

function handlePopState() {
  if (skipPopEvents > 0) {
    skipPopEvents -= 1;
    return;
  }

  // Browser popped 1 real entry via phone/browser Back button
  pushedEntries = Math.max(0, pushedEntries - 1);
  clearFlushTimer();
  pendingPopDelta = 0;

  // Case 1: An in-app screen, chat, tab, modal, or sheet is open → close ONLY the top one.
  // Intentionally do NOT call pushState here so Chromium never flags deeper entries as skippable.
  if (stack.length > 0) {
    const top = stack.pop();
    if (pushedEntries === 0) {
      guardArmed = false;
    }
    if (top) {
      try {
        top.close();
      } catch {
        // Keep history healthy even if a close callback throws
      }
    }
    return;
  }

  // Case 2: At the root Chats screen — guard was just popped.
  guardArmed = false;
  const now = Date.now();
  if (now - lastExitWarningAt < EXIT_WINDOW_MS) {
    // Second Back press within window → allow browser to exit naturally
    lastExitWarningAt = 0;
    return;
  }

  // First Back press on home screen → warn user and re-arm once
  lastExitWarningAt = now;
  try {
    exitWarningListener?.();
  } catch {
    // Ignore listener error
  }
  armGuard();
}

function ensureListeners() {
  if (typeof window === 'undefined' || listenerAttached) return;
  listenerAttached = true;
  ensureRootState();
  window.addEventListener('popstate', handlePopState);
  window.addEventListener('pointerdown', handleUserGesture, { passive: true });
  window.addEventListener('keydown', handleUserGesture, { passive: true });
}

/**
 * Installs the root Back-button guard & registers a callback to show
 * a subtle "Press back again to exit" toast on the home screen.
 */
export function useRootBackGuard(onExitWarning: () => void): void {
  const warningRef = useRef(onExitWarning);

  useEffect(() => {
    warningRef.current = onExitWarning;
  }, [onExitWarning]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    ensureListeners();
    exitWarningListener = () => warningRef.current();
    return () => {
      exitWarningListener = null;
    };
  }, []);
}

/**
 * Registers an in-app screen, modal, sheet, or tab layer with the phone/browser
 * Back button using 1-to-1 user-gesture history entries (no pushState inside
 * popstate while unwinding layers, so mobile Chrome never skips entries or exits).
 */
export function useBackHandler(
  isOpen: boolean,
  onClose: () => void,
  label = 'view'
): void {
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

    ensureListeners();

    const id = idRef.current;
    // Reuse a pending rewind slot (e.g., rapid swap from one view/modal to another)
    // so history depth always stays strictly 1-to-1 with open stack entries.
    const reusePendingSlot = pendingPopDelta > 0;
    if (reusePendingSlot) {
      pendingPopDelta -= 1;
      if (pendingPopDelta === 0) clearFlushTimer();
    }

    const existingIdx = stack.findIndex((entry) => entry.id === id);
    if (existingIdx === -1) {
      stack.push({
        id,
        label,
        close: () => onCloseRef.current(),
      });
      if (!reusePendingSlot) {
        pushLayerEntry(label, id);
      }
    }

    return () => {
      const idx = stack.findIndex((entry) => entry.id === id);
      if (idx !== -1) {
        // Closed via in-app button (NOT via phone Back, which already popped it)
        stack.splice(idx, 1);
        scheduleHistoryRewind(1);
      }
    };
  }, [isOpen]);
}
