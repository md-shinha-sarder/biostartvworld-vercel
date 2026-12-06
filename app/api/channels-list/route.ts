import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { generateVerifiedPlaylist, loadPlaylistUrlsFromSettings } from "@/lib/playlist-service.mjs";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const VALID_TYPES = new Set([
  "biostartvworld",
  "akashgo",
  "aynaott",
  "toffee",
  "iptv",
  "sports-live",
  "sports",
  "ind",
  "roarzone",
  "akashgolive",
]);

const CACHE_TTL_MS = 5 * 60 * 1000;
const memoryCache = new Map<string, { ts: number; data: any[] }>();

function normalizeType(raw: string): string {
  const t = (raw || "biostartvworld").toLowerCase().trim();
  if (t === "akash" || t === "akashgo") return "akashgo";
  if (t === "ayna" || t === "aynaott") return "aynaott";
  if (VALID_TYPES.has(t)) return t;
  return "biostartvworld";
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const referer = request.headers.get("referer") || "";
  const rawType =
    searchParams.get("type") ||
    (referer.includes("/akashgo") ? "akashgo" : referer.includes("/ayna") ? "aynaott" : "biostartvworld");
  const type = normalizeType(rawType);
  const refresh = searchParams.get("refresh") === "1" || searchParams.get("nocache") === "1";

  const now = Date.now();
  const cached = !refresh ? memoryCache.get(type) : null;
  if (cached && now - cached.ts < CACHE_TTL_MS && cached.data.length > 0) {
    return NextResponse.json(cached.data, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
      },
    });
  }

  let channels: any[] = [];
  const rootDir = process.cwd();

  try {
    const scriptPath = path.join(rootDir, "scripts", "generate_playlists.py");
    const { stdout } = await execFileAsync(
      "python3",
      [scriptPath, "--group", type, "--format", "json", "--stdout"],
      {
        cwd: rootDir,
        timeout: 25000,
        maxBuffer: 25 * 1024 * 1024,
      }
    );
    const parsed = JSON.parse(stdout);
    if (Array.isArray(parsed) && parsed.length > 0) {
      channels = parsed;
    }
  } catch {
    // Fallback to JS playlist parser if python3 is unavailable in the Node runtime
  }

  if (!channels.length) {
    try {
      const urls = loadPlaylistUrlsFromSettings(rootDir, type).map((u: string) =>
        u.startsWith("local:///")
          ? `${request.nextUrl.origin}/${u.slice("local:///".length).replace(/^\/+/, "")}`
          : u
      );
      const result = await generateVerifiedPlaylist(type, urls, request.nextUrl.origin);
      channels = Array.isArray(result?.json) ? result.json : [];
    } catch {
      channels = cached?.data || [];
    }
  }

  if (channels.length > 0) {
    memoryCache.set(type, { ts: now, data: channels });
  }

  return NextResponse.json(channels, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Cache-Control": refresh
        ? "no-cache, no-store, must-revalidate"
        : "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}
