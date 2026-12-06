import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";
import { generateVerifiedPlaylist, loadPlaylistUrlsFromSettings } from "@/lib/playlist-service.mjs";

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

function normalizeType(raw: string): string {
  const t = (raw || "biostartvworld").toLowerCase().trim();
  if (t === "akash" || t === "akashgo") return "akashgo";
  if (t === "ayna" || t === "aynaott") return "aynaott";
  if (VALID_TYPES.has(t)) return t;
  return "biostartvworld";
}

function getChannelsData(type: string) {
  const fileName = `${type}.json`;
  const candidates = [
    path.join(os.tmpdir(), "biostartvworld", fileName),
    path.join(process.cwd(), "public", "data", fileName),
    path.join(process.cwd(), fileName),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      } catch {}
    }
  }

  return [];
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const referer = request.headers.get("referer") || "";
  const rawType =
    searchParams.get("type") ||
    (referer.includes("/akashgo") ? "akashgo" : referer.includes("/ayna") ? "aynaott" : "biostartvworld");
  const type = normalizeType(rawType);
  const refresh = searchParams.get("refresh") === "1" || searchParams.get("nocache") === "1";

  let channels = refresh ? [] : getChannelsData(type);

  if (!channels.length) {
    try {
      const rootDir = process.cwd();
      const urls = loadPlaylistUrlsFromSettings(rootDir, type).map((u: string) =>
        u.startsWith("local:///")
          ? `${request.nextUrl.origin}/${u.slice("local:///".length).replace(/^\/+/, "")}`
          : u
      );
      const result = await generateVerifiedPlaylist(type, urls, request.nextUrl.origin);
      channels = Array.isArray(result?.json) ? result.json : [];
    } catch {
      channels = getChannelsData(type);
    }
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
