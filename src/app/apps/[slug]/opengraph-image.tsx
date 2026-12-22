import { ImageResponse } from "next/og";
import { getAppBySlugOrId } from "@/lib/repository";
import {
  OG_IMAGE_SIZE,
  SITE_DESCRIPTION,
  SITE_NAME,
  truncateText,
} from "@/lib/seo";

export const alt = "VibeDrop app submission preview";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

function getSafeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "vibedrop.01a.in";
  }
}

export default async function AppOpenGraphImage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  let app = null;
  try {
    app = await getAppBySlugOrId(slug, null);
  } catch {
    app = null;
  }

  if (!app) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "56px 64px",
            backgroundColor: "#09090b",
            backgroundImage:
              "radial-gradient(circle at 85% 15%, rgba(124, 58, 237, 0.35) 0%, rgba(9, 9, 11, 0) 55%)",
            color: "#f4f4f5",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 48,
                height: 48,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundImage:
                  "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
              }}
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3Z" />
              </svg>
            </div>
            <div style={{ fontSize: 30, fontWeight: 800 }}>{SITE_NAME}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontSize: 54, fontWeight: 800, color: "#ffffff" }}>
              Community Showcase for Vibe-Coded Apps
            </div>
            <div style={{ fontSize: 26, color: "#a1a1aa" }}>
              {SITE_DESCRIPTION}
            </div>
          </div>

          <div style={{ fontSize: 20, fontWeight: 600, color: "#a78bfa" }}>
            vibedrop.01a.in
          </div>
        </div>
      ),
      {
        ...size,
      },
    );
  }

  const title = truncateText(app.title, 60);
  const tagline = truncateText(app.tagline, 150);
  const visibleTools = app.vibeTools.slice(0, 4);
  const scoreLabel = `${app.netScore >= 0 ? "+" : ""}${app.netScore} votes`;
  const prosLabel = `${app.prosCount} pros`;
  const consLabel = `${app.consCount} cons`;
  const authorHandle = `@${app.author.handle}`;
  const authorInitial = (app.author.name.trim().slice(0, 1) || "?").toUpperCase();
  const liveHost = getSafeHostname(app.liveUrl);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 64px",
          backgroundColor: "#09090b",
          backgroundImage:
            "radial-gradient(circle at 88% 12%, rgba(124, 58, 237, 0.35) 0%, rgba(9, 9, 11, 0) 52%), radial-gradient(circle at 10% 88%, rgba(16, 185, 129, 0.14) 0%, rgba(9, 9, 11, 0) 45%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top bar: Brand + Category + Community stats */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 46,
                height: 46,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundImage:
                  "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
              }}
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3Z" />
              </svg>
            </div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: "#ffffff",
                letterSpacing: "-0.02em",
              }}
            >
              {SITE_NAME}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 10,
                border: "1px solid rgba(139, 92, 246, 0.45)",
                backgroundColor: "rgba(139, 92, 246, 0.16)",
                padding: "6px 14px",
                fontSize: 18,
                fontWeight: 700,
                color: "#ddd6fe",
              }}
            >
              {app.category}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 12,
                border: "1px solid rgba(139, 92, 246, 0.35)",
                backgroundColor: "rgba(24, 24, 27, 0.9)",
                padding: "8px 16px",
                fontSize: 18,
                fontWeight: 700,
                color: "#c4b5fd",
              }}
            >
              {scoreLabel}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 12,
                border: "1px solid rgba(16, 185, 129, 0.35)",
                backgroundColor: "rgba(16, 185, 129, 0.12)",
                padding: "8px 16px",
                fontSize: 18,
                fontWeight: 700,
                color: "#6ee7b7",
              }}
            >
              {prosLabel}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 12,
                border: "1px solid rgba(244, 63, 94, 0.35)",
                backgroundColor: "rgba(244, 63, 94, 0.12)",
                padding: "8px 16px",
                fontSize: 18,
                fontWeight: 700,
                color: "#fda4af",
              }}
            >
              {consLabel}
            </div>
          </div>
        </div>

        {/* Main submission details */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            maxWidth: 1040,
          }}
        >
          <div
            style={{
              fontSize: 60,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.38,
              color: "#d4d4d8",
            }}
          >
            {tagline}
          </div>

          {visibleTools.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {visibleTools.map((tool) => (
                <div
                  key={tool}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    borderRadius: 10,
                    border: "1px solid rgba(63, 63, 70, 0.9)",
                    backgroundColor: "rgba(24, 24, 27, 0.95)",
                    padding: "8px 16px",
                    fontSize: 18,
                    fontWeight: 600,
                    color: "#e4e4e7",
                  }}
                >
                  {tool}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer: Maker + Live host */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(63, 63, 70, 0.8)",
            paddingTop: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 42,
                height: 42,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 9999,
                backgroundColor: "#27272a",
                border: "1px solid #3f3f46",
                fontSize: 18,
                fontWeight: 700,
                color: "#e4e4e7",
              }}
            >
              {authorInitial}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  fontSize: 22,
                  fontWeight: 700,
                  color: "#ffffff",
                }}
              >
                {app.author.name}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 20,
                  color: "#a1a1aa",
                }}
              >
                {authorHandle}
              </div>
            </div>
          </div>

          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "#a78bfa",
            }}
          >
            {liveHost}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
