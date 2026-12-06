import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SETTINGS_PATH = path.join(process.cwd(), "public", "data", "settings.json");
const TMP_SETTINGS_PATH = path.join(os.tmpdir(), "biostartvworld", "settings.json");

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const { action, group, url, oldUrl, urls } = payload || {};
    let settings: any = {};
    for (const p of [TMP_SETTINGS_PATH, SETTINGS_PATH]) {
      if (fs.existsSync(p)) {
        try {
          settings = JSON.parse(fs.readFileSync(p, "utf-8"));
          break;
        } catch {}
      }
    }
    settings.playlists = settings.playlists || {};
    const targetGroup = group || "biostartvworld";
    let list: string[] = Array.isArray(settings.playlists[targetGroup]) ? [...settings.playlists[targetGroup]] : [];

    if (action === "add" && url) {
      if (!list.includes(url.trim())) list.push(url.trim());
    } else if (action === "delete" && url) {
      list = list.filter((u) => u !== url.trim());
    } else if (action === "edit" && oldUrl && url) {
      list = list.map((u) => (u === oldUrl.trim() ? url.trim() : u));
    } else if (action === "set" && Array.isArray(urls)) {
      list = urls;
    }

    settings.playlists[targetGroup] = list;
    try {
      fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
      fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), "utf-8");
    } catch {
      fs.mkdirSync(path.dirname(TMP_SETTINGS_PATH), { recursive: true });
      fs.writeFileSync(TMP_SETTINGS_PATH, JSON.stringify(settings, null, 2), "utf-8");
    }

    return NextResponse.json({ success: true, playlists: settings.playlists });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
