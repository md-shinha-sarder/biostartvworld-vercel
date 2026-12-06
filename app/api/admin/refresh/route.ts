import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { generateVerifiedPlaylist, loadPlaylistUrlsFromSettings } from "@/lib/playlist-service.mjs";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json().catch(() => ({}));
    const rootDir = process.cwd();
    const validGroups = ["biostartvworld", "akashgo", "aynaott", "toffee", "iptv", "sports-live", "sports", "ind", "roarzone", "akashgolive"];
    const groups =
      payload?.group && validGroups.includes(payload.group)
        ? [payload.group]
        : ["biostartvworld", "akashgo", "aynaott", "iptv"];

    // Try running the Python generator script when running in a writable local environment
    const scriptPath = path.join(rootDir, "scripts", "generate_playlists.py");
    try {
      const pyArgs = [scriptPath];
      for (const g of groups) {
        pyArgs.push("--group", g);
      }
      const { stdout } = await execFileAsync("python3", pyArgs, {
        cwd: rootDir,
        timeout: 25000,
      });
      const parsed = JSON.parse(stdout);
      if (parsed?.success && parsed?.generated) {
        return NextResponse.json({ success: true, engine: "python", refreshed: parsed.generated });
      }
    } catch {
      // On read-only Vercel serverless filesystem, fall back to in-memory refresh
    }

    const refreshed: Record<string, number> = {};
    for (const g of groups) {
      const urls = loadPlaylistUrlsFromSettings(rootDir, g).map((u: string) =>
        u.startsWith("local:///")
          ? `${request.nextUrl.origin}/${u.slice("local:///".length).replace(/^\/+/, "")}`
          : u
      );
      const result = await generateVerifiedPlaylist(g, urls, request.nextUrl.origin);
      refreshed[g] = result.json.length;
    }

    return NextResponse.json({ success: true, engine: "vercel-serverless", refreshed });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
