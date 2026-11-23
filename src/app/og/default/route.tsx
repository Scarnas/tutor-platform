import { ImageResponse } from "next/og";

/**
 * The default OpenGraph image: the wordmark on paper. Per-page images can be set in the meta
 * catalogue (src/content/<locale>/meta.ts) and take precedence over this one.
 */
export function GET() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        padding: 80,
        backgroundColor: "#fffaf3",
        color: "#2b211c",
      }}
    >
      <div style={{ width: 96, height: 6, backgroundColor: "#2563eb", marginBottom: 40 }} />
      <div style={{ fontSize: 132, letterSpacing: -6, fontWeight: 800 }}>TutorBase</div>
    </div>,
    { width: 1200, height: 630 },
  );
}
