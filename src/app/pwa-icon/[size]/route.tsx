import { ImageResponse } from "next/og";

export async function GET(
  request: Request,
  context: { params: Promise<{ size: string }> },
) {
  const { size: rawSize } = await context.params;
  const parsedSize = rawSize === "512" ? 512 : 192;
  const url = new URL(request.url);
  const maskable = url.searchParams.get("maskable") === "1";

  const iconSize = maskable
    ? Math.round(parsedSize * 0.52)
    : Math.round(parsedSize * 0.58);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: maskable ? 0 : Math.round(parsedSize * 0.22),
          backgroundImage: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
        }}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3Z" />
        </svg>
      </div>
    ),
    {
      width: parsedSize,
      height: parsedSize,
    },
  );
}
