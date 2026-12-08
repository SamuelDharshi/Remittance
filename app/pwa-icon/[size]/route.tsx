// PNG versions of the logo for the web app manifest and the Action icon.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (size !== 192 && size !== 512) return new Response("not found", { status: 404 });
  const svg = await readFile(path.join(process.cwd(), "public", "logo.svg"));
  const inner = Math.round(size * 0.62);
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: "#f6f1e8" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" width={inner} height={inner} src={`data:image/svg+xml;base64,${svg.toString("base64")}`} />
      </div>
    ),
    { width: size, height: size },
  );
}
