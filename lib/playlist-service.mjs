import fs from 'fs';
import path from 'path';

export const DEFAULT_PLAYLISTS = {
  biostartvworld: [
    "https://biostartvworld.pages.dev/sports-live.m3u",
    "https://biostartvworld.pages.dev/akashgo.m3u",
    "https://biostartvworld.pages.dev/aynaott.m3u",
    "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/refs/heads/main/IPTV-Playlist.m3u",
    "https://raw.githubusercontent.com/iptvorg-bd/Akash-Go/refs/heads/main/akash_go.m3u",
    "https://raw.githubusercontent.com/MohammadKobirShah/AynaOTT-M3U/refs/heads/main/output/aynaott_live.m3u",
    "https://raw.githubusercontent.com/srhady/willow-event/refs/heads/main/live_sports.m3u"
  ],
  toffee: [
    "https://biostartvworld.pages.dev/toffee.m3u",
    "https://raw.githubusercontent.com/srhady/toffee-bd/refs/heads/main/toffee_playlist.m3u"
  ],
  akashgo: [
    "https://biostartvworld.pages.dev/akashgo.m3u",
    "https://raw.githubusercontent.com/iptvorg-bd/Akash-Go/refs/heads/main/akash_go.m3u"
  ],
  aynaott: [
    "https://biostartvworld.pages.dev/aynaott.m3u",
    "https://raw.githubusercontent.com/MohammadKobirShah/AynaOTT-M3U/refs/heads/main/output/aynaott_live.m3u"
  ],
  iptv: [
    "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/refs/heads/main/IPTV-Playlist.m3u"
  ]
};

export function formatHeaderKey(k) {
  const lower = String(k || '').toLowerCase().trim();
  if (lower === 'user-agent') return 'User-Agent';
  if (lower === 'referer' || lower === 'referrer') return 'Referer';
  if (lower === 'origin') return 'Origin';
  if (lower === 'cookie') return 'Cookie';
  if (lower === 'authorization') return 'Authorization';
  if (lower === 'content-type') return 'Content-Type';
  if (lower === 'accept') return 'Accept';
  return String(k || '').trim();
}

export const encodeB64 = (str) =>
  Buffer.from(String(str || ''), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const decodeB64 = (str) => {
  if (!str) return null;
  let t = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = t.length % 4;
  if (pad) t += '='.repeat(4 - pad);
  try {
    return Buffer.from(t, 'base64').toString('utf8');
  } catch {
    return null;
  }
};

export function makeSlug(t) {
  return (String(t || 'channel')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'channel';
}

export function formatTitleCase(text) {
  if (!text) return '';
  return String(text).split(/\s+/).map((word) => {
    if (!word) return '';
    const cleanWord = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (['tv', 'hd', 'sd', 'fhd', 'uhd', 'ipl', 'live', 'fm', 't20', 'odi', 'bpl', 'btv', 'cnn', 'bbc', 'espn'].includes(cleanWord)) {
      return word.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join(' ');
}

export function preprocessM3u(m3u) {
  if (!m3u) return '';
  let res = String(m3u).replace(/\r/g, '');
  res = res
    .replace(/(#EXTINF)/gi, '\n$1')
    .replace(/(#KODIPROP)/gi, '\n$1')
    .replace(/(#EXTVLCOPT)/gi, '\n$1')
    .replace(/(#EXTHTTP)/gi, '\n$1');
  res = res.replace(/(#EXTHTTP:\{.*?\}\s*)(https?:\/\/)/gi, '$1\n$2');
  res = res.replace(/(#EXTVLCOPT:[^\n]+?)(https?:\/\/)/gi, '$1\n$2');
  res = res.replace(/(,[^\r\n]+?)(https?:\/\/)/gi, '$1\n$2');
  res = res.replace(/\n\s*\n/g, '\n');
  return res;
}

export function parseStreamUrlAndHeaders(streamUrl) {
  let cleanUrl = String(streamUrl || '').trim();
  cleanUrl = cleanUrl.replace(/\[\s*\|Referer=.*?\]/gi, '');
  cleanUrl = cleanUrl.replace(/\[\s*\|.*?\]/gi, '');
  const extraHeaders = {};
  let userAgent = '';

  if (cleanUrl.includes('|')) {
    const parts = cleanUrl.split('|');
    cleanUrl = parts[0].trim();
    const queryParams = [];

    for (let i = 1; i < parts.length; i++) {
      const chunk = parts[i].trim();
      if (!chunk || chunk.startsWith('R{') || chunk === 'R') continue;
      const hp = chunk.split('&');
      for (const pair of hp) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx !== -1) {
          const k = pair.substring(0, eqIdx).trim();
          const v = pair.substring(eqIdx + 1).trim();
          const kLower = k.toLowerCase();
          if (kLower === 'user-agent') {
            try { userAgent = decodeURIComponent(v); } catch { userAgent = v; }
          } else if (['referer', 'referrer', 'origin', 'cookie', 'authorization', 'content-type', 'accept'].includes(kLower)) {
            try { extraHeaders[formatHeaderKey(k)] = decodeURIComponent(v); } catch { extraHeaders[formatHeaderKey(k)] = v; }
          } else {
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

export function normalizeChannelName(name) {
  if (!name) return '';
  let norm = String(name).toLowerCase().trim();
  norm = norm.replace(/\s*\[paid\]\s*/gi, '');
  norm = norm.replace(/\s*-\s*server\s*\d+\s*/gi, '');
  norm = norm.replace(/\bgazi\s*tv\b/gi, 'gtv');
  norm = norm.replace(/\bt\s*sports\b/gi, 'tsports');
  norm = norm.replace(/\bsony\s*ten\s*(\d+)\b/gi, 'sony sports ten $1');
  norm = norm.replace(/\bsony\s*sports\s*ten\s*(\d+)\b/gi, 'sony sports ten $1');
  norm = norm.replace(/\bstar\s*sports\s*(\d+)\b/gi, 'star sports $1');
  norm = norm.replace(/\bbein\s*sports\s*(\d+)\b/gi, 'bein sports $1');
  norm = norm.replace(/\bwillow\s*cricket\b/gi, 'willow');
  norm = norm.replace(/\b(hd|sd|fhd|uhd|4k|stream|live|back|alt|backup|vip|premium|tv|im|telecom|bd|exclusive)\b/gi, '');
  const cleaned = norm.replace(/[^\p{L}\p{N}]/gu, '');
  return cleaned || norm.replace(/\s+/g, '');
}

export function getHeadersForUrl(url, customHeaders = {}, userAgent = '') {
  const headers = {};
  const lowercaseUrl = String(url || '').toLowerCase();

  if (lowercaseUrl.includes('tapmad')) {
    headers['Referer'] = 'https://www.tapmad.com/';
    headers['Origin'] = 'https://www.tapmad.com';
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  } else if (lowercaseUrl.includes('fancode')) {
    headers['Referer'] = 'https://fancode.com/';
    headers['Origin'] = 'https://fancode.com';
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  } else if (lowercaseUrl.includes('roar') || lowercaseUrl.includes('tsports')) {
    headers['Referer'] = 'https://www.tsports.com/';
    headers['Origin'] = 'https://www.tsports.com';
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  } else if (lowercaseUrl.includes('akashgo') || lowercaseUrl.includes('gpcdn') || lowercaseUrl.includes('bingeakashgo')) {
    headers['Referer'] = 'https://akashgo.com/';
    headers['Origin'] = 'https://akashgo.com';
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  } else if (lowercaseUrl.includes('akashim') || lowercaseUrl.includes('akashdth')) {
    headers['Referer'] = 'https://akashim.akashdth.com/';
    headers['Origin'] = 'https://akashim.akashdth.com';
    headers['User-Agent'] = 'VLC/3.0.16 LibVLC/3.0.16';
  } else if (lowercaseUrl.includes('toffee')) {
    headers['Referer'] = 'https://toffeelive.com/';
    headers['Origin'] = 'https://toffeelive.com';
    headers['User-Agent'] = 'okhttp/4.11.0';
  } else if (lowercaseUrl.includes('bioscope')) {
    headers['Referer'] = 'https://www.bioscopelive.com/';
    headers['Origin'] = 'https://www.bioscopelive.com';
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  } else {
    headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  }

  headers['Accept'] = '*/*';
  try {
    const parsed = new URL(url);
    if (!headers['Referer']) headers['Referer'] = parsed.origin + '/';
    if (!headers['Origin']) headers['Origin'] = parsed.origin;
  } catch {}

  if (customHeaders && typeof customHeaders === 'object') {
    for (const [k, v] of Object.entries(customHeaders)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        headers[formatHeaderKey(k)] = String(v);
      }
    }
  }
  if (userAgent) {
    headers['User-Agent'] = userAgent;
  }
  return headers;
}

async function readHeadSnippet(response, maxBytes = 4096) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(Buffer.from(value));
      total += value.length;
    }
  } catch {
  } finally {
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString('utf8', 0, maxBytes);
}

export async function probeStreamPlayable(url, headers = {}, userAgent = '', deadHosts = new Set()) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  // Raw continuous .ts live pipes don't play in browser MSE/hls.js unless wrapped in an .m3u8 manifest
  const pathLower = parsed.pathname.toLowerCase();
  if (pathLower.endsWith('.ts') && !url.toLowerCase().includes('.m3u8')) {
    return false;
  }

  if (deadHosts.has(parsed.host)) return false;

  const attempt = async (uaOverride) => {
    const reqHeaders = getHeadersForUrl(url, headers, uaOverride || userAgent);
    const res = await fetch(url, {
      method: 'GET',
      headers: reqHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      return { ok: false, status: res.status };
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('image/')) {
      res.body?.cancel().catch(() => {});
      return { ok: false, status: 502 };
    }

    if (ct.includes('video/mp4') || ct.includes('video/webm') || pathLower.endsWith('.mp4') || pathLower.endsWith('.webm')) {
      res.body?.cancel().catch(() => {});
      return { ok: true, kind: 'mp4' };
    }

    if (ct.includes('video/mp2t') && !pathLower.endsWith('.m3u8') && !pathLower.endsWith('.m3u')) {
      res.body?.cancel().catch(() => {});
      return { ok: false, status: 415 };
    }

    const snippet = await readHeadSnippet(res, 4096);
    const trimmed = snippet.trim();

    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.startsWith('<HTML')) {
      return { ok: false, status: 502 };
    }

    if (pathLower.endsWith('.mpd') || pathLower.endsWith('.dash') || ct.includes('dash')) {
      return { ok: trimmed.includes('<MPD'), kind: 'mpd' };
    }

    if (trimmed.includes('#EXTM3U')) {
      return { ok: true, kind: 'hls' };
    }

    // Check JSON redirect wrapper
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        const nextUrl = obj.url || obj.stream || obj.link || obj.stream_url;
        if (nextUrl && /^https?:\/\//i.test(nextUrl) && nextUrl !== url) {
          const nested = await probeStreamPlayable(nextUrl, headers, userAgent, deadHosts);
          return { ok: nested, kind: 'hls' };
        }
      } catch {}
    }

    // Plain URL redirect text
    if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed) && trimmed !== url) {
      const nested = await probeStreamPlayable(trimmed, headers, userAgent, deadHosts);
      return { ok: nested, kind: 'hls' };
    }

    return { ok: false, status: 502 };
  };

  try {
    const first = await attempt(userAgent);
    if (first.ok) return true;
    // Retry once with VLC User-Agent on 403/401/406 if no explicit UA was provided
    if (!userAgent && (first.status === 403 || first.status === 401 || first.status === 406)) {
      const second = await attempt('VLC/3.0.16 LibVLC/3.0.16');
      return !!second.ok;
    }
    return false;
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    const causeCode = String(err?.cause?.code || '');
    if (
      err?.name === 'TimeoutError' ||
      msg.includes('timeout') ||
      msg.includes('aborted') ||
      ['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT'].includes(causeCode)
    ) {
      deadHosts.add(parsed.host);
    }
    return false;
  }
}

export async function parsePlaylistSources(urls) {
  const rawChannels = [];
  const fetchUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  const fetchedTexts = await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': fetchUA },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return { url, content: '' };
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const content = await res.text();
        const t = content.trim();
        if (ct.includes('text/html') || t.startsWith('<!DOCTYPE') || t.startsWith('<html') || t.startsWith('<HTML')) {
          return { url, content: '' };
        }
        return { url, content };
      } catch {
        return { url, content: '' };
      }
    })
  );

  for (const { content } of fetchedTexts) {
    if (!content) continue;
    const trimmedContent = content.trim();

    if (trimmedContent.startsWith('[') && trimmedContent.endsWith(']')) {
      try {
        const jsonArr = JSON.parse(trimmedContent);
        for (const item of jsonArr) {
          const name = item.name || 'Channel';
          if (name.toLowerCase().includes('welcome to playz tv')) continue;
          const link = item.link || item.stream || item.stream_url;
          if (!link) continue;
          const { cleanUrl, extraHeaders, userAgent } = parseStreamUrlAndHeaders(link);
          if (!/^https?:\/\//i.test(cleanUrl)) continue;
          if (cleanUrl.toLowerCase().includes('biostartvworld')) continue;

          const headers = { ...extraHeaders };
          if (item.cookie) headers['Cookie'] = item.cookie;

          rawChannels.push({
            name: formatTitleCase(name),
            logo: item.logo || '/public/images/logo.png',
            category: formatTitleCase(item.category || item.cat || 'LIVE'),
            streams: [cleanUrl],
            user_agent: item.user_agent || userAgent || '',
            headers,
            license_key: item.license_key || '',
            license_type: item.license_type || '',
          });
        }
      } catch {}
      continue;
    }

    const lines = preprocessM3u(content).split(/\r?\n/);
    let currentCh = null;

    for (let line of lines) {
      line = line.trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF')) {
        if (currentCh && currentCh.streams.length > 0) {
          rawChannels.push(currentCh);
        }
        const commaIdx = line.lastIndexOf(',');
        const name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : 'Channel';
        if (name.toLowerCase().includes('welcome to playz tv')) {
          currentCh = null;
          continue;
        }
        const tvgLogoMatch = line.match(/tvg-logo=["']([^"']+)["']/i);
        const logoMatch = line.match(/\blogo=["']([^"']+)["']/i);
        const logo = tvgLogoMatch ? tvgLogoMatch[1] : (logoMatch ? logoMatch[1] : '/public/images/logo.png');
        const groupMatch = line.match(/group-title=["']([^"']+)["']/i);
        const category = groupMatch ? groupMatch[1] : 'Others';
        if (category.toLowerCase().includes('not playing')) {
          currentCh = null;
          continue;
        }

        currentCh = {
          name: formatTitleCase(name),
          logo: logo || '/public/images/logo.png',
          category: formatTitleCase(category),
          streams: [],
          user_agent: '',
          headers: {},
          license_key: '',
          license_type: '',
        };
      } else if (line.startsWith('#')) {
        if (!currentCh) continue;
        const lowerLine = line.toLowerCase();
        if (lowerLine.startsWith('#kodiprop:inputstream.adaptive.license_key=')) {
          const fullKey = line.substring(line.indexOf('=') + 1).trim();
          if (fullKey.includes('|')) {
            const parts = fullKey.split('|');
            currentCh.license_key = parts[0].trim();
            if (parts[1]) {
              for (const pair of parts[1].split('&')) {
                const eqIdx = pair.indexOf('=');
                if (eqIdx !== -1) {
                  const k = pair.substring(0, eqIdx).trim();
                  const v = pair.substring(eqIdx + 1).trim();
                  try {
                    currentCh.headers[formatHeaderKey(decodeURIComponent(k))] = decodeURIComponent(v);
                  } catch {
                    currentCh.headers[formatHeaderKey(k)] = v;
                  }
                }
              }
            }
          } else {
            currentCh.license_key = fullKey;
          }
        } else if (lowerLine.startsWith('#kodiprop:inputstream.adaptive.license_type=')) {
          currentCh.license_type = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith('#extvlcopt:http-user-agent=')) {
          currentCh.user_agent = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith('#extvlcopt:http-referrer=') || lowerLine.startsWith('#extvlcopt:http-referer=')) {
          currentCh.headers['Referer'] = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith('#extvlcopt:http-origin=')) {
          currentCh.headers['Origin'] = line.substring(line.indexOf('=') + 1).trim();
        } else if (lowerLine.startsWith('#exthttp:')) {
          try {
            const parsedHeaders = JSON.parse(line.substring(line.indexOf(':') + 1).trim());
            for (const [k, v] of Object.entries(parsedHeaders)) {
              currentCh.headers[formatHeaderKey(k)] = String(v);
            }
          } catch {}
        }
      } else if (currentCh) {
        const { cleanUrl, extraHeaders, userAgent: urlUA } = parseStreamUrlAndHeaders(line);
        const lowerLink = cleanUrl.toLowerCase();
        if (
          !/^https?:\/\//i.test(cleanUrl) ||
          lowerLink.includes('biostartvworld') ||
          lowerLink.includes('playztv.pages.dev/promo') ||
          (lowerLink.includes('/api/') && (lowerLink.includes('key=') || lowerLink.includes('token=') || lowerLink.includes('c=')))
        ) {
          continue;
        }
        currentCh.streams.push(cleanUrl);
        if (Object.keys(extraHeaders).length > 0) {
          Object.assign(currentCh.headers, extraHeaders);
        }
        if (urlUA) {
          currentCh.user_agent = urlUA;
        }
      }
    }
    if (currentCh && currentCh.streams.length > 0) {
      rawChannels.push(currentCh);
    }
  }

  return rawChannels;
}

function getChannelScore(ch) {
  const name = (ch.name || '').toLowerCase();
  const group = (ch.category || '').toLowerCase();
  if (ch.license_key || group.includes('cricket') || name.includes('cricket') || name.includes('asia cup')) return 0;
  if (name.includes('tapmad') || name.includes('fancode') || group.includes('tapmad') || group.includes('fancode')) return 1;
  if (
    group.includes('sport') || group.includes('ipl') || group.includes('football') ||
    name.includes('sport') || name.includes('t-sports') || name.includes('tsports') ||
    name.includes('ten') || name.includes('willow') || name.includes('star') || name.includes('bein')
  ) {
    return 2;
  }
  return 3;
}

export async function generateVerifiedPlaylist(type, urls, origin = '') {
  const rawChannels = await parsePlaylistSources(urls);

  // Ensure BTV is included in akashgo/biostartvworld/iptv
  if (type !== 'aynaott') {
    rawChannels.unshift({
      name: 'BTV',
      logo: 'https://www.btvlive.gov.bd/_next/image?url=https%3A%2F%2Fd38ll44lbmt52p.cloudfront.net%2Fcms%2Fchannel_poster%2F1677040358634_BTVogo.png&w=1920&q=75',
      category: 'Entertainment',
      streams: ['https://nkafmbewiff.gpcdn.net/tile_2/1080p.m3u8'],
      user_agent: '',
      headers: { Referer: 'https://akashgo.com/', Origin: 'https://akashgo.com' },
      license_key: '',
      license_type: '',
    });
  }

  // Merge channels by normalized name while preserving per-track headers/UA/DRM metadata
  const mergedChannels = [];
  const channelMap = new Map();

  for (const ch of rawChannels) {
    const norm = normalizeChannelName(ch.name);
    if (!norm) continue;

    const cleanName = ch.name.replace(/\s*\[PAID\]\s*/gi, '').replace(/\s*-\s*Server\s*\d+\s*/gi, '').trim() || ch.name;
    let entry = channelMap.get(norm);
    if (!entry) {
      entry = {
        name: cleanName,
        logo: ch.logo || '/public/images/logo.png',
        category: ch.category || 'Others',
        tracks: [],
        trackMeta: {},
        user_agent: ch.user_agent || undefined,
        headers: ch.headers && Object.keys(ch.headers).length ? { ...ch.headers } : undefined,
        license_key: ch.license_key || undefined,
        license_type: ch.license_type || undefined,
      };
      channelMap.set(norm, entry);
      mergedChannels.push(entry);
    } else {
      if (cleanName.length > entry.name.length && !cleanName.toLowerCase().includes('backup') && !cleanName.toLowerCase().includes('alt')) {
        entry.name = cleanName;
      }
      if ((entry.logo.includes('logo.png') || !entry.logo) && ch.logo && !ch.logo.includes('logo.png')) {
        entry.logo = ch.logo;
      }
      if (ch.license_key && !entry.license_key) entry.license_key = ch.license_key;
      if (ch.license_type && !entry.license_type) entry.license_type = ch.license_type;
      if (ch.user_agent && !entry.user_agent) entry.user_agent = ch.user_agent;
      if (ch.headers && Object.keys(ch.headers).length > 0) {
        entry.headers = { ...(entry.headers || {}), ...ch.headers };
      }
    }

    for (const s of ch.streams) {
      if (!s || entry.tracks.includes(s)) continue;
      entry.tracks.push(s);
      const hasTrackMeta =
        (ch.headers && Object.keys(ch.headers).length > 0) ||
        ch.user_agent ||
        ch.license_key ||
        ch.license_type;
      if (hasTrackMeta) {
        entry.trackMeta[s] = {
          ...(ch.headers && Object.keys(ch.headers).length ? { headers: { ...ch.headers } } : {}),
          ...(ch.user_agent ? { user_agent: ch.user_agent } : {}),
          ...(ch.license_key ? { license_key: ch.license_key } : {}),
          ...(ch.license_type ? { license_type: ch.license_type } : {}),
        };
      }
    }
  }

  // Deduplicate unique (url + ua + headers) probes across all channels
  const probeTasks = new Map();
  for (const ch of mergedChannels) {
    for (const trackUrl of ch.tracks) {
      const meta = ch.trackMeta[trackUrl] || {};
      const hdrs = meta.headers || ch.headers || {};
      const ua = meta.user_agent || ch.user_agent || '';
      const probeKey = `${trackUrl}|||${ua}|||${JSON.stringify(hdrs)}`;
      if (!probeTasks.has(probeKey)) {
        probeTasks.set(probeKey, { url: trackUrl, headers: hdrs, userAgent: ua, ok: false });
      }
    }
  }

  const deadHosts = new Set();
  const taskList = Array.from(probeTasks.values());
  const CONCURRENCY = 45;
  let cursor = 0;

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, taskList.length) }, async () => {
      while (cursor < taskList.length) {
        const idx = cursor++;
        const task = taskList[idx];
        task.ok = await probeStreamPlayable(task.url, task.headers, task.userAgent, deadHosts);
      }
    })
  );

  // Filter tracks to only working playable ones, and filter out completely dead channels
  const verifiedChannels = [];
  const usedIds = new Set();

  mergedChannels.sort((a, b) => getChannelScore(a) - getChannelScore(b));

  for (const ch of mergedChannels) {
    const workingTracks = [];
    for (const trackUrl of ch.tracks) {
      const meta = ch.trackMeta[trackUrl] || {};
      const hdrs = meta.headers || ch.headers || {};
      const ua = meta.user_agent || ch.user_agent || '';
      const probeKey = `${trackUrl}|||${ua}|||${JSON.stringify(hdrs)}`;
      if (probeTasks.get(probeKey)?.ok) {
        workingTracks.push(trackUrl);
      }
    }

    if (workingTracks.length === 0) continue;

    const primaryTrack = workingTracks[0];
    const primaryMeta = ch.trackMeta[primaryTrack] || {};
    const baseSlug = makeSlug(ch.name);
    let channelId = baseSlug;
    let counter = 1;
    while (usedIds.has(channelId)) {
      channelId = `${baseSlug}-${counter++}`;
    }
    usedIds.add(channelId);

    const cleanTrackMeta = {};
    for (const t of workingTracks) {
      if (ch.trackMeta[t]) cleanTrackMeta[t] = ch.trackMeta[t];
    }

    verifiedChannels.push({
      id: channelId,
      name: ch.name,
      logo: ch.logo && ch.logo.startsWith('http') ? ch.logo : '/public/images/logo.png',
      cat: ch.category,
      category: ch.category,
      stream: primaryTrack,
      stream_url: primaryTrack,
      tracks: workingTracks,
      ...(Object.keys(cleanTrackMeta).length > 0 ? { trackMeta: cleanTrackMeta } : {}),
      ...(primaryMeta.license_key || ch.license_key ? { license_key: primaryMeta.license_key || ch.license_key } : {}),
      ...(primaryMeta.license_type || ch.license_type ? { license_type: primaryMeta.license_type || ch.license_type } : {}),
      ...(primaryMeta.user_agent || ch.user_agent ? { user_agent: primaryMeta.user_agent || ch.user_agent } : {}),
      ...(primaryMeta.headers || ch.headers ? { headers: primaryMeta.headers || ch.headers } : {}),
    });
  }

  // Generate M3U representation
  const proxyPrefix = origin ? `${origin}/api/key` : '/api/key';
  const m3uBlocks = verifiedChannels.map((ch) => {
    const lines = [`#EXTINF:-1 tvg-logo="${ch.logo}" group-title="${ch.category}",${ch.name}`];
    if (ch.license_key) lines.push(`#KODIPROP:inputstream.adaptive.license_key=${ch.license_key}`);
    if (ch.license_type) lines.push(`#KODIPROP:inputstream.adaptive.license_type=${ch.license_type}`);
    if (ch.user_agent) lines.push(`#EXTVLCOPT:http-user-agent=${ch.user_agent}`);
    if (ch.headers?.Referer) lines.push(`#EXTVLCOPT:http-referrer=${ch.headers.Referer}`);
    if (ch.headers?.Origin) lines.push(`#EXTVLCOPT:http-origin=${ch.headers.Origin}`);
    const payload = `${ch.stream}|||${ch.user_agent || ''}|||${JSON.stringify(ch.headers || {})}`;
    const ext = ch.stream.toLowerCase().includes('.mpd') ? '.mpd' : '.m3u8';
    lines.push(`${proxyPrefix}/${encodeB64(payload)}/${ch.id}${ext}`);
    return lines.join('\n');
  });

  const m3uContent = `#EXTM3U\n# Total Verified Playable Channels: ${verifiedChannels.length}\n\n${m3uBlocks.join('\n')}\n`;

  return {
    json: verifiedChannels,
    m3u: m3uContent,
    stats: {
      rawParsed: rawChannels.length,
      mergedUnique: mergedChannels.length,
      verifiedPlayable: verifiedChannels.length,
      probedUrls: taskList.length,
    },
  };
}

export function loadPlaylistUrlsFromSettings(rootDir, type) {
  const settingsPath = path.join(rootDir, 'public', 'data', 'settings.json');
  if (fs.existsSync(settingsPath)) {
    try {
      const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (s?.playlists?.[type] && Array.isArray(s.playlists[type]) && s.playlists[type].length > 0) {
        return s.playlists[type];
      }
    } catch {}
  }
  return DEFAULT_PLAYLISTS[type] || DEFAULT_PLAYLISTS.biostartvworld;
}
