"use client"

import Script from "next/script"
import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"

const measurementId = "G-R7C8CHD45C"

function publicPath(pathname: string) {
  const clean = pathname.split("?")[0]?.split("#")[0] ?? "/"
  return clean || "/"
}

export function GoogleAnalytics() {
  const pathname = usePathname() || "/"
  const firstPath = useRef(true)

  useEffect(() => {
    // The bootstrap sends the first page view synchronously. Route changes are
    // sent once here, with query strings and fragments removed.
    if (firstPath.current) {
      firstPath.current = false
      return
    }
    if (typeof window.gtag !== "function") return

    const path = publicPath(pathname)
    window.gtag("event", "page_view", {
      page_path: path,
      page_location: `${window.location.origin}${path}`,
      page_title: document.title,
    })
  }, [pathname])

  return (
    <Script
      id="ga4-bootstrap"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          (function () {
            var host = window.location.hostname;
            if (!/^https?:$/.test(window.location.protocol) || /^(localhost|127\\.0\\.0\\.1|::1|\\[::1\\])$/.test(host)) return;
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
            window.gtag("js", new Date());
            window.gtag("set", { allow_google_signals: false, allow_ad_personalization_signals: false, ads_data_redaction: true, url_passthrough: false });
            window.gtag("config", "${measurementId}", { send_page_view: true, allow_google_signals: false, allow_ad_personalization_signals: false, ads_data_redaction: true, url_passthrough: false });
            var script = document.createElement("script");
            script.async = true;
            script.src = "https://www.googletagmanager.com/gtag/js?id=${measurementId}";
            document.head.appendChild(script);
          })();
        `,
      }}
    />
  )
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}
