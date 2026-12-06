import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const SECRET_KEY = crypto.createHash("sha256").update("biostartvworld-secret-key-2026").digest();

const encodeB64 = (str: string) =>
  Buffer.from(str)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const decodeB64 = (str: string) => {
  let t = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = t.length % 4;
  if (pad) t += "=".repeat(4 - pad);
  try {
    return Buffer.from(t, "base64").toString("utf8");
  } catch {
    return null;
  }
};

const decryptStreamRequest = (encryptedText: string) => {
  if (!encryptedText) return { url: "", userAgent: "", headers: {} };
  try {
    let text = encryptedText.trim();
    try {
      text = decodeURIComponent(text);
    } catch {}

    if (/^(https?:|\/\/)/i.test(text)) {
      const rawUrl = text.startsWith("//") ? "https:" + text : text;
      if (rawUrl.includes("|||")) {
        const segs = rawUrl.split("|||");
        let headers: any = {};
        if (segs[2]) {
          try {
            headers = JSON.parse(segs[2]);
          } catch {}
        }
        return { url: segs[0], userAgent: segs[1] || "", headers };
      }
      if (rawUrl.includes("|")) {
        const segs = rawUrl.split("|");
        return { url: segs[0], userAgent: "", headers: {} };
      }
      return { url: rawUrl, userAgent: "", headers: {} };
    }

    let decryptedStr = "";
    if (text.includes(":") && text.split(":")[0].length === 32) {
      try {
        const parts = text.split(":");
        const iv = Buffer.from(parts.shift()!, "hex");
        const encrypted = Buffer.from(parts.join(":"), "hex");
        const decipher = crypto.createDecipheriv("aes-256-cbc", SECRET_KEY, iv);
        let decrypted = decipher.update(encrypted);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        decryptedStr = decrypted.toString("utf8");
      } catch {}
    }

    if (!decryptedStr) {
      decryptedStr = decodeB64(text) || "";
    }

    if (!decryptedStr && /^https?:\/\//i.test(encryptedText)) {
      decryptedStr = encryptedText;
    }

    if (!decryptedStr) {
      return { url: "", userAgent: "", headers: {} };
    }

    if (decryptedStr.includes("|||")) {
      const segs = decryptedStr.split("|||");
      let headers: any = {};
      if (segs[2]) {
        try {
          headers = JSON.parse(segs[2]);
        } catch {}
      }
      return { url: segs[0], userAgent: segs[1] || "", headers };
    }

    if (decryptedStr.includes("|")) {
      const segs = decryptedStr.split("|");
      return { url: segs[0], userAgent: "", headers: {} };
    }

    return { url: decryptedStr, userAgent: "", headers: {} };
  } catch {
    return { url: "", userAgent: "", headers: {} };
  }
};

async function handleProxyRequest(
  request: NextRequest,
  { params }: { params: Promise<{ slug?: string[] }> }
) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug || [];
  const searchParams = request.nextUrl.searchParams;

  let key = searchParams.get("c") || searchParams.get("url") || searchParams.get("uri");
  let relativePath = "";

  if (!key && slug.length > 0) {
    key = decodeURIComponent(slug[0]);
    if (slug.length > 1) {
      relativePath = slug.slice(1).join("/");
    }
  }

  if (!key) {
    return new NextResponse("Missing stream key or url.", { status: 400 });
  }

  const decrypted = decryptStreamRequest(key);
  let realUrl = decrypted.url;
  let userAgent = decrypted.userAgent || "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
  let customHeaders: Record<string, string> = decrypted.headers || {};

  if (!realUrl || !/^(https?:|\/\/)/i.test(realUrl)) {
    return new NextResponse("Invalid stream key or url.", { status: 400 });
  }
  if (realUrl.startsWith("//")) realUrl = "https:" + realUrl;

  const formatHeaderKey = (k: string) => {
    const lower = k.toLowerCase().trim();
    if (lower === "user-agent") return "User-Agent";
    if (lower === "referer" || lower === "referrer") return "Referer";
    if (lower === "origin") return "Origin";
    if (lower === "cookie") return "Cookie";
    if (lower === "authorization") return "Authorization";
    if (lower === "content-type") return "Content-Type";
    return k.trim();
  };

  if (relativePath) {
    try {
      const relParts = relativePath.split("/");
      const firstSegment = relParts[0];
      const decryptedSegment = decryptStreamRequest(firstSegment);

      if (decryptedSegment && decryptedSegment.url && /^(https?:|\/\/)/i.test(decryptedSegment.url)) {
        realUrl = decryptedSegment.url.startsWith("//") ? "https:" + decryptedSegment.url : decryptedSegment.url;
        if (decryptedSegment.userAgent) userAgent = decryptedSegment.userAgent;
        if (decryptedSegment.headers && Object.keys(decryptedSegment.headers).length > 0) {
          customHeaders = { ...customHeaders, ...decryptedSegment.headers };
        }
      } else {
        const urlObj = new URL(realUrl);
        const decPathname = urlObj.pathname;
        const decFilename = decPathname.substring(decPathname.lastIndexOf("/") + 1);
        const reqFilename = relativePath.includes("/") ? relativePath.substring(relativePath.lastIndexOf("/") + 1) : relativePath;
        const isVirtualWrapper = relParts.length === 1 && !!decFilename;

        if (isVirtualWrapper || (decFilename && reqFilename && decFilename.toLowerCase() === reqFilename.toLowerCase())) {
          // Keep realUrl intact
        } else if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
          realUrl = relativePath;
        } else if (relativePath.startsWith("/")) {
          realUrl = urlObj.origin + relativePath;
          if (urlObj.search && !realUrl.includes("?")) realUrl += urlObj.search;
        } else {
          const urlWithoutSearch = realUrl.split("?")[0];
          const baseUrl = urlWithoutSearch.substring(0, urlWithoutSearch.lastIndexOf("/") + 1);
          realUrl = baseUrl + relativePath;
          if (urlObj.search && !realUrl.includes("?")) realUrl += urlObj.search;
        }
      }
    } catch {}
  }

  if (realUrl.includes("|")) {
    const parts = realUrl.split("|");
    realUrl = parts[0].trim();
    const qParams: string[] = [];
    for (let i = 1; i < parts.length; i++) {
      const chunk = parts[i].trim();
      if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
      for (const pair of chunk.split("&")) {
        const eqIdx = pair.indexOf("=");
        if (eqIdx !== -1) {
          const k = pair.substring(0, eqIdx).trim();
          const v = pair.substring(eqIdx + 1).trim();
          const kl = k.toLowerCase();
          if (kl === "user-agent") {
            try { userAgent = decodeURIComponent(v); } catch { userAgent = v; }
          } else if (["referer", "referrer", "origin", "cookie", "authorization", "content-type", "accept"].includes(kl)) {
            try { customHeaders[formatHeaderKey(k)] = decodeURIComponent(v); } catch { customHeaders[formatHeaderKey(k)] = v; }
          } else {
            qParams.push(`${k}=${v}`);
          }
        }
      }
    }
    if (qParams.length > 0) {
      realUrl += (realUrl.includes("?") ? "&" : "?") + qParams.join("&");
    }
  }

  if (searchParams.get("direct") === "1" || searchParams.get("redirect") === "1") {
    if (realUrl && (realUrl.startsWith("http://") || realUrl.startsWith("https://"))) {
      return NextResponse.redirect(realUrl, 302);
    }
  }

  const isGetOrHead = request.method === "GET" || request.method === "HEAD";
  const cleanRealPathInitial = realUrl.toLowerCase().split("?")[0];
  const isSegmentExt =
    /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(cleanRealPathInitial) ||
    cleanRealPathInitial.endsWith("/mpegts") ||
    cleanRealPathInitial.includes("/stream/channelid/");
  const timeoutMs = isSegmentExt ? 12000 : 6000;

  const baseHeaders: Record<string, string> = {
    "User-Agent": userAgent,
    Accept: "*/*",
  };

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    baseHeaders["Range"] = rangeHeader;
  }

  let hasExplicitReferer = false;
  let hasExplicitOrigin = false;

  const lowerReal = realUrl.toLowerCase();
  if (lowerReal.includes("tapmad")) {
    baseHeaders["Referer"] = "https://www.tapmad.com/";
    baseHeaders["Origin"] = "https://www.tapmad.com";
  } else if (lowerReal.includes("fancode")) {
    baseHeaders["Referer"] = "https://fancode.com/";
    baseHeaders["Origin"] = "https://fancode.com";
  } else if (lowerReal.includes("roar") || lowerReal.includes("tsports")) {
    baseHeaders["Referer"] = "https://www.tsports.com/";
    baseHeaders["Origin"] = "https://www.tsports.com";
  } else if (lowerReal.includes("akashgo") || lowerReal.includes("gpcdn") || lowerReal.includes("bingeakashgo")) {
    baseHeaders["Referer"] = "https://akashgo.com/";
    baseHeaders["Origin"] = "https://akashgo.com";
  } else if (lowerReal.includes("akashim") || lowerReal.includes("akashdth")) {
    baseHeaders["User-Agent"] = decrypted.userAgent || "VLC/3.0.16 LibVLC/3.0.16";
    baseHeaders["Referer"] = "https://akashim.akashdth.com/";
    baseHeaders["Origin"] = "https://akashim.akashdth.com";
  } else if (lowerReal.includes("toffeelive.com") || lowerReal.includes("toffee")) {
    baseHeaders["User-Agent"] = decrypted.userAgent || "okhttp/4.11.0";
    baseHeaders["Referer"] = "https://toffeelive.com/";
    baseHeaders["Origin"] = "https://toffeelive.com";
  } else if (lowerReal.includes("bioscope")) {
    baseHeaders["Referer"] = "https://www.bioscopelive.com/";
    baseHeaders["Origin"] = "https://www.bioscopelive.com";
  } else if (lowerReal.includes("aynaott") || lowerReal.includes("aynascope")) {
    baseHeaders["Referer"] = "https://web.aynaott.com/";
    baseHeaders["Origin"] = "https://web.aynaott.com";
  } else {
    try {
      const origin = new URL(realUrl).origin;
      baseHeaders["Origin"] = origin;
      baseHeaders["Referer"] = origin + "/";
    } catch {}
  }

  for (const [k, v] of Object.entries(customHeaders)) {
    if (v !== undefined && v !== null) {
      const fk = formatHeaderKey(k);
      if (isGetOrHead && fk.toLowerCase() === "content-type") continue;
      if (fk === "Referer") hasExplicitReferer = true;
      if (fk === "Origin") hasExplicitOrigin = true;
      baseHeaders[fk] = v;
    }
  }

  const reqBody =
    request.method === "POST" || request.method === "PUT"
      ? await request.arrayBuffer()
      : undefined;

  const fetchWithRedirects = async (targetUrl: string, hdrs: Record<string, string>) => {
    let curr = targetUrl;
    const cookies: string[] = [];
    for (let hop = 0; hop < 4; hop++) {
      const stepHeaders = { ...hdrs };
      if (cookies.length > 0) {
        stepHeaders["Cookie"] = stepHeaders["Cookie"]
          ? `${stepHeaders["Cookie"]}; ${cookies.join("; ")}`
          : cookies.join("; ");
      }
      const res = await fetch(curr, {
        method: request.method,
        headers: stepHeaders,
        body: reqBody,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const setCookie = res.headers.get("set-cookie");
      if (setCookie) {
        cookies.push(...setCookie.split(",").map((c) => c.split(";")[0].trim()).filter(Boolean));
      }
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { res, finalUrl: curr };
        curr = new URL(loc, curr).toString();
        continue;
      }
      return { res, finalUrl: res.url || curr };
    }
    throw new Error("Too many redirects");
  };

  try {
    let upstreamHeaders = { ...baseHeaders };
    let { res: upstreamRes, finalUrl: fetchedUrl } = await fetchWithRedirects(realUrl, upstreamHeaders);

    if (!isSegmentExt && isGetOrHead && (upstreamRes.status === 401 || upstreamRes.status === 403)) {
      const retryAttempts: Array<Record<string, string>> = [];
      if (!(upstreamHeaders["User-Agent"] || "").includes("VLC")) {
        retryAttempts.push({ ...upstreamHeaders, "User-Agent": "VLC/3.0.16 LibVLC/3.0.16" });
      }
      if (!hasExplicitReferer && !hasExplicitOrigin) {
        const stripped = { ...upstreamHeaders };
        delete stripped["Referer"];
        delete stripped["Origin"];
        retryAttempts.push(stripped);
        retryAttempts.push({ ...stripped, "User-Agent": "VLC/3.0.16 LibVLC/3.0.16" });
      }
      for (const retryHdrs of retryAttempts) {
        const attempt = await fetchWithRedirects(realUrl, retryHdrs).catch(() => null);
        if (attempt && (attempt.res.ok || attempt.res.status === 206)) {
          upstreamRes = attempt.res;
          fetchedUrl = attempt.finalUrl;
          upstreamHeaders = retryHdrs;
          userAgent = retryHdrs["User-Agent"] || userAgent;
          break;
        }
      }
    }

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return new NextResponse(`Error: Upstream returned ${upstreamRes.status}`, {
        status: 502,
        headers: {
          "Content-Type": "text/plain",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    const contentType = (upstreamRes.headers.get("content-type") || "").toLowerCase();
    const isBinaryMediaCt =
      contentType.startsWith("video/") ||
      contentType.startsWith("audio/") ||
      contentType.includes("mp2t") ||
      contentType.includes("octet-stream");
    const cleanFinalPath = fetchedUrl.toLowerCase().split("?")[0];
    const reqSlugExt = searchParams.get("ext") || "";
    const reqPathLower = request.nextUrl.pathname.toLowerCase();

    const isM3u8 =
      isGetOrHead &&
      !isSegmentExt &&
      !isBinaryMediaCt &&
      (contentType.includes("mpegurl") ||
        contentType.includes("m3u8") ||
        cleanRealPathInitial.endsWith(".m3u8") ||
        cleanRealPathInitial.endsWith(".m3u") ||
        cleanFinalPath.endsWith(".m3u8") ||
        cleanFinalPath.endsWith(".m3u") ||
        reqSlugExt === ".m3u8" ||
        reqPathLower.endsWith(".m3u8"));
    const isMpd =
      isGetOrHead &&
      !isSegmentExt &&
      !isBinaryMediaCt &&
      (contentType.includes("dash+xml") ||
        contentType.includes("dash") ||
        cleanRealPathInitial.endsWith(".mpd") ||
        cleanFinalPath.endsWith(".mpd") ||
        reqSlugExt === ".mpd" ||
        reqPathLower.endsWith(".mpd"));

    if (isM3u8) {
      if (request.method === "HEAD") {
        return new NextResponse(null, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        });
      }

      let m3u8Text = await upstreamRes.text();
      let finalUrl = fetchedUrl || realUrl;

      if (!m3u8Text.includes("#EXTM3U") || m3u8Text.trim().startsWith("<!DOCTYPE") || m3u8Text.trim().startsWith("<html")) {
        let resolvedRealUrl = "";
        const trimmed = m3u8Text.trim();
        if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
          resolvedRealUrl = trimmed;
        } else if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
          try {
            const parsed = JSON.parse(trimmed);
            resolvedRealUrl = parsed.url || parsed.stream || parsed.link || parsed.stream_url || "";
          } catch {}
        }

        if (resolvedRealUrl && resolvedRealUrl !== realUrl) {
          try {
            const nextAttempt = await fetchWithRedirects(resolvedRealUrl, upstreamHeaders);
            if (nextAttempt.res.ok) {
              const nextText = await nextAttempt.res.text();
              if (nextText.includes("#EXTM3U")) {
                m3u8Text = nextText;
                finalUrl = nextAttempt.finalUrl || resolvedRealUrl;
              }
            }
          } catch {}
        }
      }

      if (!m3u8Text.includes("#EXTM3U") || m3u8Text.trim().startsWith("<!DOCTYPE") || m3u8Text.trim().startsWith("<html")) {
        return new NextResponse("Error: Upstream stream returned non-M3U8 content.", {
          status: 502,
          headers: {
            "Content-Type": "text/plain",
            "Access-Control-Allow-Origin": "*",
          },
        });
      }
      const finalUrlObj = new URL(finalUrl);
      const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf("/") + 1);
      const finalOrigin = finalUrlObj.origin;
      const proxyBase = "/api/key/";
      const metaSuffix =
        userAgent || Object.keys(customHeaders).length > 0
          ? `|||${userAgent || ""}|||${JSON.stringify(customHeaders || {})}`
          : "";

      const resolveAbs = (p: string) => {
        const s = p.trim();
        if (s.startsWith("http://") || s.startsWith("https://")) return s;
        if (s.startsWith("//")) return finalUrlObj.protocol + s;
        if (s.startsWith("/")) return finalOrigin + s;
        return baseUrl + s;
      };

      const filenameFor = (abs: string, fallbackExt: string) => {
        let filename = "seg" + fallbackExt;
        try {
          const pathname = new URL(abs.split("?")[0]).pathname;
          const fn = pathname.substring(pathname.lastIndexOf("/") + 1);
          if (fn) filename = fn;
        } catch {}
        return filename;
      };

      const rewritten = m3u8Text
        .split("\n")
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;

          if (trimmed.startsWith("#")) {
            return trimmed.replace(/URI=["']([^"']+)["']/g, (_match, p1) => {
              const abs = resolveAbs(p1);
              const lowerAbs = abs.toLowerCase();
              const origExt = lowerAbs.includes(".m3u8") ? ".m3u8" : (lowerAbs.includes(".key") ? ".key" : (lowerAbs.includes(".mp4") ? ".mp4" : ".ts"));
              return `URI="${proxyBase}${encodeB64(abs + metaSuffix)}/${filenameFor(abs, origExt)}"`;
            });
          } else {
            const abs = resolveAbs(trimmed);
            const origExt = abs.toLowerCase().includes(".m3u8") ? ".m3u8" : ".ts";
            return `${proxyBase}${encodeB64(abs + metaSuffix)}/${filenameFor(abs, origExt)}`;
          }
        })
        .join("\n");

      return new NextResponse(rewritten, {
        headers: {
          "Content-Type": "application/vnd.apple.mpegurl",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    } else if (isMpd) {
      if (request.method === "HEAD") {
        return new NextResponse(null, {
          status: 200,
          headers: {
            "Content-Type": "application/dash+xml",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
            "Cache-Control": "no-store",
          },
        });
      }

      const mpdContent = await upstreamRes.text();
      const finalUrl = upstreamRes.url || realUrl;
      const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf("/") + 1);
      const selfBase = "/api/key";
      const reqHost = request.nextUrl.host;
      const metaSuffix = `|||${decrypted.userAgent || ""}|||${JSON.stringify(customHeaders || {})}`;
      const proxyBaseUrl = `${selfBase}/${encodeB64(baseUrl + metaSuffix)}/`;

      let fixedMpd = mpdContent;
      if (/<BaseURL/i.test(fixedMpd)) {
        fixedMpd = fixedMpd.replace(/<BaseURL([^>]*)>(.*?)<\/BaseURL>/gi, (m, attrs, p1) => {
          const trimmedBase = p1.trim();
          if (trimmedBase.startsWith("/api/key/") || (reqHost && trimmedBase.includes(reqHost))) {
            return m;
          }
          if (trimmedBase.startsWith("http")) {
            return `<BaseURL${attrs}>${selfBase}/${encodeB64(trimmedBase + metaSuffix)}/</BaseURL>`;
          }
          return `<BaseURL${attrs}>${proxyBaseUrl}${trimmedBase}</BaseURL>`;
        });
      } else {
        fixedMpd = fixedMpd.replace(/(<MPD[^>]*>)/i, `$1\n  <BaseURL>${proxyBaseUrl}</BaseURL>`);
      }

      fixedMpd = fixedMpd.replace(/https?:\/\/[^\s"'><]+/g, (match, offset, str) => {
        if (match.includes("/api/key/") || (reqHost && match.includes(reqHost))) return match;
        const prefix = str.slice(Math.max(0, offset - 32), offset).toLowerCase();
        if (/(?:xmlns(?::[a-z0-9_-]+)?|schemalocation|schemeiduri)\s*=\s*["']?[^"']*$/i.test(prefix)) {
          return match;
        }
        let filename = "segment.m4s";
        try {
          const pathname = new URL(match.split("?")[0]).pathname;
          filename = pathname.substring(pathname.lastIndexOf("/") + 1) || filename;
        } catch {}
        return `${selfBase}/${encodeB64(match + metaSuffix)}/${filename}`;
      });

      return new NextResponse(fixedMpd, {
        headers: {
          "Content-Type": "application/dash+xml",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Cache-Control": "no-store",
        },
      });
    }

    const resHeaders = new Headers();
    resHeaders.set("Content-Type", contentType || "video/MP2T");
    resHeaders.set("Access-Control-Allow-Origin", "*");
    resHeaders.set("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, OPTIONS");
    resHeaders.set("Cache-Control", "public, max-age=86400, immutable");

    return new NextResponse(request.method === "HEAD" ? null : upstreamRes.body, {
      status: upstreamRes.status,
      headers: resHeaders,
    });
  } catch (err: any) {
    return new NextResponse(`Error: Upstream unreachable (${err?.message || "timeout"})`, {
      status: 502,
      headers: {
        "Content-Type": "text/plain",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      },
    });
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ slug?: string[] }> }) {
  return handleProxyRequest(request, context);
}

export async function HEAD(request: NextRequest, context: { params: Promise<{ slug?: string[] }> }) {
  return handleProxyRequest(request, context);
}

export async function POST(request: NextRequest, context: { params: Promise<{ slug?: string[] }> }) {
  return handleProxyRequest(request, context);
}

export async function PUT(request: NextRequest, context: { params: Promise<{ slug?: string[] }> }) {
  return handleProxyRequest(request, context);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}
