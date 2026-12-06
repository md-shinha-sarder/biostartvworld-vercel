import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SETTINGS_PATH = path.join(process.cwd(), "public", "data", "settings.json");
const TMP_SETTINGS_PATH = path.join(os.tmpdir(), "biostartvworld", "settings.json");

function getSettings() {
  for (const p of [TMP_SETTINGS_PATH, SETTINGS_PATH]) {
    if (fs.existsSync(p)) {
      try {
        return JSON.parse(fs.readFileSync(p, "utf-8"));
      } catch {}
    }
  }
  return {
    site_name: "Biostar TV World",
    logo_url: "/public/images/logo.png",
    watermark_url: "/public/images/logo.png",
    telegram_url: "https://t.me/biostartvworld24",
    notice_title: "Welcome to Biostar TV World!",
    notice_text: "For the best experience, latest updates, and support, please join our official Telegram channel.",
    notice_enabled: true,
  };
}

function writeSettingsSafe(data: any) {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    fs.mkdirSync(path.dirname(TMP_SETTINGS_PATH), { recursive: true });
    fs.writeFileSync(TMP_SETTINGS_PATH, JSON.stringify(data, null, 2), "utf-8");
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const base = getSettings();

  if (type === "akashgo" || type === "akash") {
    return NextResponse.json(
      {
        ...base,
        site_name: "AKASH GO",
        logo_url: "/akashgo/logo.png",
        watermark_url: "",
      },
      { headers: { "Access-Control-Allow-Origin": "*" } }
    );
  }

  if (type === "ayna" || type === "aynaott") {
    return NextResponse.json(
      {
        ...base,
        site_name: "Ayna",
        logo_url: "/public/images/ayna_logo.svg",
        watermark_url: "/public/images/ayna_logo.svg",
      },
      { headers: { "Access-Control-Allow-Origin": "*" } }
    );
  }

  return NextResponse.json(base, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const current = getSettings();
    const updated = { ...current, ...body };
    writeSettingsSafe(updated);

    return NextResponse.json({ success: true, settings: updated }, {
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500, headers: { "Access-Control-Allow-Origin": "*" } }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}
