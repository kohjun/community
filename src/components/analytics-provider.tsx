"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { ObservabilityClientConfig } from "@/domain/observability";
import {
  ensureClientSentry,
  identifyAnalyticsUser,
  initGoogleTagManager,
  initPostHog,
  pushGtmPageview,
  resetAnalyticsUser,
  setAnalyticsOptOut,
  trackPageview,
} from "@/lib/analytics-client";
import { useSession } from "./session-provider";

/**
 * Runtime observability bootstrapper.
 * - Initializes client Sentry if supplied via runtime server config.
 * - Initializes PostHog in minimum-burden mode (session replay OFF, autocapture OFF, pageleave OFF, no cookies).
 * - Initializes Google Tag Manager (GTM -> GA4) only in cloud production for non-excluded visitors.
 * - Links anonymous non-PII publicId via identify() on login and resets on logout.
 */
export function AnalyticsProvider({ config }: { config: ObservabilityClientConfig }) {
  const pathname = usePathname();
  const { session, ready } = useSession();
  const lastPosthogPath = useRef<string>("");
  const lastGtmPath = useRef<string>("");
  const posthogReady = useRef(false);
  const gtmReady = useRef(false);
  const wasAuthenticated = useRef(false);

  const excluded = Boolean(session?.role || session?.analyticsExcluded);

  useEffect(() => {
    if (config.sentryDsn) void ensureClientSentry(config);
  }, [config]);

  useEffect(() => {
    setAnalyticsOptOut(excluded);
    if (!ready) return;

    if (excluded) {
      if (wasAuthenticated.current) {
        wasAuthenticated.current = false;
        resetAnalyticsUser();
      }
      return;
    }

    if (config.gtmId && !gtmReady.current) {
      gtmReady.current = initGoogleTagManager(config.gtmId);
      if (gtmReady.current && pathname) {
        // Initial GTM load already records the landing URL (preserving UTM parameters);
        // record the current path so only subsequent SPA navigations emit virtual pageviews.
        lastGtmPath.current = pathname;
      }
    }

    if (!config.posthogKey) return;
    let active = true;
    void initPostHog(config).then((client) => {
      if (!active || !client) return;
      posthogReady.current = true;
      if (session?.authenticated && session.analyticsId) {
        wasAuthenticated.current = true;
        identifyAnalyticsUser(session.analyticsId);
      } else if (wasAuthenticated.current) {
        wasAuthenticated.current = false;
        resetAnalyticsUser();
      }
      if (pathname && lastPosthogPath.current !== pathname) {
        lastPosthogPath.current = pathname;
        trackPageview(pathname);
      }
    });
    return () => {
      active = false;
    };
  }, [config, excluded, ready, pathname, session?.authenticated, session?.analyticsId]);

  useEffect(() => {
    if (!ready || excluded || !posthogReady.current) return;
    if (session?.authenticated && session.analyticsId) {
      wasAuthenticated.current = true;
      identifyAnalyticsUser(session.analyticsId);
    } else if (wasAuthenticated.current && !session?.authenticated) {
      wasAuthenticated.current = false;
      resetAnalyticsUser();
    }
  }, [ready, excluded, session?.authenticated, session?.analyticsId]);

  useEffect(() => {
    if (excluded || !pathname) return;
    if (posthogReady.current && lastPosthogPath.current !== pathname) {
      lastPosthogPath.current = pathname;
      trackPageview(pathname);
    }
    if (gtmReady.current && lastGtmPath.current !== pathname) {
      lastGtmPath.current = pathname;
      pushGtmPageview(pathname);
    }
  }, [pathname, excluded]);

  return null;
}
