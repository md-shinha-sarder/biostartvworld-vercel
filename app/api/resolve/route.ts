import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");

  if (!targetUrl) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  try {
    const ua = searchParams.get("ua") || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    const ref = searchParams.get("ref") || "";

    const headers: Record<string, string> = {
      "User-Agent": ua,
      "Accept": "*/*",
    };
    if (ref) headers["Referer"] = ref;

    const res = await fetch(targetUrl, {
      method: "GET",
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
    });

    const realUrl = res.url || targetUrl;
    const contentType = res.headers.get("content-type") || "";
    const corsHeader = res.headers.get("access-control-allow-origin") || "";
    const isDirectPlayable = corsHeader === "*" || corsHeader.length > 0;

    return NextResponse.json(
      {
        realUrl,
        originalUrl: targetUrl,
        status: res.status,
        ok: res.ok,
        contentType,
        isDirectPlayable,
      },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        realUrl: targetUrl,
        originalUrl: targetUrl,
        status: 500,
        ok: false,
        error: err.message,
      },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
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
