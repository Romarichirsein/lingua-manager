"use client";

import { useEffect, useState } from "react";

type NotificationPermissionState = NotificationPermission | "unsupported";

type BrowserPwaState = {
  canInstall: boolean;
  isInstalled: boolean;
  isOnline: boolean;
  serviceWorkerReady: boolean;
  notificationPermission: NotificationPermissionState;
  supportsPush: boolean;
  isPushSubscribed: boolean;
};

type BeforeInstallPromptEventLike = Event & {
  prompt?: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
};

declare global {
  interface Window {
    __linguaPwaState?: Partial<BrowserPwaState>;
    __linguaInstallPrompt?: BeforeInstallPromptEventLike | null;
  }
}

const DEFAULT_STATE: BrowserPwaState = {
  canInstall: false,
  isInstalled: false,
  isOnline: true,
  serviceWorkerReady: false,
  notificationPermission: "unsupported",
  supportsPush: false,
  isPushSubscribed: false,
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

function readBrowserState(): BrowserPwaState {
  if (typeof window === "undefined") {
    return DEFAULT_STATE;
  }

  return {
    ...DEFAULT_STATE,
    ...window.__linguaPwaState,
    isOnline: navigator.onLine,
    notificationPermission:
      typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission,
  };
}

export function usePwa() {
  const [state, setState] = useState<BrowserPwaState>(DEFAULT_STATE);

  useEffect(() => {
    const sync = () => setState(readBrowserState());
    sync();
    window.addEventListener("lingua:pwa-state", sync);
    return () => window.removeEventListener("lingua:pwa-state", sync);
  }, []);

  const requestInstall = async () => {
    const promptEvent = window.__linguaInstallPrompt;
    if (!promptEvent?.prompt) {
      return null;
    }

    await promptEvent.prompt();
    const choice = await promptEvent.userChoice?.catch(() => null);
    window.__linguaInstallPrompt = null;
    window.dispatchEvent(new Event("lingua:pwa-state"));
    return choice;
  };

  const requestNotificationPermission = async () => {
    if (typeof Notification === "undefined") {
      return "unsupported";
    }

    const permission = await Notification.requestPermission();
    window.dispatchEvent(new Event("lingua:pwa-state"));
    return permission;
  };

  const subscribeToPush = async () => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      throw new Error("Push navigateur non supporte.");
    }

    const permission =
      typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();

    if (permission !== "granted") {
      throw new Error("La permission navigateur n'est pas accordee.");
    }

    const publicKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;
    if (!publicKey) {
      throw new Error("NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY est manquante.");
    }

    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    if (existing) {
      window.dispatchEvent(new Event("lingua:pwa-state"));
      return existing;
    }

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });

    window.dispatchEvent(new Event("lingua:pwa-state"));
    return subscription;
  };

  const unsubscribeFromPush = async () => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return false;
    }

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      window.dispatchEvent(new Event("lingua:pwa-state"));
      return false;
    }

    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    window.dispatchEvent(new Event("lingua:pwa-state"));
    return endpoint;
  };

  const previewPushNotification = async (payload?: {
    title?: string;
    body?: string;
    url?: string;
  }) => {
    if (!("serviceWorker" in navigator)) {
      throw new Error("Service worker indisponible.");
    }

    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({
      type: "LINGUA_SHOW_NOTIFICATION",
      payload: {
        title: payload?.title || "LinguaManager",
        body: payload?.body || "Notification de previsualisation",
        url: payload?.url || "/dashboard/notifications",
      },
    });
  };

  return {
    ...state,
    requestInstall,
    requestNotificationPermission,
    subscribeToPush,
    unsubscribeFromPush,
    previewPushNotification,
  };
}
