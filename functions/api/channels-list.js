import { onRequest as runBiostar } from "../biostartvworld.m3u.js";
import { onRequest as runAkashgo } from "../akashgo.m3u.js";
import { onRequest as runAynaott } from "../aynaott.m3u.js";
import { onRequest as runIptv } from "../iptv.m3u.js";
import { onRequest as runToffee } from "../toffee.m3u.js";
import { onRequest as runSports } from "../sports.m3u.js";
import { onRequest as runSportsLive } from "../sports-live.m3u.js";
import { onRequest as runInd } from "../ind.m3u.js";
import { onRequest as runRoarzone } from "../roarzone.m3u.js";
import { onRequest as runAkashgoLive } from "../akashgolive.m3u.js";

const RUNNERS = {
  biostartvworld: runBiostar,
  akashgo: runAkashgo,
  aynaott: runAynaott,
  iptv: runIptv,
  toffee: runToffee,
  sports: runSports,
  "sports-live": runSportsLive,
  ind: runInd,
  roarzone: runRoarzone,
  akashgolive: runAkashgoLive
};

function makeSlug(t) {
  return (t || "channel").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "channel";
}

function formatTitleCase(text) {
  if (!text) return "";
  return text.split(/\s+/).map((word) => {
    if (!word) return "";
    const cleanWord = word.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (["tv", "hd", "sd", "ipl", "live", "fm", "t20", "odi", "bpl"].includes(cleanWord)) {
      return word.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join(" ");
}

function formatHeaderKey(k) {
  const lower = k.toLowerCase().trim();
  if (lower === "user-agent") return "User-Agent";
  if (lower === "referer" || lower === "referrer") return "Referer";
  if (lower === "origin") return "Origin";
  if (lower === "cookie") return "Cookie";
  if (lower === "authorization") return "Authorization";
  if (lower === "content-type") return "Content-Type";
  return k.trim();
}

function decodeBase64Url(str) {
  let t = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = t.length % 4;
  if (pad) t += "=".repeat(4 - pad);
  try {
    return decodeURIComponent(escape(atob(t)));
  } catch (e) {
    try { return atob(t); } catch (e2) { return null; }
  }
}

function extractOriginalUrl(text) {
  if (!text) return "";
  let curr = text.trim();
  for (let depth = 0; depth < 8; depth++) {
    if (curr.includes("key=") || curr.includes("token=") || curr.includes("c=")) {
      try {
        const fakeUrl = /^https?:\/\//i.test(curr) ? curr : "http://localhost" + (curr.startsWith("/") ? "" : "/") + curr;
        const u = new URL(fakeUrl);
        const k = u.searchParams.get("key") || u.searchParams.get("token") || u.searchParams.get("c");
        if (k) {
          const dec = decodeBase64Url(k);
          const candidate = dec ? dec.split("|||")[0].split("|")[0] : "";
          if (candidate && candidate !== curr && /^https?:\/\//i.test(candidate)) {
            curr = candidate;
            continue;
          }
        }
      } catch (e) {}
    }
    break;
  }
  return curr;
}

function parseStreamUrlAndHeaders(streamUrl) {
  let cleanUrl = extractOriginalUrl(streamUrl);
  cleanUrl = cleanUrl.replace(/\[\s*\|Referer=.*?\]/gi, "").replace(/\[\s*\|.*?\]/gi, "");
  const extraHeaders = {};
  let userAgent = "";

  if (cleanUrl.includes("|")) {
    const parts = cleanUrl.split("|");
    cleanUrl = parts[0].trim();
    const queryParams = [];
    for (let i = 1; i < parts.length; i++) {
      const chunk = parts[i].trim();
      if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
      for (const pair of chunk.split("&")) {
        const eqIdx = pair.indexOf("=");
        if (eqIdx === -1) continue;
        const k = pair.substring(0, eqIdx).trim();
        const v = pair.substring(eqIdx + 1).trim();
        const kLower = k.toLowerCase();
        if (kLower === "user-agent") {
          try { userAgent = decodeURIComponent(v); } catch (e) { userAgent = v; }
        } else if (["referer", "origin", "cookie", "authorization", "content-type", "accept"].includes(kLower)) {
          try { extraHeaders[formatHeaderKey(k)] = decodeURIComponent(v); } catch (e) { extraHeaders[formatHeaderKey(k)] = v; }
        } else {
          queryParams.push(`${k}=${v}`);
        }
      }
    }
    if (queryParams.length > 0) {
      cleanUrl += (cleanUrl.includes("?") ? "&" : "?") + queryParams.join("&");
    }
  }
  return { cleanUrl, extraHeaders, userAgent };
}

function preprocessM3u(m3u) {
  if (!m3u) return "";
  let res = m3u.replace(/\r/g, "");
  res = res
    .replace(/(#EXTINF)/gi, "\n$1")
    .replace(/(#KODIPROP)/gi, "\n$1")
    .replace(/(#EXTVLCOPT)/gi, "\n$1")
    .replace(/(#EXTHTTP)/gi, "\n$1");
  res = res.replace(/(#EXTHTTP:\{.*?\}\s*)(https?:\/\/)/gi, "$1\n$2");
  res = res.replace(/(#EXTVLCOPT:[^\n]+?)(https?:\/\/)/gi, "$1\n$2");
  res = res.replace(/(,[^\r\n]+?)(https?:\/\/)/gi, "$1\n$2");
  return res.replace(/\n\s*\n/g, "\n");
}

function normalizeChannelName(name) {
  if (!name) return "";
  let norm = name.toLowerCase().trim();
  norm = norm.replace(/\bgazi\s*tv\b/gi, "gtv");
  norm = norm.replace(/\bt\s*sports\b/gi, "tsports");
  norm = norm.replace(/\bsony\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
  norm = norm.replace(/\bsony\s*sports\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
  norm = norm.replace(/\bstar\s*sports\s*(\d+)\b/gi, "star sports $1");
  norm = norm.replace(/\bbein\s*sports\s*(\d+)\b/gi, "bein sports $1");
  norm = norm.replace(/\bwillow\s*cricket\b/gi, "willow");
  norm = norm.replace(/\b(hd|sd|fhd|uhd|4k|stream|live|back|alt|backup|vip|premium|tv|im|telecom|bd|exclusive)\b/gi, "");
  const cleaned = norm.replace(/[^\p{L}\p{N}]/gu, "");
  return cleaned || norm.replace(/\s+/g, "");
}

function parseAndMergeM3u(rawM3u, origin, type) {
  const rawChannels = [];
  const lines = preprocessM3u(rawM3u).split(/\r?\n/);
  let currentCh = null;

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF")) {
      if (currentCh && currentCh.streams.length > 0) rawChannels.push(currentCh);
      const commaIdx = line.lastIndexOf(",");
      const name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "channel";
      if (name.toLowerCase().includes("welcome to playz tv")) {
        currentCh = null;
        continue;
      }
      const tvgLogoMatch = line.match(/tvg-logo=["']([^"']+)["']/i) || line.match(/tvg-logo=([^\s,"']+)/i);
      const logoMatch = line.match(/\blogo=["']([^"']+)["']/i) || line.match(/\blogo=([^\s,"']+)/i);
      const rawLogo = tvgLogoMatch ? tvgLogoMatch[1] : (logoMatch ? logoMatch[1] : "");
      const logo = rawLogo && rawLogo.trim() ? rawLogo.trim() : `${origin}/public/images/logo.png`;
      const groupMatch = line.match(/group-title=["']([^"']+)["']/i);
      const category = groupMatch ? groupMatch[1] : "Others";
      if (category.toLowerCase().includes("not playing")) {
        currentCh = null;
        continue;
      }
      const tvgIdMatch = line.match(/tvg-id=["']([^"']*)["']/i);
      const tvgNameMatch = line.match(/tvg-name=["']([^"']*)["']/i);
      const tvgCountryMatch = line.match(/tvg-country=["']([^"']*)["']/i);
      const tvgLangMatch = line.match(/tvg-language=["']([^"']*)["']/i);
      currentCh = {
        name: formatTitleCase(name),
        logo,
        category: formatTitleCase(category),
        tvg_id: tvgIdMatch ? tvgIdMatch[1].trim() : "",
        tvg_name: tvgNameMatch ? tvgNameMatch[1].trim() : "",
        tvg_country: tvgCountryMatch ? tvgCountryMatch[1].trim() : "",
        tvg_language: tvgLangMatch ? tvgLangMatch[1].trim() : "",
        streams: [],
        track_details: [],
        annotations: [],
        user_agent: "",
        headers: {},
        license_key: "",
        license_type: ""
      };
    } else if (line.startsWith("#")) {
      if (currentCh) {
        currentCh.annotations.push(line);
        const lowerLine = line.toLowerCase();
        if (lowerLine.startsWith("#kodiprop:inputstream.adaptive.license_key=")) {
          currentCh.license_key = line.substring(line.indexOf("=") + 1).trim();
        } else if (lowerLine.startsWith("#kodiprop:inputstream.adaptive.license_type=")) {
          currentCh.license_type = line.substring(line.indexOf("=") + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-user-agent=")) {
          currentCh.user_agent = line.substring(line.indexOf("=") + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-referrer=") || lowerLine.startsWith("#extvlcopt:http-referer=")) {
          currentCh.headers["Referer"] = line.substring(line.indexOf("=") + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-origin=")) {
          currentCh.headers["Origin"] = line.substring(line.indexOf("=") + 1).trim();
        } else if (lowerLine.startsWith("#exthttp:")) {
          try {
            const parsedHeaders = JSON.parse(line.substring(line.indexOf(":") + 1).trim());
            for (const [k, v] of Object.entries(parsedHeaders)) {
              currentCh.headers[formatHeaderKey(k)] = v;
            }
          } catch (e) {}
        }
      }
    } else if (currentCh) {
      const { cleanUrl, extraHeaders, userAgent: urlUA } = parseStreamUrlAndHeaders(line);
      const lowerLink = cleanUrl.toLowerCase();
      if (!/^https?:\/\//i.test(cleanUrl) || lowerLink.includes("biostartvworld") || (lowerLink.includes("/api/") && (lowerLink.includes("key=") || lowerLink.includes("token=") || lowerLink.includes("c=")))) {
        continue;
      }
      if (Object.keys(extraHeaders).length > 0) Object.assign(currentCh.headers, extraHeaders);
      if (urlUA) currentCh.user_agent = urlUA;
      currentCh.streams.push(cleanUrl);
      currentCh.track_details.push({
        url: cleanUrl,
        headers: Object.keys(currentCh.headers).length > 0 ? { ...currentCh.headers } : undefined,
        user_agent: currentCh.user_agent || undefined,
        license_key: currentCh.license_key || undefined,
        license_type: currentCh.license_type || undefined
      });
    }
  }

  if (currentCh && currentCh.streams.length > 0) rawChannels.push(currentCh);

  const merged = [];
  const channelMap = new Map();

  for (const ch of rawChannels) {
    const norm = normalizeChannelName(ch.name);
    if (!norm) continue;
    if (channelMap.has(norm)) {
      const existing = channelMap.get(norm);
      for (let i = 0; i < ch.streams.length; i++) {
        const s = ch.streams[i];
        if (!existing.streams.includes(s)) {
          existing.streams.push(s);
          if (ch.track_details && ch.track_details[i]) {
            existing.track_details.push(ch.track_details[i]);
          } else {
            existing.track_details.push({
              url: s,
              headers: Object.keys(ch.headers || {}).length > 0 ? { ...ch.headers } : undefined,
              user_agent: ch.user_agent || undefined,
              license_key: ch.license_key || undefined,
              license_type: ch.license_type || undefined
            });
          }
        }
      }
      for (const ann of ch.annotations) {
        if (!existing.annotations.includes(ann)) existing.annotations.push(ann);
      }
      if (ch.headers) existing.headers = { ...existing.headers, ...ch.headers };
      if (ch.name.length > existing.name.length && !ch.name.toLowerCase().includes("backup") && !ch.name.toLowerCase().includes("alt")) {
        existing.name = ch.name;
      }
      if ((existing.logo.includes("logo.png") || !existing.logo) && ch.logo && !ch.logo.includes("logo.png")) existing.logo = ch.logo;
      if (ch.license_key && !existing.license_key) existing.license_key = ch.license_key;
      if (ch.license_type && !existing.license_type) existing.license_type = ch.license_type;
      if (ch.user_agent && !existing.user_agent) existing.user_agent = ch.user_agent;
      if (ch.tvg_id && !existing.tvg_id) existing.tvg_id = ch.tvg_id;
      if (ch.tvg_name && !existing.tvg_name) existing.tvg_name = ch.tvg_name;
      if (ch.tvg_country && !existing.tvg_country) existing.tvg_country = ch.tvg_country;
      if (ch.tvg_language && !existing.tvg_language) existing.tvg_language = ch.tvg_language;
    } else {
      const copy = {
        ...ch,
        streams: [...ch.streams],
        track_details: [...(ch.track_details || [])],
        annotations: [...ch.annotations],
        headers: { ...ch.headers }
      };
      channelMap.set(norm, copy);
      merged.push(copy);
    }
  }

  const usedIds = new Set();
  const result = [];

  for (const ch of merged) {
    if (!ch.streams.length) continue;
    let cleanLicenseKey = ch.license_key || "";
    const licenseHeaders = {};
    if (cleanLicenseKey.includes("|")) {
      const parts = cleanLicenseKey.split("|");
      cleanLicenseKey = parts[0];
      if (parts[1]) {
        for (const pair of parts[1].split("&")) {
          const eqIdx = pair.indexOf("=");
          if (eqIdx !== -1) {
            const k = pair.substring(0, eqIdx).trim();
            const v = pair.substring(eqIdx + 1).trim();
            try { licenseHeaders[formatHeaderKey(decodeURIComponent(k))] = decodeURIComponent(v); } catch (e) { licenseHeaders[formatHeaderKey(k)] = v; }
          }
        }
      }
    }

    const baseSlug = makeSlug(ch.name);
    let channelId = baseSlug;
    let counter = 1;
    while (usedIds.has(channelId)) {
      channelId = `${baseSlug}-${counter++}`;
    }
    usedIds.add(channelId);

    const mergedHeaders = { ...ch.headers, ...licenseHeaders };
    result.push({
      id: channelId,
      name: ch.name,
      logo: ch.logo,
      cat: ch.category,
      category: ch.category,
      tvg_id: ch.tvg_id || undefined,
      tvg_name: ch.tvg_name || undefined,
      tvg_country: ch.tvg_country || undefined,
      tvg_language: ch.tvg_language || undefined,
      stream: ch.streams[0],
      stream_url: ch.streams[0],
      tracks: ch.streams,
      track_details: ch.track_details && ch.track_details.length > 0 ? ch.track_details : undefined,
      license_key: cleanLicenseKey || undefined,
      license_type: ch.license_type || undefined,
      user_agent: ch.user_agent || undefined,
      headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
      annotations: ch.annotations,
      updated_at: new Date().toISOString()
    });
  }

  return result;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }

  const reqUrl = new URL(request.url);
  const referer = request.headers.get("referer") || "";
  const rawType = String(
    reqUrl.searchParams.get("type") ||
      (referer.includes("/akashgo") ? "akashgo" : referer.includes("/ayna") ? "aynaott" : "biostartvworld")
  ).toLowerCase();

  const fnName =
    rawType === "akash" || rawType === "akashgo"
      ? "akashgo"
      : rawType === "ayna" || rawType === "aynaott"
      ? "aynaott"
      : RUNNERS[rawType]
      ? rawType
      : "biostartvworld";

  const bypassCache = reqUrl.searchParams.get("refresh") === "1" || reqUrl.searchParams.get("nocache") === "1";

  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Cache-Control": bypassCache ? "no-store, must-revalidate" : "public, max-age=0, s-maxage=60, must-revalidate"
  };

  const cache = !bypassCache && typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(`${reqUrl.origin}/api/channels-list?type=${fnName}`, { method: "GET" });
  if (cache) {
    try {
      const cachedRes = await cache.match(cacheKey);
      if (cachedRes) return cachedRes;
    } catch (e) {}
  }

  let channelsJson = [];
  const runner = RUNNERS[fnName] || RUNNERS.biostartvworld;

  try {
    const fnRes = await runner({
      request: new Request(`${reqUrl.origin}/${fnName}.m3u`, { method: "GET", headers: request.headers }),
      env
    });
    if (fnRes && fnRes.ok) {
      const rawM3u = await fnRes.text();
      channelsJson = parseAndMergeM3u(rawM3u, reqUrl.origin, fnName);
    }
  } catch (e) {}

  const response = new Response(JSON.stringify(channelsJson), { status: 200, headers });
  if (cache && channelsJson.length > 0 && typeof context.waitUntil === "function") {
    context.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return response;
}

export { RUNNERS, parseAndMergeM3u };
