import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND } from "@/lib/brand";

export const alt = `${BRAND.name}: post-quantum key custody, transaction decoder and live exposure scanner`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Link preview: the hero's road render with the name and line, built from lib/brand.ts so a rename updates it.
export default async function OG() {
  const road = await readFile(join(process.cwd(), "public/images/ice-hero.jpg"));
  const src = `data:image/jpeg;base64,${road.toString("base64")}`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#000", position: "relative", fontFamily: "sans-serif" }}>
      <img src={src} width={1200} height={675} style={{ position: "absolute", left: 0, top: -20 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(90deg, rgba(4,20,28,.82) 0%, rgba(4,20,28,.55) 45%, rgba(4,20,28,0) 75%)" }} />
      <div style={{ display: "flex", flexDirection: "column", padding: "70px 80px", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}>
          <svg width="40" height="42" viewBox="0 0 249.0 264.0"><path fill="#fff" fillRule="evenodd" d="M104.38 6.38 L77.88 52.00 L25.12 52.12 L43.75 85.50 L5.50 86.38 L31.38 131.62 L5.50 177.75 L43.62 178.50 L25.25 212.12 L77.50 212.00 L104.38 257.75 L124.50 225.12 L143.88 257.62 L170.50 212.12 L223.25 211.88 L204.62 178.50 L242.88 177.50 L216.75 132.38 L242.88 86.38 L204.50 85.50 L223.12 52.00 L170.50 52.00 L144.00 6.50 L124.00 38.88Z M169.38 178.75 L170.12 211.75 L141.75 195.50Z M78.25 178.62 L106.62 195.25 L78.50 211.88Z M124.00 166.62 L141.12 195.12 L124.38 224.00 L107.25 195.50Z M153.75 149.25 L187.38 148.75 L203.88 177.88 L170.50 178.50Z M61.12 148.88 L94.38 149.25 L77.88 178.38 L44.38 177.75Z M187.25 115.88 L216.00 132.38 L187.62 148.50Z M60.12 115.50 L60.62 148.50 L32.12 132.12Z M124.00 98.12 L153.75 115.38 L153.50 149.00 L124.50 166.00 L94.62 148.25 L94.62 115.12Z M44.38 86.25 L77.75 85.62 L94.38 114.75 L61.12 115.25Z M169.25 52.38 L170.50 85.38 L203.88 86.25 L187.25 115.38 L153.88 114.88 L170.12 85.62 L141.75 68.62Z M78.25 52.38 L106.50 68.50 L78.75 85.38Z M124.25 40.00 L141.00 68.38 L124.50 97.62 L107.25 69.38Z"/></svg>{BRAND.name.toLowerCase()}
        </div>
        <div style={{ marginTop: 44, fontSize: 68, lineHeight: 1.05, fontWeight: 700, letterSpacing: -2, display: "flex", flexDirection: "column" }}><span>Post-quantum</span><span>key custody &amp;</span><span>exposure engine</span></div>
      </div>
    </div>,
    size,
  );
}
