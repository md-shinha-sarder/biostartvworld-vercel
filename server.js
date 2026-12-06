import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import crypto from 'crypto';
import fs from 'fs';
import { exec, execFile } from 'child_process';
import { promisify } from 'util';
import next from 'next';
import { generateVerifiedPlaylist, loadPlaylistUrlsFromSettings } from './lib/playlist-service.mjs';

const VALID_PLAYLIST_TYPES = new Set([
  'biostartvworld',
  'akashgo',
  'aynaott',
  'iptv',
  'toffee',
  'sports',
  'sports-live',
  'ind',
  'roarzone',
  'akashgolive',
]);

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const dev = process.env.NODE_ENV !== 'production';
const nextApp = next({ dev });
const handleNext = nextApp.getRequestHandler();

await nextApp.prepare();

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 3000;

app.all('/_next/*', (req, res) => handleNext(req, res));

app.use('/api', express.raw({ type: '*/*', limit: '10mb' }));

const SB_URL = process.env.SB_URL || "https://c--e9f1a34b-75d0-4b85-ab04-252fe2be2083-prod.lovable.cloud";
const SB_KEY = process.env.SB_KEY || "sb_publishable_glZm6ztPEsbN65jNALsVYg_YAAkiBtT";

const SECRET_KEY = Buffer.from("f4e3c2b1a09f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d", "hex");
const IV_LENGTH = 16;

const ipRequestCounts = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000;
const MAX_REQUESTS_PER_MINUTE = 180;

setInterval(() => {
  ipRequestCounts.clear();
}, RATE_LIMIT_WINDOW);

app.use((req, res, next) => {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  
  const isStaticAsset = req.path.startsWith('/public/') || 
                        req.path.startsWith('/ayna') || 
                        req.path === '/favicon.ico' || 
                        req.path === '/script.js' || 
                        req.path === '/style.css' || 
                        req.path === '/' ||
                        req.path.startsWith('/api/') ||
                        req.query.key ||
                        req.path.endsWith('.m3u8') ||
                        req.path.endsWith('.ts') ||
                        req.path.endsWith('.m3u');
                        
  if (!isStaticAsset) {
    const current = ipRequestCounts.get(ip) || 0;
    if (current >= MAX_REQUESTS_PER_MINUTE) {
      res.header("Retry-After", "60");
      return res.status(429).send("Too many requests from this IP. Please try again in a minute.");
    }
    ipRequestCounts.set(ip, current + 1);
  }

  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS, POST, PUT");
  res.header("Access-Control-Allow-Headers", "*");
  res.header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, Content-Type");
  res.header("X-Content-Type-Options", "nosniff");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

const encodeB64 = (str) => {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

const decodeB64 = (str) => {
  let t = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = t.length % 4;
  if (pad) t += "=".repeat(4 - pad);
  try {
    return Buffer.from(t, 'base64').toString('utf8');
  } catch (e) {
    return null;
  }
};

const encryptUrl = (text) => {
  if (!text) return "";
  return encodeB64(text);
};

const decryptUrl = (encryptedText) => {
  if (!encryptedText) return "";
  try {
    let text = encryptedText;
    try {
      text = decodeURIComponent(text);
    } catch (e) {}
    const parts = text.split(':');
    let decryptedStr = "";
    if (parts.length < 2) {
      decryptedStr = decodeB64(text) || "";
    } else {
      const iv = Buffer.from(parts.shift(), 'hex');
      const encrypted = Buffer.from(parts.join(':'), 'hex');
      const decipher = crypto.createDecipheriv('aes-256-cbc', SECRET_KEY, iv);
      let decrypted = decipher.update(encrypted);
      decrypted = Buffer.concat([decrypted, decipher.final()]);
      decryptedStr = decrypted.toString('utf8');
    }
    if (decryptedStr && decryptedStr.includes('|')) {
      return decryptedStr.split('|')[0];
    }
    return decryptedStr;
  } catch (e) {
    const decoded = decodeB64(encryptedText);
    if (decoded && decoded.includes('|')) {
      return decoded.split('|')[0];
    }
    return decoded || "";
  }
};

const decryptStreamRequest = (encryptedText) => {
  if (!encryptedText) return { url: "", userAgent: "", headers: {} };
  try {
    let text = encryptedText.trim();
    try {
      text = decodeURIComponent(text);
    } catch (e) {}

    // 1. Direct plain URL check (http://, https://, //)
    if (/^(https?:|\/\/)/i.test(text)) {
      const rawUrl = text.startsWith("//") ? "https:" + text : text;
      if (rawUrl.includes("|||")) {
        const segs = rawUrl.split("|||");
        let headers = {};
        if (segs[2]) {
          try { headers = JSON.parse(segs[2]); } catch (e) {}
        }
        return { url: segs[0], userAgent: segs[1] || "", headers };
      }
      if (rawUrl.includes("|")) {
        const segs = rawUrl.split("|");
        return { url: segs[0], userAgent: "", headers: {} };
      }
      return { url: rawUrl, userAgent: "", headers: {} };
    }

    // 2. Try AES decryption if in iv:ciphertext format
    let decryptedStr = "";
    if (text.includes(':') && text.split(':')[0].length === 32) {
      try {
        const parts = text.split(':');
        const iv = Buffer.from(parts.shift(), 'hex');
        const encrypted = Buffer.from(parts.join(':'), 'hex');
        const decipher = crypto.createDecipheriv('aes-256-cbc', SECRET_KEY, iv);
        let decrypted = decipher.update(encrypted);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        decryptedStr = decrypted.toString('utf8');
      } catch (e) {}
    }

    // 3. Fall back to Base64 decode
    if (!decryptedStr) {
      decryptedStr = decodeB64(text) || "";
    }

    // 4. Fallback if text itself is raw URL without protocol match earlier
    if (!decryptedStr && /^https?:\/\//i.test(encryptedText)) {
      decryptedStr = encryptedText;
    }

    if (!decryptedStr) {
      return { url: "", userAgent: "", headers: {} };
    }

    if (decryptedStr.includes("|||")) {
      const segs = decryptedStr.split("|||");
      const url = segs[0];
      const userAgent = segs[1] || "";
      let headers = {};
      if (segs[2]) {
        try {
          headers = JSON.parse(segs[2]);
        } catch (e) {}
      }
      return { url, userAgent, headers };
    }

    if (decryptedStr.includes("|")) {
      const segs = decryptedStr.split("|");
      return { url: segs[0], userAgent: "", headers: {} };
    }

    return { url: decryptedStr, userAgent: "", headers: {} };
  } catch (e) {
    const decoded = decodeB64(encryptedText);
    if (decoded) {
      if (decoded.includes("|||")) {
        const segs = decoded.split("|||");
        let headers = {};
        if (segs[2]) {
          try { headers = JSON.parse(segs[2]); } catch(err) {}
        }
        return { url: segs[0], userAgent: segs[1] || "", headers };
      }
      if (decoded.includes("|")) {
        return { url: decoded.split("|")[0], userAgent: "", headers: {} };
      }
      return { url: decoded, userAgent: "", headers: {} };
    }
    if (/^https?:\/\//i.test(encryptedText)) {
      return { url: encryptedText, userAgent: "", headers: {} };
    }
    return { url: "", userAgent: "", headers: {} };
  }
};

function extractOriginalUrl(text) {
  if (!text) return "";
  let curr = text.trim();
  let depth = 0;
  while (depth < 10) {
    if (curr.includes("/api/key/")) {
      try {
        const afterKey = curr.substring(curr.indexOf("/api/key/") + "/api/key/".length).split('/')[0].split('?')[0];
        if (afterKey) {
          const dec = decryptStreamRequest(decodeURIComponent(afterKey));
          if (dec && dec.url && dec.url !== curr && /^https?:\/\//i.test(dec.url)) {
            curr = dec.url;
            depth++;
            continue;
          }
        }
      } catch (e) {}
    }
    if (curr.includes("key=") || curr.includes("token=") || curr.includes("c=")) {
      try {
        let fakeUrlStr = curr;
        if (!fakeUrlStr.startsWith("http://") && !fakeUrlStr.startsWith("https://")) {
          fakeUrlStr = "http://localhost" + (fakeUrlStr.startsWith("/") ? "" : "/") + fakeUrlStr;
        }
        const u = new URL(fakeUrlStr);
        const k = u.searchParams.get("key") || u.searchParams.get("token") || u.searchParams.get("c");
        if (k) {
          const dec = decryptStreamRequest(k);
          if (dec && dec.url && dec.url !== curr && /^https?:\/\//i.test(dec.url)) {
            curr = dec.url;
            depth++;
            continue;
          }
        }
      } catch (e) {}
    }
    break;
  }
  return curr;
}

const makeSlug = t => (t || 'channel').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'channel';
const formatTitleCase = text => {
  if (!text) return "";
  return text.split(/\s+/).map(word => {
    if (!word) return "";
    const cleanWord = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanWord === "tv" || cleanWord === "hd" || cleanWord === "sd" || cleanWord === "ipl" || cleanWord === "live" || cleanWord === "fm" || cleanWord === "t20" || cleanWord === "odi" || cleanWord === "bpl") {
      return word.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join(' ');
};

function formatHeaderKey(k) {
  const lower = k.toLowerCase().trim();
  if (lower === 'user-agent') return 'User-Agent';
  if (lower === 'referer' || lower === 'referrer') return 'Referer';
  if (lower === 'origin') return 'Origin';
  if (lower === 'cookie') return 'Cookie';
  if (lower === 'authorization') return 'Authorization';
  if (lower === 'content-type') return 'Content-Type';
  return k.trim();
}

function parseStreamUrlAndHeaders(streamUrl) {
  let cleanUrl = extractOriginalUrl(streamUrl);
  cleanUrl = cleanUrl.replace(/\[\s*\|Referer=.*?\]/gi, "");
  cleanUrl = cleanUrl.replace(/\[\s*\|.*?\]/gi, "");
  const extraHeaders = {};
  let userAgent = "";

  if (cleanUrl.includes('|')) {
    const parts = cleanUrl.split('|');
    cleanUrl = parts[0].trim();
    const queryParams = [];

    for (let i = 1; i < parts.length; i++) {
      const chunk = parts[i].trim();
      if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
      const hp = chunk.split('&');
      for (const pair of hp) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx !== -1) {
          const k = pair.substring(0, eqIdx).trim();
          const v = pair.substring(eqIdx + 1).trim();
          const kLower = k.toLowerCase();

          if (kLower === 'user-agent') {
            try { userAgent = decodeURIComponent(v); } catch (e) { userAgent = v; }
          } else if (kLower === 'referer' || kLower === 'origin' || kLower === 'cookie' || kLower === 'authorization' || kLower === 'content-type' || kLower === 'accept') {
            try {
              extraHeaders[formatHeaderKey(k)] = decodeURIComponent(v);
            } catch (e) {
              extraHeaders[formatHeaderKey(k)] = v;
            }
          } else {
            // It is a CDN edge token or URL query parameter (e.g. edge-key-pair-id, edge-policy, edge-signature)
            queryParams.push(`${k}=${v}`);
          }
        }
      }
    }

    if (queryParams.length > 0) {
      const sep = cleanUrl.includes('?') ? '&' : '?';
      cleanUrl += sep + queryParams.join('&');
    }
  }
  return { cleanUrl, extraHeaders, userAgent };
}

function getHeadersForUrl(url, clientHeaders = {}, slug = null) {
  const headers = {};
  const lowercaseUrl = url.toLowerCase();

  if (lowercaseUrl.includes("tapmad")) {
    headers["Referer"] = "https://www.tapmad.com/";
    headers["Origin"] = "https://www.tapmad.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else if (lowercaseUrl.includes("fancode")) {
    headers["Referer"] = "https://fancode.com/";
    headers["Origin"] = "https://fancode.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else if (lowercaseUrl.includes("roar") || lowercaseUrl.includes("tsports")) {
    headers["Referer"] = "https://www.tsports.com/";
    headers["Origin"] = "https://www.tsports.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else if (lowercaseUrl.includes("akashgo") || lowercaseUrl.includes("gpcdn") || lowercaseUrl.includes("bingeakashgo")) {
    headers["Referer"] = "https://akashgo.com/";
    headers["Origin"] = "https://akashgo.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else if (lowercaseUrl.includes("akashim")) {
    headers["Referer"] = "https://akashim.akashdth.com/";
    headers["Origin"] = "https://akashim.akashdth.com";
    headers["User-Agent"] = "VLC/3.0.16 LibVLC/3.0.16";
  } else if (lowercaseUrl.includes("akash")) {
    // Fallback for general akash
    headers["Referer"] = "https://akashim.akashdth.com/";
    headers["Origin"] = "https://akashim.akashdth.com";
    headers["User-Agent"] = "VLC/3.0.16 LibVLC/3.0.16";
  } else if (lowercaseUrl.includes("toffee")) {
    headers["Referer"] = "https://toffeelive.com/";
    headers["Origin"] = "https://toffeelive.com";
    headers["User-Agent"] = "okhttp/4.11.0";
  } else if (lowercaseUrl.includes("bioscopelive") || lowercaseUrl.includes("bioscope")) {
    headers["Referer"] = "https://www.bioscopelive.com/";
    headers["Origin"] = "https://www.bioscopelive.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else if (lowercaseUrl.includes("aynaott") || lowercaseUrl.includes("aynascope")) {
    headers["Referer"] = "https://web.aynaott.com/";
    headers["Origin"] = "https://web.aynaott.com";
    headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  } else {
    const clientUA = clientHeaders["user-agent"];
    headers["User-Agent"] = (clientUA && !/^node$/i.test(clientUA.trim())) ? clientUA : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  }

  if (!headers["Accept"]) headers["Accept"] = "*/*";
  if (!headers["Accept-Language"]) headers["Accept-Language"] = "en-US,en;q=0.9";
  headers["Connection"] = "keep-alive";

  try {
    const parsed = new URL(url);
    if (!headers["Referer"]) headers["Referer"] = parsed.origin + "/";
    if (!headers["Origin"]) headers["Origin"] = parsed.origin;
  } catch (e) {}

  const headersToForward = [
    "range",
    "x-playback-session-id",
    "icy-metadata"
  ];
  headersToForward.forEach(h => {
    if (clientHeaders[h]) {
      headers[h] = clientHeaders[h];
    }
  });

  try {
    const findInCache = (type) => {
      const list = cache[type]?.json || [];
      if (slug && slug !== 's' && slug !== 'api') {
        const foundBySlug = list.find(c => c.id === slug);
        if (foundBySlug) return foundBySlug;
      }
      const foundExact = list.find(c => c.stream_url === url);
      if (foundExact) return foundExact;
      
      const foundPrefix = list.find(c => {
        try {
          const base = c.stream_url.substring(0, c.stream_url.lastIndexOf('/') + 1);
          return base && base.length > 20 && url.startsWith(base);
        } catch (e) { return false; }
      });
      return foundPrefix;
    };
    let cachedCh = null;
    for (const cType of Object.keys(cache)) {
      cachedCh = findInCache(cType);
      if (cachedCh) break;
    }
    if (cachedCh) {
      if (cachedCh.headers) {
        Object.assign(headers, cachedCh.headers);
      }
      if (cachedCh.user_agent) {
        headers["User-Agent"] = cachedCh.user_agent;
      }
    }
  } catch (err) {}

  return headers;
}

async function fetchWithManualRedirect(url, options = {}, maxRedirects = 5, slug = null) {
  let currentUrl = url;
  let attempts = 0;
  let cookies = [];

  while (attempts < maxRedirects) {
    const fetchOptions = {
      ...options,
      redirect: 'manual'
    };
    if (!fetchOptions.signal) {
      const isSegment = /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(currentUrl);
      fetchOptions.signal = AbortSignal.timeout(isSegment ? 12000 : 5000);
    }

    const headers = options.skipDefaultHeaders ? {} : getHeadersForUrl(currentUrl, options.clientHeaders || {}, slug);
    fetchOptions.headers = {
      ...headers,
      ...options.headers
    };

    const existingCookie = fetchOptions.headers["Cookie"] || fetchOptions.headers["cookie"] || "";
    if (cookies.length > 0) {
      const mergedCookies = existingCookie ? [existingCookie, ...cookies] : cookies;
      fetchOptions.headers["Cookie"] = mergedCookies.join("; ");
    }

    const response = await fetch(currentUrl, fetchOptions);

    const setCookie = response.headers.get('set-cookie');
    if (setCookie) {
      const parts = setCookie.split(',').map(c => c.split(';')[0].trim());
      cookies.push(...parts);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return response;
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = nextUrl;
      attempts++;
    } else {
      return response;
    }
  }

  throw new Error('Too many redirects');
}

app.get('/api/site-settings', async (req, res) => {
  try {
    const type = req.query.type || (req.get('referer')?.includes('/akashgo') ? 'akashgo' : (req.get('referer')?.includes('/ayna') ? 'ayna' : 'default'));
    if (type === 'akashgo') {
      return res.json({
        site_name: "AKASH GO",
        logo_url: "/akashgo/icon.png",
        watermark_url: "",
        telegram_url: "https://t.me/biostartvworld24"
      });
    }
    if (type === 'ayna') {
      return res.json({
        site_name: "Ayna",
        logo_url: "/public/images/ayna_logo.svg",
        watermark_url: "/public/images/ayna_logo.svg",
        telegram_url: "https://t.me/biostartvworld24"
      });
    }
    const localSettingsPath = path.join(__dirname, 'public', 'data', 'settings.json');
    if (fs.existsSync(localSettingsPath)) {
      try {
        const localData = JSON.parse(fs.readFileSync(localSettingsPath, 'utf8'));
        return res.json(localData);
      } catch (e) {}
    }

    return res.json({
      site_name: "Biostar TV World",
      logo_url: "/public/images/logo.png",
      watermark_url: "/public/images/logo.png",
      telegram_url: "https://t.me/biostartvworld24",
      notice_title: "Welcome to Biostar TV World!",
      notice_text: "For the best experience, latest updates, and support, please join our official Telegram channel.",
      notice_enabled: true
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Site Settings & SEO
app.post('/api/site-settings', async (req, res) => {
  try {
    let payload = req.body;
    if (Buffer.isBuffer(payload)) {
      try { payload = JSON.parse(payload.toString('utf8')); } catch(e) {}
    } else if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch(e) {}
    }
    const localSettingsPath = path.join(__dirname, 'public', 'data', 'settings.json');
    let current = {};
    if (fs.existsSync(localSettingsPath)) {
      try { current = JSON.parse(fs.readFileSync(localSettingsPath, 'utf8')); } catch (e) {}
    }
    const updated = { ...current, ...(payload || {}) };
    fs.writeFileSync(localSettingsPath, JSON.stringify(updated, null, 2), 'utf8');
    return res.json({ success: true, settings: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Add / Update / Delete Playlist Sources
app.post('/api/admin/playlists', async (req, res) => {
  try {
    let payload = req.body;
    if (Buffer.isBuffer(payload)) {
      try { payload = JSON.parse(payload.toString('utf8')); } catch(e) {}
    } else if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch(e) {}
    }
    const { action, group, url, oldUrl } = payload || {};
    const localSettingsPath = path.join(__dirname, 'public', 'data', 'settings.json');
    let settings = {};
    if (fs.existsSync(localSettingsPath)) {
      try { settings = JSON.parse(fs.readFileSync(localSettingsPath, 'utf8')); } catch(e) {}
    }
    settings.playlists = settings.playlists || {};
    const targetGroup = group || "biostartvworld";
    let list = settings.playlists[targetGroup] || [];

    if (action === "add" && url) {
      if (!list.includes(url.trim())) list.push(url.trim());
    } else if (action === "delete" && url) {
      list = list.filter(u => u !== url.trim());
    } else if (action === "edit" && oldUrl && url) {
      list = list.map(u => u === oldUrl.trim() ? url.trim() : u);
    } else if (action === "set" && Array.isArray(payload.urls)) {
      list = payload.urls;
    }
    settings.playlists[targetGroup] = list;
    fs.writeFileSync(localSettingsPath, JSON.stringify(settings, null, 2), 'utf8');
    
    // Invalidate memory cache and trigger Python regeneration so next request gets fresh data
    if (cache[targetGroup]) {
      cache[targetGroup].lastGenTime = null;
    }
    refreshPythonPlaylist(targetGroup);

    return res.json({ success: true, playlists: settings.playlists });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Edit Channel Info (name, logo, stream, category)
app.post('/api/admin/channel', async (req, res) => {
  try {
    let payload = req.body;
    if (Buffer.isBuffer(payload)) {
      try { payload = JSON.parse(payload.toString('utf8')); } catch(e) {}
    } else if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch(e) {}
    }
    const { id, name, logo, stream, category, portalType } = payload || {};
    if (!id) return res.status(400).json({ error: "Missing channel id" });

    const pType = portalType || "biostartvworld";
    const chList = Array.isArray(cache[pType]?.json) ? cache[pType].json : [];

    const idx = chList.findIndex(c => c.id === id);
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
        chList[idx].tracks = [stream, ...(chList[idx].tracks || []).filter(t => t !== stream)];
      }
      return res.json({ success: true, channel: chList[idx] });
    }
    return res.status(404).json({ error: "Channel not found" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

function getRequestOrigin(req) {
  const fwdHost = req.headers['x-forwarded-host'] ? req.headers['x-forwarded-host'].toString().split(',')[0].trim() : '';
  const host = fwdHost || req.get('host') || `localhost:${PORT}`;
  let proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0].trim();
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) && !fwdHost) {
    proto = 'http';
  }
  return `${proto}://${host}`;
}

app.get('/api/channels-list', async (req, res) => {
  try {
    const origin = getRequestOrigin(req);
    const rawType = String(req.query.type || (req.get('referer')?.includes('/akashgo') ? 'akashgo' : (req.get('referer')?.includes('/ayna') ? 'aynaott' : 'biostartvworld'))).toLowerCase();
    const playlistName = (rawType === 'akashgo' || rawType === 'akash')
      ? 'akashgo'
      : ((rawType === 'aynaott' || rawType === 'ayna')
        ? 'aynaott'
        : (VALID_PLAYLIST_TYPES.has(rawType) ? rawType : 'biostartvworld'));

    const bypassCache = req.query.refresh === '1' || req.query.nocache === '1';
    if (bypassCache && cache[playlistName]) {
      cache[playlistName].lastGenTime = null;
    }

    const data = await getPlaylist(playlistName, getConfiguredUrls(playlistName, []), origin);
    return res.json(data.json || []);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.all("/api/clean-playlist", async (req, res) => {
  try {
    let targetUrl = req.query.url || "https://raw.githubusercontent.com/srhady/Hady/refs/heads/main/akash_live.m3u";
    let rawM3u = "";

    if (req.method === "POST" && req.body) {
      if (typeof req.body === 'string' && req.body.trim()) {
        rawM3u = req.body;
      } else if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        rawM3u = req.body.toString('utf8');
      } else if (req.body.content) {
        rawM3u = req.body.content;
      } else if (req.body.url) {
        targetUrl = req.body.url;
      }
    }

    if (!rawM3u && targetUrl) {
      const resp = await fetch(targetUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        signal: AbortSignal.timeout(15000)
      });
      if (!resp.ok) {
        return res.status(resp.status).json({ error: `Failed to fetch target playlist: ${resp.status}` });
      }
      rawM3u = await resp.text();
    }

    if (!rawM3u) {
      return res.status(400).json({ error: "No M3U content or valid URL provided." });
    }

    const cleanedM3u = cleanM3uContent(rawM3u);
    const origin = getRequestOrigin(req);
    const parsedChannels = parseM3uToJSON(cleanedM3u, origin);

    if (req.query.format === "json" || req.headers.accept?.includes("application/json")) {
      return res.json({
        totalChannels: parsedChannels.length,
        m3u: cleanedM3u,
        channels: parsedChannels
      });
    }

    res.header("Content-Type", "text/plain; charset=utf-8");
    res.header("Access-Control-Allow-Origin", "*");
    return res.send(cleanedM3u);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.all([
  '/proxy', '/play', '/stream', '/hls', '/live',
  '/proxy/*', '/play/*', '/stream/*', '/hls/*', '/live/*',
  '/api/proxy', '/api/play', '/api/stream', '/api/hls', '/api/live',
  '/api/v1/proxy', '/api/v1/play', '/api/v1/stream',
  '/api/*'
], async (req, res, next) => {
  if (req.path === '/api/site-settings' || req.path === '/api/channels-list' || req.path === '/api/py_playlist' || req.path === '/api/clean-playlist' || req.path === '/api/resolve' || req.path.startsWith('/api/admin')) {
    return next();
  }

  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS, POST, PUT, DELETE");
  res.header("Access-Control-Allow-Headers", "*");
  res.header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition");
  res.header("Cross-Origin-Resource-Policy", "cross-origin");

  let key = req.query.url || req.query.stream || req.query.link || req.query.src || req.query.key || req.query.token || req.query.c || req.query.q;
  if (!key && (req.method === 'POST' || req.method === 'PUT') && req.body) {
    if (typeof req.body === 'string' && /^https?:\/\//i.test(req.body.trim())) {
      key = req.body.trim();
    } else if (typeof req.body === 'object' && req.body.url) {
      key = req.body.url;
    }
  }

  let ext = (req.query.ext || "").toLowerCase();
  let relativePath = "";

  if (req.path.startsWith('/api/key/')) {
    const parts = req.path.substring('/api/key/'.length).split('/');
    if (parts.length >= 1) {
      key = decodeURIComponent(parts[0]);
      if (parts.length > 1) {
        relativePath = parts.slice(1).join('/');
      }
    }
  } else {
    const matchedPrefix = req.path.match(/^\/(?:api\/)?(?:v1\/)?(proxy|play|stream|hls|live)\/(.+)/i);
    if (matchedPrefix) {
      const subPath = matchedPrefix[2];
      const parts = subPath.split('/');
      if (!key && parts[0]) {
        key = decodeURIComponent(parts[0]);
      }
      if (parts.length > 1) {
        relativePath = parts.slice(1).join('/');
      }
    }
  }

  const slugMatch = req.path.match(/^\/(?:api\/)?(?:v1\/)?([^\/\.\?]+)/i);
  const slug = slugMatch ? slugMatch[1] : null;

  if (!key && slug && !['s', 'api', 'key', 'proxy', 'play', 'stream', 'hls', 'live', 'v1'].includes(slug.toLowerCase())) {
    for (const cType of Object.keys(cache)) {
      const list = cache[cType]?.json || [];
      const cleanSlug = slug.replace(/\.m3u8?$/i, '').toLowerCase();
      const foundCh = list.find(c => c.id === slug || c.id === cleanSlug);
      if (foundCh && foundCh.stream_url) {
        key = foundCh.stream_url;
        break;
      }
    }
  }

  if (!key) {
    return res.status(400).send("Missing stream key or url.");
  }

  const decrypted = decryptStreamRequest(key);
  let realUrl = decrypted.url;
  let userAgent = decrypted.userAgent;
  let customHeaders = decrypted.headers || {};

  if (!realUrl || !/^(https?:|\/\/)/i.test(realUrl)) {
    return res.status(400).send("Invalid stream key or url.");
  }

  if (relativePath) {
    try {
      const relParts = relativePath.split('/');
      const firstSegment = relParts[0];
      const decryptedSegment = decryptStreamRequest(firstSegment);

      if (decryptedSegment && decryptedSegment.url && /^(https?:|\/\/)/i.test(decryptedSegment.url)) {
        realUrl = decryptedSegment.url;
        if (decryptedSegment.userAgent) {
          userAgent = decryptedSegment.userAgent;
        }
        if (decryptedSegment.headers && Object.keys(decryptedSegment.headers).length > 0) {
          customHeaders = { ...customHeaders, ...decryptedSegment.headers };
        }
      } else {
        const urlObj = new URL(realUrl);
        const decPathname = urlObj.pathname;
        const decFilename = decPathname.substring(decPathname.lastIndexOf('/') + 1);
        const reqFilename = relativePath.includes('/') ? relativePath.substring(relativePath.lastIndexOf('/') + 1) : relativePath;

        // Only treat relativePath as a virtual wrapper when realUrl actually points to a file (decFilename non-empty),
        // NOT when realUrl is a directory/BaseURL ending in '/' (e.g. DASH MPD BaseURL)
        const isVirtualWrapper = relParts.length === 1 && !!decFilename;

        if (isVirtualWrapper || (decFilename && reqFilename && (decFilename === reqFilename || decFilename.toLowerCase() === reqFilename.toLowerCase()))) {
          // Keep realUrl as-is!
        } else if (relativePath.startsWith('http://') || relativePath.startsWith('https://')) {
          realUrl = relativePath;
        } else if (relativePath.startsWith('/')) {
          realUrl = urlObj.origin + relativePath;
          if (urlObj.search && !realUrl.includes('?')) realUrl += urlObj.search;
        } else {
          // Inner relative segment from playlist manifest
          const urlWithoutSearch = realUrl.split('?')[0];
          const baseUrl = urlWithoutSearch.substring(0, urlWithoutSearch.lastIndexOf('/') + 1);
          realUrl = baseUrl + relativePath;
          if (urlObj.search && !realUrl.includes('?')) {
            realUrl += urlObj.search;
          }
        }
      }
    } catch (e) {
    }
  }

  const { cleanUrl, extraHeaders, userAgent: urlUA } = parseStreamUrlAndHeaders(realUrl);
  realUrl = cleanUrl;

  if (req.query.direct === "1" || req.query.redirect === "1") {
    if (realUrl && (realUrl.startsWith("http://") || realUrl.startsWith("https://"))) {
      return res.redirect(302, realUrl);
    }
  }

  let cachedCh = null;
  try {
    const findInCache = (type) => {
      const list = cache[type]?.json || [];
      if (slug && !['s', 'api', 'key', 'proxy', 'play', 'stream', 'hls', 'live'].includes(slug.toLowerCase())) {
        const foundBySlug = list.find(c => c.id === slug || c.id === slug.replace(/\.m3u8?$/i, ''));
        if (foundBySlug) return foundBySlug;
      }
      const foundExact = list.find(c => c.stream_url === realUrl || (c.tracks && c.tracks.includes(realUrl)));
      if (foundExact) return foundExact;

      const pathParts = req.path.split('/');
      const lastPart = pathParts[pathParts.length - 1] || "";
      const basePart = lastPart.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
      if (basePart && basePart.length > 2 && !['live', 'index', 'chunk', 'tracks-v1a1', 'mono', 'playlist', 'video', 'master'].includes(basePart)) {
        const foundByPath = list.find(c => c.id === basePart || c.id.toLowerCase().includes(basePart) || basePart.includes(c.id.toLowerCase()));
        if (foundByPath) return foundByPath;
      }
      return null;
    };
    for (const cType of Object.keys(cache)) {
      cachedCh = findInCache(cType);
      if (cachedCh) break;
    }
  } catch (e) {}

  const upstreamHeaders = getHeadersForUrl(realUrl, req.headers, slug);
  
  if (userAgent) {
    upstreamHeaders["User-Agent"] = userAgent;
  } else if (urlUA) {
    upstreamHeaders["User-Agent"] = urlUA;
  }
  
  if (extraHeaders && Object.keys(extraHeaders).length > 0) {
    Object.assign(upstreamHeaders, extraHeaders);
  }

  if (customHeaders && Object.keys(customHeaders).length > 0) {
    for (const [k, v] of Object.entries(customHeaders)) {
      upstreamHeaders[formatHeaderKey(k)] = v;
    }
  }

  const allHeadersToScan = { ...(cachedCh?.headers || {}), ...extraHeaders, ...customHeaders };
  const cookieStr = allHeadersToScan["Cookie"] || allHeadersToScan["cookie"] || "";
  if (cookieStr && !upstreamHeaders["Cookie"] && !upstreamHeaders["cookie"]) {
    upstreamHeaders["Cookie"] = cookieStr;
  }

  const normalizedUpstreamHeaders = {};
  const isGetOrHead = req.method === "GET" || req.method === "HEAD";
  for (const [k, v] of Object.entries(upstreamHeaders)) {
    if (v !== undefined && v !== null) {
      if (isGetOrHead && k.toLowerCase().trim() === "content-type") {
        continue;
      }
      normalizedUpstreamHeaders[formatHeaderKey(k)] = v;
    }
  }

  const reqHost = (req.headers['x-forwarded-host'] || req.get('host') || '').toString().split(',')[0].trim();
  const proxySelfBase = '/api/key';

  let fetchOptions = {
    method: req.method,
    headers: normalizedUpstreamHeaders,
    redirect: 'manual'
  };

  if ((req.method === 'POST' || req.method === 'PUT') && req.body) {
    if (Buffer.isBuffer(req.body) && req.body.length > 0) {
      fetchOptions.body = req.body;
    } else if (typeof req.body === 'string' && req.body.length > 0) {
      fetchOptions.body = req.body;
    } else if (Object.keys(req.body).length > 0) {
      fetchOptions.body = JSON.stringify(req.body);
    }
  }

  let streamResponse;
  let fetchFailed = false;

  // Fast streaming UA / header selection
  const primaryUA = userAgent || urlUA || normalizedUpstreamHeaders["User-Agent"] || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
  const isSegment = /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(realUrl);
  const attempts = [{ ua: primaryUA, stripSyntheticReferer: false }];
  if (!isSegment) {
    if (!primaryUA.includes("VLC")) {
      attempts.push({ ua: "VLC/3.0.16 LibVLC/3.0.16", stripSyntheticReferer: false });
    }
    const hasExplicitReferer = Boolean((extraHeaders && (extraHeaders.Referer || extraHeaders.referer)) || (customHeaders && (customHeaders.Referer || customHeaders.referer)));
    if (!hasExplicitReferer) {
      attempts.push({ ua: primaryUA, stripSyntheticReferer: true });
    }
  }

  for (const att of attempts) {
    try {
      const attemptHeaders = { ...normalizedUpstreamHeaders, "User-Agent": att.ua };
      if (att.stripSyntheticReferer) {
        delete attemptHeaders["Referer"];
        delete attemptHeaders["Origin"];
      }
      streamResponse = await fetchWithManualRedirect(realUrl, {
        ...fetchOptions,
        headers: attemptHeaders,
        clientHeaders: req.headers,
        skipDefaultHeaders: att.stripSyntheticReferer
      }, 4, slug);

      if (streamResponse && streamResponse.ok) {
        userAgent = att.ua;
        fetchFailed = false;
        break;
      } else {
        fetchFailed = true;
        // Only retry alternate UA/headers on 401/403 (auth/hotlink), fail fast on 404/5xx
        if (streamResponse && streamResponse.status !== 401 && streamResponse.status !== 403) {
          break;
        }
      }
    } catch (error) {
      fetchFailed = true;
      break;
    }
  }

  // Automated failover for channel streams (capped time budget so client doesn't stall)
  if (fetchFailed) {
    if (cachedCh && cachedCh.tracks && cachedCh.tracks.length > 1) {
      const failoverStart = Date.now();
      for (let tIdx = 0; tIdx < cachedCh.tracks.length; tIdx++) {
        if (Date.now() - failoverStart > 7000) break;
        const track = cachedCh.tracks[tIdx];
        const trackMeta = cachedCh.track_details && cachedCh.track_details[tIdx];
        const { cleanUrl, extraHeaders: trackHeaders, userAgent: trackUA } = parseStreamUrlAndHeaders(track);
        if (cleanUrl === realUrl) continue;

        try {
          const trackUpstreamHeaders = getHeadersForUrl(cleanUrl, req.headers, slug);
          if (trackMeta) {
            if (trackMeta.user_agent) {
              trackUpstreamHeaders["User-Agent"] = trackMeta.user_agent;
            } else if (trackUA) {
              trackUpstreamHeaders["User-Agent"] = trackUA;
            }
            if (trackMeta.headers) {
              for (const [k, v] of Object.entries(trackMeta.headers)) {
                trackUpstreamHeaders[formatHeaderKey(k)] = v;
              }
            }
          } else {
            if (trackUA) {
              trackUpstreamHeaders["User-Agent"] = trackUA;
            } else if (cachedCh.user_agent) {
              trackUpstreamHeaders["User-Agent"] = cachedCh.user_agent;
            } else if (userAgent) {
              trackUpstreamHeaders["User-Agent"] = userAgent;
            }
            if (cachedCh.headers) {
              for (const [k, v] of Object.entries(cachedCh.headers)) {
                trackUpstreamHeaders[formatHeaderKey(k)] = v;
              }
            }
          }
          if (trackHeaders && Object.keys(trackHeaders).length > 0) {
            Object.assign(trackUpstreamHeaders, trackHeaders);
          }

          const normHeaders = {};
          for (const [k, v] of Object.entries(trackUpstreamHeaders)) {
            if (v !== undefined && v !== null) {
              if (isGetOrHead && k.toLowerCase().trim() === "content-type") continue;
              normHeaders[formatHeaderKey(k)] = v;
            }
          }

          const testResponse = await fetchWithManualRedirect(cleanUrl, {
            ...fetchOptions,
            headers: normHeaders,
            clientHeaders: req.headers
          }, 4, slug);

          if (testResponse && testResponse.ok) {
            streamResponse = testResponse;
            realUrl = cleanUrl;
            if (trackUA) userAgent = trackUA;
            Object.assign(customHeaders, trackHeaders);
            fetchFailed = false;
            break;
          }
        } catch (err) {}
      }
    }
  }
 
  if (fetchFailed || !streamResponse || !streamResponse.ok) {
    const upStatus = streamResponse ? streamResponse.status : 502;
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS, POST, PUT, DELETE");
    res.header("Access-Control-Allow-Headers", "*");
    res.header("Cache-Control", "no-store");
    return res.status(502).type("text/plain").send(`Error: Stream Offline (${upStatus})`);
  }

  const contentType = (streamResponse.headers.get("content-type") || "").toLowerCase();

  const cleanRealPath = realUrl.toLowerCase().split('?')[0];
  const reqPathLower = req.path.toLowerCase();
  const isSegmentExt = /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(cleanRealPath) || cleanRealPath.endsWith('/mpegts') || cleanRealPath.includes('/stream/channelid/');
  const isBinaryMediaCt = contentType.startsWith("video/") || contentType.startsWith("audio/") || contentType.includes("mp2t") || contentType.includes("octet-stream");
  const isM3u8 = isGetOrHead && !isSegmentExt && !isBinaryMediaCt && (
                  contentType.includes("mpegurl") ||
                  contentType.includes("m3u8") ||
                  cleanRealPath.endsWith(".m3u8") ||
                  cleanRealPath.endsWith(".m3u") ||
                  ext === '.m3u8' ||
                  ext === '.m3u' ||
                  reqPathLower.endsWith('.m3u8') ||
                  reqPathLower.endsWith('.m3u')
                 );

  const isMpd = isGetOrHead && !isSegmentExt && !isBinaryMediaCt && (
                 contentType.includes("dash+xml") || 
                 contentType.includes("dash") || 
                 cleanRealPath.endsWith(".mpd") || 
                 ext === '.mpd' ||
                 reqPathLower.endsWith('.mpd')
                );

  if (isM3u8) {
    try {
      let currentM3u8 = await streamResponse.text();
      let finalUrl = streamResponse.url || realUrl;

      if (!currentM3u8.includes("#EXTM3U") || currentM3u8.trim().startsWith("<!DOCTYPE") || currentM3u8.trim().startsWith("<html")) {
        // Auto find real link: Check if body is a direct redirect URL or JSON containing stream link
        let resolvedRealUrl = "";
        const trimmed = currentM3u8.trim();
        if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
          resolvedRealUrl = trimmed;
        } else if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
          try {
            const parsed = JSON.parse(trimmed);
            resolvedRealUrl = parsed.url || parsed.stream || parsed.link || parsed.stream_url || "";
          } catch(e) {}
        }

        if (resolvedRealUrl && resolvedRealUrl !== realUrl) {
          try {
            const nextRes = await fetch(resolvedRealUrl, { headers: normalizedUpstreamHeaders, redirect: "follow" });
            if (nextRes.ok) {
              const nextText = await nextRes.text();
              if (nextText.includes("#EXTM3U")) {
                currentM3u8 = nextText;
                finalUrl = nextRes.url || resolvedRealUrl;
              }
            }
          } catch(e) {}
        }
      }

      if (!currentM3u8.includes("#EXTM3U") || currentM3u8.trim().startsWith("<!DOCTYPE") || currentM3u8.trim().startsWith("<html")) {
        res.header("Access-Control-Allow-Origin", "*");
        res.header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS, POST, PUT, DELETE");
        res.header("Access-Control-Allow-Headers", "*");
        res.header("Cache-Control", "no-store");
        return res.status(502).type("text/plain").send("Error: Upstream returned non-M3U8 content.");
      }
      const m3u8Content = currentM3u8;
      const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf('/') + 1);
      const finalOrigin = new URL(finalUrl).origin;

      const abs = (p) => {
        p = p.trim();
        if (p.startsWith("http://") || p.startsWith("https://")) return p;
        if (p.startsWith("//")) return new URL(finalUrl).protocol + p;
        if (p.startsWith("/")) return finalOrigin + p;
        return baseUrl + p;
      };

      const selfBase = proxySelfBase;

      let fixedM3u8 = m3u8Content.split('\n').map(line => {
        let trimmed = line.trim();
        if (!trimmed) return line;

        if (trimmed.startsWith('#')) {
          return trimmed.replace(/URI=["']([^"']+)["']/g, (_match, p1) => {
            const absoluteUri = abs(p1);
            const originalExt = absoluteUri.toLowerCase().includes(".m3u8") ? ".m3u8" : (absoluteUri.toLowerCase().includes(".key") ? ".key" : (absoluteUri.toLowerCase().includes(".mp4") ? ".mp4" : ".ts"));
            const payload = absoluteUri + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
            
            let filename = "key" + originalExt;
            try {
              const pathname = new URL(absoluteUri.split('?')[0]).pathname;
              filename = pathname.substring(pathname.lastIndexOf('/') + 1) || filename;
            } catch (e) {}

            return `URI="${selfBase}/${encodeURIComponent(encryptUrl(payload))}/${filename}"`;
          });
        } else {
          const absoluteUri = abs(trimmed);
          const originalExt = absoluteUri.toLowerCase().includes(".m3u8") ? ".m3u8" : ".ts";
          const payload = absoluteUri + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
          
          let filename = "segment" + originalExt;
          try {
            const pathname = new URL(absoluteUri.split('?')[0]).pathname;
            filename = pathname.substring(pathname.lastIndexOf('/') + 1) || filename;
          } catch (e) {}

          return `${selfBase}/${encodeURIComponent(encryptUrl(payload))}/${filename}`;
        }
      }).join('\n');

      res.header("Content-Type", "application/vnd.apple.mpegurl");
      res.header("Cache-Control", "no-store");
      return res.send(fixedM3u8);
    } catch (err) {
      return res.status(500).send(`Failed to process M3U8 list: ${err.message}`);
    }
  } else if (isMpd) {
    try {
      const mpdContent = await streamResponse.text();
      const finalUrl = streamResponse.url || realUrl;
      const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf('/') + 1);
      const selfBase = proxySelfBase;
      
      let fixedMpd = mpdContent;
      const basePayload = baseUrl + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
      const proxyBaseUrl = `${selfBase}/${encodeURIComponent(encryptUrl(basePayload))}/`;
      
      if (/<BaseURL/i.test(fixedMpd)) {
          fixedMpd = fixedMpd.replace(/<BaseURL([^>]*)>(.*?)<\/BaseURL>/gi, (m, attrs, p1) => {
              const trimmedBase = p1.trim();
              if (trimmedBase.startsWith('/api/key/') || (reqHost && trimmedBase.includes(reqHost))) {
                  return m;
              }
              if (trimmedBase.startsWith('http')) {
                  const p = trimmedBase + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
                  return `<BaseURL${attrs}>${selfBase}/${encodeURIComponent(encryptUrl(p))}/</BaseURL>`;
              }
              return `<BaseURL${attrs}>${proxyBaseUrl}${trimmedBase}</BaseURL>`;
          });
      } else {
          fixedMpd = fixedMpd.replace(/(<MPD[^>]*>)/i, `$1\n  <BaseURL>${proxyBaseUrl}</BaseURL>`);
      }

      const urlRegex = /https?:\/\/[^\s"'><]+/g;
      fixedMpd = fixedMpd.replace(urlRegex, (match, offset, str) => {
          if (match.includes('/api/key/') || (reqHost && match.includes(reqHost))) return match;
          // Do not corrupt XML namespaces, schema locations, or DASH schemeIdUri attributes
          const prefix = str.slice(Math.max(0, offset - 32), offset).toLowerCase();
          if (/(?:xmlns(?::[a-z0-9_-]+)?|schemalocation|schemeiduri)\s*=\s*["']?[^"']*$/i.test(prefix)) {
              return match;
          }
          const payload = match + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
          
          let filename = "segment.m4s";
          try {
              const pathname = new URL(match.split('?')[0]).pathname;
              filename = pathname.substring(pathname.lastIndexOf('/') + 1) || filename;
          } catch (e) {}
          
          return `${selfBase}/${encodeURIComponent(encryptUrl(payload))}/${filename}`;
      });

      res.header("Content-Type", "application/dash+xml");
      res.header("Cache-Control", "no-store");
      return res.send(fixedMpd);
    } catch (err) {
      return res.status(500).send(`Failed to process MPD manifest: ${err.message}`);
    }
  } else {
    if (contentType.includes("text/html") || contentType.includes("application/json")) {
      return res.status(502).type("text/plain").send("Error: Upstream returned non-media content.");
    }
    const headersToForward = [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
      "cache-control",
      "expires",
      "last-modified",
      "etag"
    ];
    headersToForward.forEach(h => {
      const val = streamResponse.headers.get(h);
      if (val) {
        res.header(h, val);
      }
    });

    res.status(streamResponse.status);

    if (streamResponse.body) {
      const nodeStream = Readable.fromWeb(streamResponse.body);
      nodeStream.on('error', (err) => {
        console.error('Stream segment streaming error:', err);
        if (!res.headersSent) {
          res.status(500).send('Streaming failed');
        }
      });
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  }
});

const cache = {};
for (const key of VALID_PLAYLIST_TYPES) {
  cache[key] = {
    channels: [],
    lastGenTime: null,
    m3u: "",
    json: []
  };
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
  res = res.replace(/\n\s*\n/g, "\n");
  return res;
}

function cleanStreamUrl(url) {
  if (!url) return "";
  let clean = url.trim();
  clean = clean.replace(/\[\s*\|Referer=.*?\]/gi, "");
  clean = clean.replace(/\[\s*\|.*?\]/gi, "");
  if (clean.includes("|")) {
    clean = clean.split("|")[0].trim();
  }
  return clean;
}

function cleanM3uContent(m3uText) {
  if (!m3uText) return "";
  let preprocessed = preprocessM3u(m3uText);
  preprocessed = preprocessed
    .replace(/(#EXTINF)/gi, "\n$1")
    .replace(/(#KODIPROP)/gi, "\n$1")
    .replace(/(#EXTVLCOPT)/gi, "\n$1")
    .replace(/(#EXTHTTP)/gi, "\n$1")
    .replace(/(#EXTHTTP:\{.*?\})(https?:\/\/)/gi, "$1\n$2")
    .replace(/(#EXTVLCOPT:[^\n]+?)(https?:\/\/)/gi, "$1\n$2");

  const lines = preprocessed.split(/\r?\n/);
  const cleanedLines = lines.map(line => {
    let trimmed = line.trim();
    if (!trimmed) return "";

    if (trimmed.startsWith("#KODIPROP:inputstream.adaptive.license_key=")) {
      const eqIdx = trimmed.indexOf("=");
      const keyVal = trimmed.substring(eqIdx + 1).trim();
      let cleanKeyVal = keyVal.replace(/\[\s*\|.*?\]/gi, "");
      if (cleanKeyVal.includes("|")) {
        cleanKeyVal = cleanKeyVal.split("|")[0].trim();
      }
      return `#KODIPROP:inputstream.adaptive.license_key=${cleanKeyVal}`;
    }

    if (trimmed.startsWith("#")) return trimmed;

    // Clean MPD / M3U8 stream URL
    trimmed = extractOriginalUrl(trimmed);
    trimmed = trimmed.replace(/\[\s*\|Referer=.*?\]/gi, "");
    trimmed = trimmed.replace(/\[\s*\|.*?\]/gi, "");
    if (trimmed.includes("|")) {
      trimmed = trimmed.split("|")[0].trim();
    }
    return trimmed;
  }).filter(Boolean);

  return cleanedLines.join("\n") + "\n";
}

function parseM3uToJSON(m3uContent, origin) {
  const list = [];
  const lines = preprocessM3u(m3uContent).split(/\r?\n/);
  const usedIds = new Set();
  let currentChannel = null;

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF")) {
      if (currentChannel) {
        list.push(currentChannel);
      }
      const commaIdx = line.lastIndexOf(",");
      const name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "channel";
      if (name.toLowerCase().includes("welcome to playz tv")) {
        currentChannel = null;
        continue;
      }
      const tvgLogoMatch = line.match(/tvg-logo=["']([^"']+)["']/i);
      const logoMatch = line.match(/\blogo=["']([^"']+)["']/i);
      const logo = tvgLogoMatch ? tvgLogoMatch[1] : (logoMatch ? logoMatch[1] : `${origin}/public/images/logo.png`);
      const groupMatch = line.match(/group-title=["']([^"']+)["']/i);
      const category = groupMatch ? groupMatch[1] : "Others";

      currentChannel = {
        name: name,
        logo: logo,
        category: category,
        cat: category,
        streams: [],
        annotations: [],
        license_key: "",
        license_type: "",
        user_agent: "",
        headers: {}
      };
    } else if (line.startsWith("#")) {
      if (currentChannel) {
        currentChannel.annotations.push(line);
        const lowerLine = line.toLowerCase();
        if (lowerLine.startsWith("#kodiprop:inputstream.adaptive.license_key=")) {
          const eqIdx = line.indexOf('=');
          const fullKey = line.substring(eqIdx + 1).trim();
          let cleanKey = fullKey;
          if (fullKey.includes('|')) {
            const parts = fullKey.split('|');
            cleanKey = parts[0];
            if (parts[1]) {
              const hp = parts[1].split('&');
              for (const pair of hp) {
                const eqIdx2 = pair.indexOf('=');
                if (eqIdx2 !== -1) {
                  const k = pair.substring(0, eqIdx2).trim();
                  const v = pair.substring(eqIdx2 + 1).trim();
                  try {
                    currentChannel.headers[formatHeaderKey(decodeURIComponent(k))] = decodeURIComponent(v);
                  } catch (e) {
                    currentChannel.headers[formatHeaderKey(k)] = v;
                  }
                }
              }
            }
          }
          currentChannel.license_key = cleanKey;
        } else if (lowerLine.startsWith("#kodiprop:inputstream.adaptive.license_type=")) {
          currentChannel.license_type = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-user-agent=")) {
          currentChannel.user_agent = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-referrer=")) {
          currentChannel.headers["Referer"] = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith("#extvlcopt:http-origin=")) {
          currentChannel.headers["Origin"] = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith("#exthttp:")) {
          try {
            const parsedHeaders = JSON.parse(line.substring(line.indexOf(':') + 1).trim());
            for (const [k, v] of Object.entries(parsedHeaders)) {
              currentChannel.headers[formatHeaderKey(k)] = v;
            }
          } catch(e) {}
        }
      }
    } else {
      if (currentChannel) {
        const { cleanUrl, extraHeaders, userAgent } = parseStreamUrlAndHeaders(line);
        currentChannel.streams.push(cleanUrl);
        if (Object.keys(extraHeaders).length > 0) {
          Object.assign(currentChannel.headers, extraHeaders);
        }
        if (userAgent) {
          currentChannel.user_agent = userAgent;
        }
      }
    }
  }

  if (currentChannel) {
    list.push(currentChannel);
  }

  const result = [];
  for (const ch of list) {
    if (ch.streams.length === 0) continue;

    let cleanLicenseKey = ch.license_key;
    let licenseHeaders = {};
    if (ch.license_key && ch.license_key.includes('|')) {
      const parts = ch.license_key.split('|');
      cleanLicenseKey = parts[0];
      if (parts[1]) {
        const hp = parts[1].split('&');
        for (const pair of hp) {
          const eqIdx = pair.indexOf('=');
          if (eqIdx !== -1) {
            const k = pair.substring(0, eqIdx).trim();
            const v = pair.substring(eqIdx + 1).trim();
            try {
              licenseHeaders[decodeURIComponent(k)] = decodeURIComponent(v);
            } catch (e) {
              licenseHeaders[k] = v;
            }
          }
        }
      }
    }

    const baseSlug = ch.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "channel";
    let channelId = baseSlug;
    let counter = 1;
    while (usedIds.has(channelId)) {
      channelId = `${baseSlug}-${counter++}`;
    }
    usedIds.add(channelId);

    const mergedHeaders = { ...ch.headers, ...licenseHeaders };
    const finalHeaders = (Object.keys(mergedHeaders).length > 0) ? mergedHeaders : undefined;

    result.push({
      id: channelId,
      name: ch.name,
      logo: ch.logo,
      cat: ch.category,
      category: ch.category,
      stream: ch.streams[0],
      stream_url: ch.streams[0],
      tracks: ch.streams,
      license_key: cleanLicenseKey || undefined,
      license_type: ch.license_type || undefined,
      user_agent: ch.user_agent || undefined,
      headers: finalHeaders,
      annotations: ch.annotations
    });
  }

  return result;
}

const CACHE_TTL = 5 * 60 * 1000;

function formatTimeDhaka() {
  const d = new Date();
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  const parts = formatter.formatToParts(d);
  const getVal = type => parts.find(p => p.type === type)?.value || "";
  const weekday = getVal("weekday");
  const month = getVal("month");
  const day = getVal("day");
  const year = getVal("year");
  let hour = getVal("hour");
  const minute = getVal("minute");
  const second = getVal("second");
  const dayPeriod = getVal("dayPeriod").toUpperCase();
  if (hour.length === 1) hour = "0" + hour;
  return `${weekday} ;${month} ${day} ;${year} ;${hour}:${minute}:${second} ${dayPeriod} BST`;
}

function normalizeChannelName(name) {
  if (!name) return "";
  let norm = name.toLowerCase().trim();
  
  // Normalize specific common Bengali/International channels to merge them
  norm = norm.replace(/\bgazi\s*tv\b/gi, "gtv");
  norm = norm.replace(/\bt\s*sports\b/gi, "tsports");
  norm = norm.replace(/\bsony\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
  norm = norm.replace(/\bsony\s*sports\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
  norm = norm.replace(/\bstar\s*sports\s*(\d+)\b/gi, "star sports $1");
  norm = norm.replace(/\bbein\s*sports\s*(\d+)\b/gi, "bein sports $1");
  norm = norm.replace(/\bwillow\s*cricket\b/gi, "willow");
  
  // General noise words removal to merge streams of same channel
  norm = norm.replace(/\b(hd|sd|fhd|uhd|4k|stream|live|back|alt|backup|vip|premium|tv|im|telecom|bd|exclusive)\b/gi, "");
  
  // Clean punctuation and whitespace while preserving all Unicode language characters (Bengali, Hindi, etc.)
  const cleaned = norm.replace(/[^\p{L}\p{N}]/gu, "");
  return cleaned || norm.replace(/\s+/g, "");
}

async function fetchAndGenerate(type, urls, origin) {
  const targetType = VALID_PLAYLIST_TYPES.has(type) ? type : 'biostartvworld';
  let m3uContent = '';
  let jsonContent = [];

  try {
    const pyResult = await refreshPythonPlaylist(targetType);
    if (pyResult && pyResult.m3u && Array.isArray(pyResult.json) && pyResult.json.length > 0) {
      m3uContent = pyResult.m3u;
      jsonContent = pyResult.json;
    }
  } catch (err) {
    console.error(`[Python Generator Error] (${targetType}):`, err?.message || err);
  }

  if ((!m3uContent || !jsonContent.length) && typeof generateVerifiedPlaylist === 'function') {
    try {
      const configuredUrls = Array.isArray(urls) && urls.length > 0
        ? urls
        : loadPlaylistUrlsFromSettings(__dirname, targetType);
      const resolvedUrls = configuredUrls.map((u) =>
        typeof u === 'string' && u.startsWith('local:///')
          ? `${origin}/${u.slice('local:///'.length).replace(/^\/+/, '')}`
          : u
      );
      const fallbackResult = await generateVerifiedPlaylist(targetType, resolvedUrls, origin);
      if (fallbackResult && Array.isArray(fallbackResult.json) && fallbackResult.json.length > 0) {
        m3uContent = fallbackResult.m3u || m3uContent;
        jsonContent = fallbackResult.json;
      }
    } catch (err) {
      console.error(`[Fallback Generator Error] (${targetType}):`, err);
    }
  }

  if (!Array.isArray(jsonContent) || jsonContent.length === 0) {
    console.warn(`[Generator Warning] Generation for type ${targetType} returned 0 channels. Keeping existing cache.`);
    return;
  }

  cache[targetType] = {
    channels: [],
    lastGenTime: new Date(),
    m3u: m3uContent,
    json: jsonContent
  };
}

async function getPlaylist(type, urls, origin) {
  if (!cache[type]) {
    cache[type] = { channels: [], lastGenTime: null, m3u: "", json: [], fetchPromise: null };
  }
  const item = cache[type];
  const now = Date.now();

  if (!item.lastGenTime || (now - item.lastGenTime.getTime() > CACHE_TTL)) {
    if (!item.fetchPromise) {
      item.fetchPromise = fetchAndGenerate(type, urls, origin)
        .catch(e => {
          console.error(`[Fetch Playlist Error]`, e);
        })
        .finally(() => {
          if (cache[type]) cache[type].fetchPromise = null;
        });
    }
    if (!item.m3u || !item.json || item.json.length === 0) {
      await item.fetchPromise;
    }
  }
  return cache[type];
}

function getConfiguredUrls(type, fallbackUrls = []) {
  try {
    const localSettingsPath = path.join(__dirname, 'public', 'data', 'settings.json');
    if (fs.existsSync(localSettingsPath)) {
      const s = JSON.parse(fs.readFileSync(localSettingsPath, 'utf8'));
      const list = s.playlists?.[type];
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
    }
  } catch (e) {}
  return fallbackUrls;
}

const PY_PLAYLIST_TTL = 5 * 60 * 1000;
const pyRefreshPromises = new Map();

function refreshPythonPlaylist(targetType) {
  const key = targetType || 'biostartvworld';
  if (pyRefreshPromises.has(key)) {
    return pyRefreshPromises.get(key);
  }
  const scriptPath = path.join(__dirname, 'scripts', 'generate_playlists.py');
  const p = execFileAsync('python3', [scriptPath, '--group', key, '--format', 'bundle', '--stdout'], {
    cwd: __dirname,
    timeout: 25000,
    maxBuffer: 25 * 1024 * 1024,
  })
    .then(({ stdout }) => {
      const parsed = JSON.parse(stdout);
      if (parsed && parsed.m3u && Array.isArray(parsed.json)) {
        cache[key] = {
          channels: [],
          lastGenTime: new Date(),
          m3u: parsed.m3u,
          json: parsed.json,
        };
        return parsed;
      }
      return null;
    })
    .catch((err) => {
      console.error(`[Python Playlist Refresh Error] (${key}):`, err?.message || err);
      return null;
    })
    .finally(() => {
      pyRefreshPromises.delete(key);
    });
  pyRefreshPromises.set(key, p);
  return p;
}

const serveInlineCProxy = async (req, res) => {
  const playTarget = String(req.query.c || '');
  const extension = String(req.query.ext || '').toLowerCase();
  const realUrl = decodeB64(playTarget);
  if (!realUrl || !/^https?:\/\//i.test(realUrl)) {
    return res.status(400).send("Invalid link format");
  }
  try {
    const targetOrigin = new URL(realUrl).origin;
    const streamResponse = await fetch(realUrl, {
      headers: {
        "User-Agent": "VLC/3.0.16 LibVLC/3.0.16",
        "Accept": "*/*",
        "Referer": targetOrigin
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!streamResponse.ok) {
      return res.redirect(302, realUrl);
    }
    const contentType = streamResponse.headers.get("content-type") || "";
    const isM3u8 = contentType.toLowerCase().includes("mpegurl") || realUrl.includes(".m3u8") || extension === '.m3u8';
    if (isM3u8) {
      const m3u8Content = await streamResponse.text();
      const finalUrl = streamResponse.url || realUrl;
      const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf('/') + 1);
      const finalOrigin = new URL(finalUrl).origin;
      const origin = getRequestOrigin(req);
      const selfPath = `${origin}${req.path}`;
      const fixedM3u8 = m3u8Content.split('\n').map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith('#')) {
          return trimmed.replace(/URI="([^"]+)"/g, (_m, p1) => {
            const absUrl = p1.startsWith('http') ? p1 : (p1.startsWith('/') ? finalOrigin + p1 : baseUrl + p1);
            return `URI="${selfPath}?c=${encodeB64(absUrl)}&ext=.key"`;
          });
        }
        const absUrl = trimmed.startsWith('http') ? trimmed : (trimmed.startsWith('/') ? finalOrigin + trimmed : baseUrl + trimmed);
        const ext = absUrl.includes('.m3u8') ? '.m3u8' : '.ts';
        return `${selfPath}?c=${encodeB64(absUrl)}&ext=${ext}`;
      }).join('\n');
      res.header("Content-Type", "application/vnd.apple.mpegurl");
      res.header("Access-Control-Allow-Origin", "*");
      res.header("Cache-Control", "no-store");
      return res.send(fixedM3u8);
    }
    res.header("Content-Type", contentType || "video/MP2T");
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Cache-Control", "public, max-age=3600");
    if (streamResponse.body) {
      const nodeStream = Readable.fromWeb(streamResponse.body);
      return nodeStream.pipe(res);
    }
    return res.end();
  } catch (e) {
    return res.redirect(302, realUrl);
  }
};

const servePythonOrFallbackM3u = async (req, res, targetType) => {
  if (req.query.c) {
    return serveInlineCProxy(req, res);
  }
  const bypassCache = req.query.refresh === '1' || req.query.nocache === '1';
  if (bypassCache && cache[targetType]) {
    cache[targetType].lastGenTime = null;
  }

  const origin = getRequestOrigin(req);
  const data = await getPlaylist(targetType, getConfiguredUrls(targetType, []), origin);
  res.header("Content-Type", "text/plain; charset=utf-8");
  res.header("Cache-Control", bypassCache ? "no-store" : "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
  res.header("Access-Control-Allow-Origin", "*");
  return res.send(data.m3u || "#EXTM3U\n");
};

app.get(["/akash_live_clean.m3u", "/akash_live.m3u", "/akashgolive.m3u"], async (req, res) => servePythonOrFallbackM3u(req, res, "akashgolive"));

app.get(["/akashgo.m3u", "/akashgo/akashgo.m3u", "/akash_clean.m3u"], async (req, res) => servePythonOrFallbackM3u(req, res, "akashgo"));

app.get(["/aynaott.m3u", "/ayna/aynaott.m3u"], async (req, res) => servePythonOrFallbackM3u(req, res, "aynaott"));

app.get("/biostartvworld.m3u", async (req, res) => servePythonOrFallbackM3u(req, res, "biostartvworld"));

app.get("/iptv.m3u", async (req, res) => servePythonOrFallbackM3u(req, res, "iptv"));

app.get("/*.m3u", async (req, res) => {
  const requestedName = req.path.replace(/^\//, '').replace(/\.m3u$/i, '').toLowerCase();
  const targetType = VALID_PLAYLIST_TYPES.has(requestedName) ? requestedName : "biostartvworld";
  return servePythonOrFallbackM3u(req, res, targetType);
});

app.get("/api/py_playlist", async (req, res) => {
  if (req.query.action === "site-settings") {
    const reqType = String(req.query.type || (req.get('referer')?.includes('/akashgo') ? 'akashgo' : (req.get('referer')?.includes('/ayna') ? 'ayna' : 'default')));
    if (reqType === 'akashgo') {
      return res.json({ site_name: "AKASH GO", logo_url: "/akashgo/icon.png", watermark_url: "", telegram_url: "https://t.me/biostartvworld24" });
    }
    if (reqType === 'ayna') {
      return res.json({ site_name: "Ayna", logo_url: "/public/images/ayna_logo.svg", watermark_url: "/public/images/ayna_logo.svg", telegram_url: "https://t.me/biostartvworld24" });
    }
    const localSettingsPath = path.join(__dirname, 'public', 'data', 'settings.json');
    if (fs.existsSync(localSettingsPath)) {
      try {
        return res.json(JSON.parse(fs.readFileSync(localSettingsPath, 'utf8')));
      } catch (e) {}
    }
  }
  if (req.query.c) {
    return serveInlineCProxy(req, res);
  }
  const rawType = String(req.query.type || "biostartvworld").toLowerCase().trim();
  const targetType = (rawType === "akash" || rawType === "akashgo")
    ? "akashgo"
    : ((rawType === "ayna" || rawType === "aynaott")
      ? "aynaott"
      : (VALID_PLAYLIST_TYPES.has(rawType) ? rawType : "biostartvworld"));
  const fmt = String(req.query.format || "m3u").toLowerCase().trim();
  const bypassCache = req.query.refresh === '1' || req.query.nocache === '1';

  if (fmt === "json") {
    if (bypassCache && cache[targetType]) {
      cache[targetType].lastGenTime = null;
    }
    const data = await getPlaylist(targetType, getConfiguredUrls(targetType, []), getRequestOrigin(req));
    res.header("Cache-Control", bypassCache ? "no-store" : "public, max-age=0, s-maxage=300, stale-while-revalidate=600");
    res.header("Access-Control-Allow-Origin", "*");
    return res.json(data.json || []);
  }
  return servePythonOrFallbackM3u(req, res, targetType);
});

app.get("/script.js", (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.sendFile(path.join(__dirname, "script.js"));
});

app.get("/style.css", (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.sendFile(path.join(__dirname, "style.css"));
});

app.get(["/akashgo", "/akashgo/", "/akashgo/index.html"], (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(__dirname, "akashgo", "index.html"));
});

app.get(["/ayna", "/ayna/", "/ayna/index.html"], (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(__dirname, "ayna", "index.html"));
});

app.get(["/admin", "/admin/*"], (req, res) => {
  return handleNext(req, res);
});

app.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use("/public", express.static(path.join(__dirname, "public")));
app.use(express.static(path.join(__dirname, "public")));
app.use("/ayna", express.static(path.join(__dirname, "ayna")));
app.use("/akashgo", express.static(path.join(__dirname, "akashgo")));

app.get("/sitemap.xml", (req, res) => {
  res.header("Content-Type", "application/xml; charset=utf-8");
  res.sendFile(path.join(__dirname, "public", "sitemap.xml"));
});

app.get("/robots.txt", (req, res) => {
  res.header("Content-Type", "text/plain; charset=utf-8");
  res.sendFile(path.join(__dirname, "public", "robots.txt"));
});

app.get("/favicon.ico", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "images", "favicon.png"));
});

app.get("/logo.jpg", (req, res) => {
  res.sendFile(path.join(__dirname, "logo.jpg"));
});

app.all("*", (req, res) => {
  if (req.path.startsWith("/_next")) {
    return handleNext(req, res);
  }
  if (req.path === "/akashgo" || req.path.startsWith("/akashgo/")) {
    return res.sendFile(path.join(__dirname, "akashgo", "index.html"));
  }
  if (req.path === "/ayna" || req.path.startsWith("/ayna/")) {
    return res.sendFile(path.join(__dirname, "ayna", "index.html"));
  }
  if (req.path.endsWith(".m3u") || req.path.endsWith(".m3u8") || req.path.endsWith(".ts")) {
    return res.status(404).send("File not found.");
  }
  return handleNext(req, res);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Biostar TV World server running on http://0.0.0.0:${PORT}`);
});