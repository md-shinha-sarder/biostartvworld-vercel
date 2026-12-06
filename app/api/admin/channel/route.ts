import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const { id, name, logo, stream, category, portalType } = payload || {};
    if (!id) return NextResponse.json({ error: "Missing channel id" }, { status: 400 });

    const pType = portalType === "ayna" ? "aynaott" : portalType || "biostartvworld";
    const jsonPath = path.join(process.cwd(), "public", "data", `${pType}.json`);
    const tmpJsonPath = path.join(os.tmpdir(), "biostartvworld", `${pType}.json`);

    let chList: any[] = [];
    for (const p of [tmpJsonPath, jsonPath]) {
      if (fs.existsSync(p)) {
        try {
          chList = JSON.parse(fs.readFileSync(p, "utf-8"));
          break;
        } catch {}
      }
    }

    const idx = chList.findIndex((c) => c.id === id);
    if (idx !== -1) {
      if (name) chList[idx].name = name;
      if (logo) chList[idx].logo = logo;
      if (category) {
        chList[idx].category = category;
        chList[idx].cat = category;
      }
      if (stream) {
        chList[idx].stream = stream;
        chList[idx].stream_url = stream;
        chList[idx].tracks = [stream, ...(chList[idx].tracks || []).filter((t: string) => t !== stream)];
      }
      try {
        fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
        fs.writeFileSync(jsonPath, JSON.stringify(chList, null, 2), "utf-8");
      } catch {
        fs.mkdirSync(path.dirname(tmpJsonPath), { recursive: true });
        fs.writeFileSync(tmpJsonPath, JSON.stringify(chList, null, 2), "utf-8");
      }
      return NextResponse.json({ success: true, channel: chList[idx] });
    }
    return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
