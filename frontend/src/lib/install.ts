/**
 * Instalación de la PWA. Chrome/Android avisa con `beforeinstallprompt`, que
 * puede llegar antes de que monte React: por eso se escucha desde main.tsx.
 * iOS no tiene instalador, solo se pueden mostrar los pasos.
 */

import { useSyncExternalStore } from 'react';

const DISMISSED_KEY = 'fr_install_dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** 'prompt': hay instalador nativo · 'ios': pasos manuales · null: no se puede o ya está instalada. */
export type InstallMode = 'prompt' | 'ios' | null;

interface InstallState {
  mode: InstallMode;
  /** Si corresponde ofrecerla sola: celular y sin "Ahora no" en este dispositivo. */
  shouldOffer: boolean;
}

const isIos =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPadOS se identifica como Mac
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isMobile = isIos || /Android/.test(navigator.userAgent);

let deferred: BeforeInstallPromptEvent | null = null;
let installed =
  window.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true);

function computeState(): InstallState {
  const mode: InstallMode = installed ? null : deferred ? 'prompt' : isIos ? 'ios' : null;
  return {
    mode,
    shouldOffer: mode !== null && isMobile && localStorage.getItem(DISMISSED_KEY) === null,
  };
}

let state = computeState();
const listeners = new Set<() => void>();

function refresh(): void {
  state = computeState();
  listeners.forEach((notify) => notify());
}

/** Registrar una sola vez, antes de renderizar la app. */
export function listenForInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    refresh();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    refresh();
  });
}

/** No volver a ofrecerla sola en este dispositivo. */
export function dismissInstall(): void {
  localStorage.setItem(DISMISSED_KEY, '1');
  refresh();
}

/** Abre el instalador del navegador. El evento sirve una sola vez. */
export async function promptInstall(): Promise<void> {
  const event = deferred;
  if (!event) return;
  deferred = null;
  try {
    await event.prompt();
    await event.userChoice;
  } finally {
    dismissInstall();
  }
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function useInstall(): InstallState {
  return useSyncExternalStore(subscribe, () => state);
}
