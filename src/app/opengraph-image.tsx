import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export const alt =
  "VibeDrop — Community Showcase for Vibe-Coded Apps";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

const FEATURED_TOOLS = [
  "Antigravity",
  "Cursor",
  "Claude Code",
  "v0",
  "Lovable",
  "Bolt",
];

export default function OpenGraphImage() {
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
            "radial-gradient(circle at 85% 15%, rgba(124, 58, 237, 0.35) 0%, rgba(9, 9, 11, 0) 55%), radial-gradient(circle at 15% 90%, rgba(79, 70, 229, 0.25) 0%, rgba(9, 9, 11, 0) 50%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 52,
                height: 52,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 14,
                backgroundImage:
                  "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
              }}
            >
              <svg
                width="30"
                height="30"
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
                fontSize: 32,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: "#ffffff",
              }}
            >
              {SITE_NAME}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              borderRadius: 9999,
              border: "1px solid rgba(139, 92, 246, 0.4)",
              backgroundColor: "rgba(139, 92, 246, 0.14)",
              padding: "10px 20px",
              fontSize: 18,
              fontWeight: 600,
              color: "#ddd6fe",
            }}
          >
            Community Showcase for Vibe-Coded Apps
          </div>
        </div>

        {/* Center hero copy */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            maxWidth: 980,
          }}
        >
          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            Show off what you vibed. Get real feedback.
          </div>
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.4,
              color: "#a1a1aa",
            }}
          >
            {SITE_DESCRIPTION}
          </div>
        </div>

        {/* Footer tool pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(63, 63, 70, 0.8)",
            paddingTop: 28,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {FEATURED_TOOLS.map((tool) => (
              <div
                key={tool}
                style={{
                  display: "flex",
                  alignItems: "center",
                  borderRadius: 10,
                  border: "1px solid rgba(63, 63, 70, 0.9)",
                  backgroundColor: "rgba(24, 24, 27, 0.9)",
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

          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "#a78bfa",
            }}
          >
            vibedrop.01a.in
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
