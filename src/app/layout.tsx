import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { GoogleAnalyticsPageView } from "@/components/GoogleAnalytics";
import { Providers } from "@/components/Providers";
import { GA_MEASUREMENT_ID } from "@/lib/analyticsConfig";
import "./globals.css";

export const metadata: Metadata = {
  title: "VibeDrop — Community Repository for Vibe-Coded Apps",
  description:
    "Show off what you vibed, upvote your favorites, and rate top pros and cons.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-violet-500/30">
        <Script id="google-analytics-init" strategy="beforeInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            window.gtag = function(){ window.dataLayer.push(arguments); };
            window.gtag('js', new Date());
            window.gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: false });
          `}
        </Script>
        <Script
          id="google-analytics"
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <GoogleAnalyticsPageView />
        <Providers>
          <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
