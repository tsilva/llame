"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const origin = "https://llame.tsilva.eu";

export default function PublicAnalytics({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const lastPage = useRef<string | null>(null);

  useEffect(() => {
    if (location.origin !== origin || !/^G-[A-Z0-9]+$/.test(measurementId) ||
        navigator.doNotTrack === "1" || ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)) {
      return;
    }

    // Chat replaces its history entry when a user picks a model. A custom
    // model name, a chat title and the launch query must never enter GA.
    const page = pathname === "/" ? "/" : /^\/chat(?:\/|$)/.test(pathname) ? "/chat" : null;
    if (!page || page === lastPage.current) return;
    const fields = {
      page_location: origin + page,
      page_referrer: lastPage.current ? origin + lastPage.current : "",
      page_title: page === "/" ? "LLAME" : "LLAME Chat",
    };

    if (!window.gtag) {
      const browser = window as Window & { dataLayer?: IArguments[] };
      const queue = browser.dataLayer ??= [];
      window.gtag = function () {
        // Google Tag expects the arguments object for each queued command.
        // eslint-disable-next-line prefer-rest-params
        queue.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", measurementId, {
        ...fields,
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      const script = document.createElement("script");
      script.async = true;
      script.referrerPolicy = "no-referrer";
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
      document.head.append(script);
    }
    window.gtag("set", fields);
    window.gtag("event", "page_view", fields);
    lastPage.current = page;
  }, [measurementId, pathname]);

  return null;
}
