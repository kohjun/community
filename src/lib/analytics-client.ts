"use client";
import type { PostHog } from "posthog-js";
import {
  sanitizeRoutePath,
  sanitizeTelemetryUrl,
  scrubSensitiveStrings,
  SENTRY_DATA_COLLECTION,
  type ObservabilityClientConfig,
} from "@/domain/observability";

export interface AnalyticsEventMap {
  home_banner_click: { posterId: string; slideIndex: number };
  home_quick_link_click: { destination: string; audience: "participant" | "host" };
  audience_mode_switch: { audience: "participant" | "host" };
  user_signed_up: { method: "email" | "onboarding"; hasInterests: boolean };
  comment_created: { boardKind: string; isReply: boolean; isAnonymous: boolean };
  event_viewed: {
    meetupType: "event" | "lightning";
    paid: boolean;
    external: boolean;
    isMember: boolean;
  };
  event_apply_submitted: { meetupType: "event" | "lightning"; paid: boolean };
  event_review_submitted: {
    meetupType: "event" | "lightning";
    rating: number;
    source: "modal" | "page";
  };
  share_clicked: { targetType: "post" | "event"; method: "web-share" | "copy" | "manual" };
  web_game_selected: { gameType: string };
  web_game_room_created: { gameType: string; fromTown: boolean };
  web_game_room_joined: { gameType: string; isHost: boolean };
  web_game_started: { gameType: string };
  web_game_switched: {
    fromGame: string;
    toGame: string;
    startImmediately: boolean;
    playerCount: number;
  };
  web_game_result_shared: {
    gameType: string;
    method: "web-share" | "download" | "copy-link";
  };
  game_guest_bridge_click: {
    gameType: string;
    action: "signup" | "browse-lightning";
  };
  search_suggestion_click: {
    source: "popular" | "recommended" | "placeholder";
  };
  snap_pang_round_completed: { roundKind: string; mode: string };
  post_published: { kind: string; category: string; isEdit: boolean };
  search_submitted: {
    type: string;
    hasCategory: boolean;
    hasDiscussionType: boolean;
    queryLengthBucket: "0" | "1-3" | "4-10" | "11+";
  };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

type DataLayerWindow = Window & { dataLayer?: Array<Record<string, unknown>> };

const GTM_CONVERSION_EVENTS = new Set<AnalyticsEventName>([
  "user_signed_up",
  "event_apply_submitted",
]);

let posthogInstance: PostHog | null = null;
let posthogLoading: Promise<PostHog | null> | null = null;
let identifiedDistinctId: string | null = null;
let optedOut = false;
let sentryBootstrapped = false;
let gtmBootstrapped = false;

function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === "undefined") return false;
  const dnt =
    navigator.doNotTrack ??
    (window as Window & { doNotTrack?: string }).doNotTrack ??
    (navigator as Navigator & { msDoNotTrack?: string }).msDoNotTrack;
  return dnt === "1" || dnt === "yes";
}

export async function ensureClientSentry(config: ObservabilityClientConfig): Promise<void> {
  if (!config.sentryDsn || sentryBootstrapped || typeof window === "undefined") return;
  sentryBootstrapped = true;
  try {
    const Sentry = await import("@sentry/nextjs");
    if (Sentry.getClient()) return;
    Sentry.init({
      dsn: config.sentryDsn,
      dataCollection: SENTRY_DATA_COLLECTION,
      environment: config.sentryEnvironment,
      ...(config.sentryRelease ? { release: config.sentryRelease } : {}),
      tracesSampleRate: config.sentryTracesSampleRate,
      beforeSend(event) {
        if (event.request) {
          if (event.request.url) {
            const cleanUrl = sanitizeTelemetryUrl(event.request.url);
            if (cleanUrl) event.request.url = cleanUrl;
            else delete event.request.url;
          }
          delete event.request.cookies;
          delete event.request.data;
          delete event.request.query_string;
          delete event.request.headers;
        }
        if (event.user) {
          delete event.user.email;
          delete event.user.ip_address;
          delete event.user.username;
        }
        if (typeof event.message === "string") {
          event.message = scrubSensitiveStrings(event.message);
        }
        if (event.exception?.values) {
          for (const item of event.exception.values) {
            if (typeof item.value === "string") item.value = scrubSensitiveStrings(item.value);
          }
        }
        return event;
      },
      beforeBreadcrumb(breadcrumb) {
        if (breadcrumb.category === "ui.input") return null;
        if (breadcrumb.data && typeof breadcrumb.data === "object") {
          const next: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(breadcrumb.data)) {
            const lower = key.toLowerCase();
            if (
              ["cookie", "authorization", "password", "token", "secret", "email", "phone"].includes(
                lower,
              )
            )
              continue;
            if (
              (lower === "url" || lower === "from" || lower === "to") &&
              typeof value === "string"
            ) {
              next[key] = sanitizeTelemetryUrl(value);
            } else if (typeof value === "string") {
              next[key] = scrubSensitiveStrings(value).slice(0, 200);
            } else if (typeof value === "number" || typeof value === "boolean") {
              next[key] = value;
            }
          }
          breadcrumb.data = next;
        }
        return breadcrumb;
      },
    });
  } catch {
    /* Client Sentry must never break page rendering. */
  }
}

export function captureClientException(error: unknown, tags: Record<string, string> = {}): void {
  if (typeof window === "undefined") return;
  void import("@sentry/nextjs")
    .then((Sentry) => {
      if (!Sentry.getClient()) return;
      Sentry.withScope((scope) => {
        for (const [key, value] of Object.entries(tags)) scope.setTag(key, value);
        Sentry.captureException(error);
      });
    })
    .catch(() => undefined);
}

export async function initPostHog(config: ObservabilityClientConfig): Promise<PostHog | null> {
  if (typeof window === "undefined" || !config.posthogKey || optedOut) return null;
  if (posthogInstance) return posthogInstance;
  if (posthogLoading) return posthogLoading;

  posthogLoading = import("posthog-js")
    .then(({ default: posthog }) => {
      if (optedOut) return null;
      posthog.init(config.posthogKey!, {
        api_host: config.posthogProxyPath,
        ui_host: config.posthogUiHost,
        person_profiles: "identified_only",
        persistence: "localStorage",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_external_dependency_loading: true,
        advanced_disable_feature_flags_on_first_load: true,
        mask_all_text: true,
        mask_all_element_attributes: true,
        respect_dnt: true,
        sanitize_properties(properties) {
          const next = { ...properties };
          if (typeof next.$current_url === "string") {
            next.$current_url = sanitizeTelemetryUrl(next.$current_url) ?? "/";
          }
          if (typeof next.$pathname === "string") {
            next.$pathname = sanitizeRoutePath(next.$pathname);
          }
          if (typeof next.$referrer === "string") {
            next.$referrer = sanitizeTelemetryUrl(next.$referrer) ?? "";
          }
          return next;
        },
      });
      posthogInstance = posthog;
      return posthog;
    })
    .catch(() => null);

  return posthogLoading;
}

export function initGoogleTagManager(gtmId: string | null): boolean {
  if (typeof window === "undefined" || !gtmId || optedOut || isDoNotTrackEnabled()) return false;
  if (gtmBootstrapped) return true;
  if (!/^GTM-[A-Z0-9]{4,16}$/.test(gtmId)) return false;
  gtmBootstrapped = true;
  try {
    const win = window as DataLayerWindow;
    win.dataLayer = win.dataLayer ?? [];
    win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    if (!document.getElementById("sliper-gtm")) {
      const script = document.createElement("script");
      script.id = "sliper-gtm";
      script.async = true;
      script.fetchPriority = "low";
      script.referrerPolicy = "no-referrer";
      script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
      document.head.appendChild(script);
    }
    return true;
  } catch {
    gtmBootstrapped = false;
    return false;
  }
}

export function pushGtmPageview(pathname: string): void {
  if (optedOut || !gtmBootstrapped || typeof window === "undefined") return;
  try {
    const cleanPath = sanitizeRoutePath(pathname);
    const win = window as DataLayerWindow;
    win.dataLayer = win.dataLayer ?? [];
    win.dataLayer.push({
      event: "sliper_page_view",
      page_path: cleanPath,
      page_location: `${window.location.origin}${cleanPath}`,
    });
  } catch {
    /* Never block navigation on GTM errors. */
  }
}

/** Links an opaque non-PII profile publicId to PostHog without sending email/phone/nickname. */
export function identifyAnalyticsUser(distinctId: string): void {
  if (optedOut || !posthogInstance || !distinctId) return;
  if (identifiedDistinctId === distinctId) return;
  try {
    posthogInstance.identify(distinctId);
    identifiedDistinctId = distinctId;
  } catch {
    /* Never throw on analytics identity updates. */
  }
}

/** Clears PostHog distinct ID on logout so shared devices never mix member sessions. */
export function resetAnalyticsUser(): void {
  identifiedDistinctId = null;
  if (!posthogInstance) return;
  try {
    posthogInstance.reset();
  } catch {
    /* Never throw on analytics reset. */
  }
}

export function setAnalyticsOptOut(excluded: boolean): void {
  optedOut = excluded;
  if (!posthogInstance) return;
  try {
    if (excluded) posthogInstance.opt_out_capturing();
    else posthogInstance.opt_in_capturing();
  } catch {
    /* Analytics state changes must never throw. */
  }
}

export function trackPageview(pathname: string): void {
  if (optedOut || !posthogInstance || typeof window === "undefined") return;
  try {
    const cleanPath = sanitizeRoutePath(pathname);
    posthogInstance.capture("$pageview", {
      $current_url: `${window.location.origin}${cleanPath}`,
      $pathname: cleanPath,
    });
  } catch {
    /* Never block navigation on analytics errors. */
  }
}

export function trackEvent<K extends AnalyticsEventName>(
  event: K,
  properties: AnalyticsEventMap[K],
): void {
  if (optedOut) return;
  if (posthogInstance) {
    try {
      posthogInstance.capture(event, properties);
    } catch {
      /* Never block user interactions on analytics errors. */
    }
  }
  if (gtmBootstrapped && GTM_CONVERSION_EVENTS.has(event) && typeof window !== "undefined") {
    try {
      const win = window as DataLayerWindow;
      win.dataLayer = win.dataLayer ?? [];
      win.dataLayer.push({ event, ...properties });
    } catch {
      /* Never block user interactions on GTM errors. */
    }
  }
}
