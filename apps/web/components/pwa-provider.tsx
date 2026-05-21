"use client";

import { useEffect } from "react";

type BeforeInstallPromptEventLike = Event & {
  prompt?: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
};

function computeInstalledState() {
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (window.navigator as any).standalone === true
  );
}

async function computePushState() {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return {
      supportsPush: false,
      isPushSubscribed: false,
    };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    return {
      supportsPush: true,
      isPushSubscribed: Boolean(subscription),
    };
  } catch {
    return {
      supportsPush: true,
      isPushSubscribed: false,
    };
  }
}

async function publishState(partial?: Record<string, boolean | undefined>) {
  const win = window as any;
  const pushState = await computePushState();
  win.__linguaPwaState = {
    canInstall: Boolean(win.__linguaInstallPrompt),
    isInstalled: computeInstalledState(),
    isOnline: navigator.onLine,
    supportsPush: pushState.supportsPush,
    isPushSubscribed:
      partial?.isPushSubscribed ??
      win.__linguaPwaState?.isPushSubscribed ??
      pushState.isPushSubscribed,
    serviceWorkerReady:
      partial?.serviceWorkerReady ??
      win.__linguaPwaState?.serviceWorkerReady ??
      Boolean(navigator.serviceWorker?.controller),
    ...win.__linguaPwaState,
    ...partial,
  };

  window.dispatchEvent(new Event("lingua:pwa-state"));
}

export function PwaProvider() {
  useEffect(() => {
    let mounted = true;

    const registerServiceWorker = async () => {
      if (!("serviceWorker" in navigator)) {
        publishState({ serviceWorkerReady: false });
        return;
      }

      try {
        await navigator.serviceWorker.register("/sw.js");
        if (mounted) {
          publishState({ serviceWorkerReady: true });
        }
      } catch {
        if (mounted) {
          publishState({ serviceWorkerReady: false });
        }
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      const promptEvent = event as BeforeInstallPromptEventLike;
      if (typeof (promptEvent as any).preventDefault === "function") {
        (promptEvent as any).preventDefault();
      }
      (window as any).__linguaInstallPrompt = promptEvent;
      publishState();
    };

    const handleInstalled = () => {
      (window as any).__linguaInstallPrompt = null;
      publishState({ canInstall: false, isInstalled: true });
    };

    const handleOnlineState = () => publishState();
    const handleVisibility = () => publishState();

    registerServiceWorker();
    publishState();

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("online", handleOnlineState);
    window.addEventListener("offline", handleOnlineState);
    window.addEventListener("focus", handleVisibility);

    return () => {
      mounted = false;
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("online", handleOnlineState);
      window.removeEventListener("offline", handleOnlineState);
      window.removeEventListener("focus", handleVisibility);
    };
  }, []);

  return null;
}
