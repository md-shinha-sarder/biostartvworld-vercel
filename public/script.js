document.addEventListener('contextmenu', e => {
    if (e.target && e.target.closest && e.target.closest('.jwplayer, #video')) return;
    e.preventDefault();
});
document.addEventListener('selectstart', e => e.preventDefault());
document.addEventListener('dragstart', e => e.preventDefault());

document.addEventListener('keydown', e => {
    if (e.keyCode === 123) {
        e.preventDefault();
        return false;
    }
    if (e.ctrlKey && e.shiftKey && (e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67 || e.keyCode === 75)) {
        e.preventDefault();
        return false;
    }
    if (e.metaKey && e.altKey && (e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67)) {
        e.preventDefault();
        return false;
    }
    if ((e.ctrlKey || e.metaKey) && (e.keyCode === 85 || e.keyCode === 83 || e.keyCode === 65 || e.keyCode === 67 || e.keyCode === 80)) {
        e.preventDefault();
        return false;
    }
});

const isAkashgoPage = window.location.pathname.startsWith('/akashgo') || document.title.toLowerCase().includes('akash go') || document.title.toLowerCase().includes('akashgo');
const isAynaPage = window.location.pathname.startsWith('/ayna') || document.title.toLowerCase().includes('ayna');
const DEFAULT_LOGO = isAkashgoPage ? "/akashgo/icon.png" : (isAynaPage ? "/public/images/ayna_logo.svg" : "/public/images/logo.png");
const DEFAULT_WATERMARK_LOGO = isAkashgoPage ? "/akashgo/logo.png" : (isAynaPage ? "/public/images/ayna_logo.svg" : "/public/images/logo.png");
const FALLBACK_M3U = isAkashgoPage ? "/akashgo.m3u" : (isAynaPage ? "/aynaott.m3u" : "/biostartvworld.m3u");
let currentWatermarkUrl = DEFAULT_WATERMARK_LOGO;

const encodeB64 = (str) =>
    btoa(unescape(encodeURIComponent(str)))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const decodeB64 = (str) => {
    let t = str.replace(/-/g, "+").replace(/_/g, "/");
    const pad = t.length % 4;
    if (pad) t += "=".repeat(4 - pad);
    try {
        return atob(t);
    } catch (e) {
        return null;
    }
};

function getProxiedStreamUrl(slug, realUrl, channelObj) {
    if (!realUrl) return "";
    const lowPath = realUrl.toLowerCase().split('?')[0];
    const ext = lowPath.includes(".mpd")
        ? ".mpd"
        : ((lowPath.endsWith(".ts") || lowPath.endsWith("/mpegts") || lowPath.includes("/stream/channelid/")) ? ".ts" : ".m3u8");
    let payload = realUrl;
    if (channelObj) {
        payload = realUrl + "|||" + (channelObj.user_agent || "") + "|||" + JSON.stringify(channelObj.headers || {});
    }
    let filename = (slug || "live") + ext;
    try {
        const urlObj = new URL(realUrl.split('?')[0]);
        const fn = urlObj.pathname.substring(urlObj.pathname.lastIndexOf('/') + 1);
        if (fn && (fn.endsWith('.m3u8') || fn.endsWith('.mpd') || fn.endsWith('.ts'))) {
            filename = fn;
        }
    } catch (e) {}
    return `${window.location.origin}/api/key/${encodeB64(payload)}/${filename}`;
}

function proxify(slug, url, isFallback = false, channelObj = null) {
    if (!url) return "";
    return getProxiedStreamUrl(slug, url, channelObj);
}

function attachSecurityInfoToStreamUrl(url, headers) {
    if (!url) return "";
    let cleanUrl = url;
    if (cleanUrl.includes('|')) {
        cleanUrl = cleanUrl.split('|')[0].trim();
    }
    if (!headers) return cleanUrl;

    const cookieStr = headers["Cookie"] || headers["cookie"] || "";
    const paramsToAdd = [];

    if (cookieStr) {
        const parts = cookieStr.split(';');
        for (const part of parts) {
            const eqIdx = part.indexOf('=');
            if (eqIdx !== -1) {
                const k = part.substring(0, eqIdx).trim();
                const v = part.substring(eqIdx + 1).trim();
                const kLower = k.toLowerCase();
                if (k && v && !cleanUrl.toLowerCase().includes(kLower + '=')) {
                    paramsToAdd.push(`${k}=${encodeURIComponent(v)}`);
                }
            }
        }
    }

    for (const [k, v] of Object.entries(headers)) {
        const kLower = k.toLowerCase();
        if (kLower !== 'cookie' && kLower !== 'user-agent' && kLower !== 'referer' && kLower !== 'origin' && kLower !== 'accept') {
            if (typeof v === 'string' && !cleanUrl.toLowerCase().includes(kLower + '=')) {
                paramsToAdd.push(`${k}=${encodeURIComponent(v)}`);
            }
        }
    }

    if (paramsToAdd.length > 0) {
        const sep = cleanUrl.includes('?') ? '&' : '?';
        cleanUrl += sep + paramsToAdd.join('&');
    }
    return cleanUrl;
}

function extractRealStreamUrl(rawUrl, metaTarget) {
    if (!rawUrl) return "";
    let url = rawUrl.trim();
    if (url.includes("/api/key/")) {
        const parts = url.substring(url.indexOf("/api/key/") + "/api/key/".length).split('/');
        if (parts[0]) {
            const dec = decodeB64(parts[0]);
            if (dec) {
                if (dec.includes("|||")) {
                    const segs = dec.split("|||");
                    url = segs[0];
                    if (metaTarget && segs[2]) {
                        try { metaTarget.headers = { ...(metaTarget.headers || {}), ...JSON.parse(segs[2]) }; } catch (e) {}
                    }
                    if (metaTarget && segs[1] && !metaTarget.user_agent) {
                        metaTarget.user_agent = segs[1];
                    }
                } else if (dec.includes("|")) {
                    url = dec.split("|")[0];
                } else if (/^https?:\/\//i.test(dec)) {
                    url = dec;
                }
            }
        }
    }
    if (url.includes("key=") || url.includes("token=") || url.includes("c=")) {
        try {
            const parsed = new URL(url.startsWith("http") ? url : "http://localhost/" + url);
            const k = parsed.searchParams.get("key") || parsed.searchParams.get("token") || parsed.searchParams.get("c");
            if (k) {
                const dec = decodeB64(k);
                if (dec && /^https?:\/\//i.test(dec.split("|||")[0].split("|")[0])) {
                    url = dec.split("|||")[0].split("|")[0];
                }
            }
        } catch (e) {}
    }
    if (url.includes("|")) {
        const parts = url.split("|");
        let baseUrl = parts[0].trim();
        const queryParams = [];
        for (let i = 1; i < parts.length; i++) {
            const chunk = parts[i].trim();
            if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
            const hp = chunk.split("&");
            for (const pair of hp) {
                const eqIdx = pair.indexOf("=");
                if (eqIdx !== -1) {
                    const k = pair.substring(0, eqIdx).trim();
                    const v = pair.substring(eqIdx + 1).trim();
                    const kLower = k.toLowerCase();
                    if (kLower === "user-agent") {
                        if (metaTarget) {
                            try { metaTarget.user_agent = decodeURIComponent(v); } catch (e) { metaTarget.user_agent = v; }
                        }
                    } else if (kLower === "referer" || kLower === "referrer" || kLower === "origin" || kLower === "cookie" || kLower === "authorization" || kLower === "content-type" || kLower === "accept") {
                        if (metaTarget) {
                            metaTarget.headers = metaTarget.headers || {};
                            const hdrName = kLower === "referrer" ? "Referer" : k;
                            try { metaTarget.headers[hdrName] = decodeURIComponent(v); } catch (e) { metaTarget.headers[hdrName] = v; }
                        }
                    } else {
                        queryParams.push(`${k}=${v}`);
                    }
                }
            }
        }
        if (queryParams.length > 0) {
            baseUrl += (baseUrl.includes("?") ? "&" : "?") + queryParams.join("&");
        }
        url = baseUrl;
    }
    return url;
}

let channels = [];
let activeCat = "All";
let currentChannel = null;
let loadTimeout = null;
let activeMediaEl = null;
let activeJwPlayer = null;
let activeDashPlayer = null;
let activeMpegtsPlayer = null;
let activeGestureCleanup = null;
let jwScriptPromise = null;
let dashScriptPromise = null;
let mpegtsScriptPromise = null;
let activePlayToken = 0;

function isMobileDevice() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "");
}

function loadJwPlayerLib() {
    if (typeof window.jwplayer === "function") return Promise.resolve(window.jwplayer);
    if (jwScriptPromise) return jwScriptPromise;
    jwScriptPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[src*="jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js"]');
        if (existing) {
            let tries = 0;
            const timer = setInterval(() => {
                if (typeof window.jwplayer === "function") {
                    clearInterval(timer);
                    resolve(window.jwplayer);
                } else if (++tries > 100) {
                    clearInterval(timer);
                    jwScriptPromise = null;
                    reject(new Error("JW Player init timeout"));
                }
            }, 50);
            return;
        }
        const s = document.createElement("script");
        s.src = "https://jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js";
        s.async = true;
        s.onload = () => {
            if (typeof window.jwplayer === "function") {
                resolve(window.jwplayer);
            } else {
                jwScriptPromise = null;
                reject(new Error("window.jwplayer unavailable"));
            }
        };
        s.onerror = () => {
            jwScriptPromise = null;
            reject(new Error("Failed to load JW Player"));
        };
        document.head.appendChild(s);
    });
    return jwScriptPromise;
}

function loadDashLib() {
    if (window.dashjs) return Promise.resolve(window.dashjs);
    if (dashScriptPromise) return dashScriptPromise;
    dashScriptPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js";
        s.async = true;
        s.onload = () => resolve(window.dashjs);
        s.onerror = () => {
            dashScriptPromise = null;
            reject(new Error("Failed to load dashjs"));
        };
        document.head.appendChild(s);
    });
    return dashScriptPromise;
}

function loadMpegtsLib() {
    if (window.mpegts) return Promise.resolve(window.mpegts);
    if (mpegtsScriptPromise) return mpegtsScriptPromise;
    mpegtsScriptPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/mpegts.js@1.7.3/dist/mpegts.min.js";
        s.async = true;
        s.onload = () => resolve(window.mpegts);
        s.onerror = () => {
            mpegtsScriptPromise = null;
            reject(new Error("Failed to load mpegts.js"));
        };
        document.head.appendChild(s);
    });
    return mpegtsScriptPromise;
}

function normalizeChannelBackupKey(name) {
    if (!name) return "";
    let norm = name.toLowerCase().trim();
    norm = norm.replace(/\[paid\]/gi, "");
    norm = norm.replace(/\bgazi\s*tv\b/gi, "gtv");
    norm = norm.replace(/\bt\s*sports\b/gi, "tsports");
    norm = norm.replace(/\bsony\s*ten\s*sports\s*(\d+)\b/gi, "sony sports ten $1");
    norm = norm.replace(/\bsony\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
    norm = norm.replace(/\bsony\s*sports\s*ten\s*(\d+)\b/gi, "sony sports ten $1");
    norm = norm.replace(/\bstar\s*sports\s*(\d+)\b/gi, "star sports $1");
    norm = norm.replace(/\bbein\s*sports\s*(\d+)\b/gi, "bein sports $1");
    norm = norm.replace(/\bwillow\s*cricket\b/gi, "willow");
    norm = norm.replace(/\b(hd|sd|fhd|uhd|4k|stream|live|back|alt|backup|vip|premium|tv|im|telecom|bd|exclusive)\b/gi, "");
    return norm.replace(/[^a-z0-9\u0980-\u09ff]/gi, "");
}

function enrichChannelBackupTracks(list) {
    const groups = new Map();
    for (const ch of list) {
        const key = normalizeChannelBackupKey(ch.name);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(ch);
    }
    for (const ch of list) {
        const key = normalizeChannelBackupKey(ch.name);
        if (!key) continue;
        const peers = groups.get(key);
        if (!peers || peers.length <= 1) continue;
        if (!ch.tracks) ch.tracks = [ch.stream || ch.stream_url];
        if (!ch.track_details) {
            ch.track_details = ch.tracks.map(t => ({
                url: t,
                headers: ch.headers,
                user_agent: ch.user_agent,
                license_key: ch.license_key,
                license_type: ch.license_type
            }));
        }
        for (const peer of peers) {
            if (peer === ch) continue;
            const pTracks = (peer.tracks && peer.tracks.length) ? peer.tracks : [peer.stream || peer.stream_url];
            const pDetails = (peer.track_details && peer.track_details.length === pTracks.length)
                ? peer.track_details
                : pTracks.map(t => ({ url: t, headers: peer.headers, user_agent: peer.user_agent, license_key: peer.license_key, license_type: peer.license_type }));
            for (let i = 0; i < pTracks.length; i++) {
                const t = pTracks[i];
                if (t && !ch.tracks.includes(t)) {
                    ch.tracks.push(t);
                    ch.track_details.push(pDetails[i] || { url: t });
                }
            }
        }
    }
}

function isM3u8Stream(c, trackIndex = 0) {
    if (!c) return false;
    const rawUrl = (c.tracks && c.tracks[trackIndex]) ? c.tracks[trackIndex] : (c.stream || c.stream_url || "");
    const rawLower = (rawUrl || "").toLowerCase();
    return rawLower.includes(".m3u8") || rawLower.includes(".m3u");
}

function isMpdStream(c, trackIndex = 0) {
    if (!c) return false;
    const rawUrl = (c.tracks && c.tracks[trackIndex]) ? c.tracks[trackIndex] : (c.stream || c.stream_url || "");
    const rawLower = (rawUrl || "").toLowerCase();
    return rawLower.includes(".mpd") || rawLower.includes(".dash");
}

const list = document.getElementById("list");
const category = document.getElementById("category");
const left = document.getElementById("left");
const backBtn = document.getElementById("backBtn");
const currentLogo = document.getElementById("currentLogo");
const currentName = document.getElementById("currentName");
const searchBtn = document.getElementById("searchBtn");
const searchBox = document.getElementById("searchBox");
const searchInput = document.getElementById("searchInput");

let savedVolume = localStorage.getItem("player_volume");
let parsedSavedVolume = savedVolume !== null ? parseFloat(savedVolume) : 1;
let initialVolume = (!Number.isNaN(parsedSavedVolume) && parsedSavedVolume > 0) ? Math.min(1, parsedSavedVolume) : 1;

const currentShareBtn = document.getElementById("currentShareBtn");
if (currentShareBtn) {
    currentShareBtn.onclick = () => {
        if (currentChannel) {
            const link = location.origin + location.pathname + "?id=" + currentChannel.id;
            navigator.clipboard.writeText(link);
            currentShareBtn.classList.add("copied");
            setTimeout(() => currentShareBtn.classList.remove("copied"), 2000);
        }
    };
}

let sharedAudioCtx = null;

function unlockBrowserAudio() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
            if (!sharedAudioCtx) {
                sharedAudioCtx = new AudioCtx();
            }
            if (sharedAudioCtx.state === "suspended") {
                sharedAudioCtx.resume().catch(() => {});
            }
            const buffer = sharedAudioCtx.createBuffer(1, 1, 22050);
            const source = sharedAudioCtx.createBufferSource();
            source.buffer = buffer;
            source.connect(sharedAudioCtx.destination);
            source.start(0);
        }
    } catch (e) {}
}

function getInnerVideoElement(mediaEl) {
    if (!mediaEl) return null;
    if (mediaEl.target && mediaEl.target.tagName === "VIDEO") return mediaEl.target;
    if (mediaEl.shadowRoot) {
        const sv = mediaEl.shadowRoot.querySelector("video");
        if (sv) return sv;
    }
    return mediaEl.querySelector ? mediaEl.querySelector("video") : null;
}

function applyAudioState(mediaEl, muted, vol) {
    if (!mediaEl) return;
    const targetVol = typeof vol === "number" && !Number.isNaN(vol) && vol > 0 ? Math.min(1, vol) : (muted ? 0 : 1);
    try {
        if (muted) {
            mediaEl.setAttribute("muted", "");
        } else {
            mediaEl.removeAttribute("muted");
        }
        mediaEl.defaultMuted = !!muted;
        mediaEl.muted = !!muted;
        mediaEl.volume = targetVol;
        const inner = getInnerVideoElement(mediaEl);
        if (inner && inner !== mediaEl) {
            if (muted) {
                inner.setAttribute("muted", "");
            } else {
                inner.removeAttribute("muted");
            }
            inner.defaultMuted = !!muted;
            inner.muted = !!muted;
            inner.volume = targetVol;
        }
    } catch (e) {}
}

function getActiveMediaElement() {
    if (activeMediaEl && document.contains(activeMediaEl)) {
        return activeMediaEl;
    }
    return document.querySelector("#video video") || document.getElementById("vjs10-media") || document.querySelector("video");
}

function enterMobileLandscape() {
    document.body.classList.add('fullscreen-mode');
    try {
        if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {
                try {
                    screen.orientation.lock('landscape-primary').catch(() => {});
                } catch (e) {}
            });
        } else if (screen.lockOrientation) {
            screen.lockOrientation('landscape');
        } else if (screen.mozLockOrientation) {
            screen.mozLockOrientation('landscape');
        } else if (screen.msLockOrientation) {
            screen.msLockOrientation('landscape');
        }
    } catch (e) {}
}

function exitMobileLandscape() {
    document.body.classList.remove('fullscreen-mode');
    try {
        if (screen.orientation && screen.orientation.unlock) {
            screen.orientation.unlock();
        } else if (screen.unlockOrientation) {
            screen.unlockOrientation();
        } else if (screen.mozUnlockOrientation) {
            screen.mozUnlockOrientation();
        } else if (screen.msUnlockOrientation) {
            screen.msUnlockOrientation();
        }
    } catch (e) {}
}

document.addEventListener('keydown', e => {
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.isContentEditable)) {
        return;
    }

    const key = e.key.toLowerCase();
    const jw = activeJwPlayer;
    const media = getActiveMediaElement();
    if (!jw && !media) return;

    if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (jw && typeof jw.getState === 'function') {
            const st = jw.getState();
            if (st === 'playing' || st === 'buffering') jw.pause();
            else jw.play(true);
        } else if (media) {
            if (media.paused) Promise.resolve(media.play()).catch(() => {});
            else media.pause();
        }
    } else if (key === 'm') {
        e.preventDefault();
        if (jw && typeof jw.getMute === 'function') {
            jw.setMute(!jw.getMute());
        } else if (media) {
            applyAudioState(media, !media.muted, media.volume ?? initialVolume);
        }
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const curVol = (jw && typeof jw.getVolume === 'function') ? (jw.getVolume() / 100) : (media ? (media.volume ?? 1) : 1);
        const newVol = Math.min(1, curVol + 0.1);
        initialVolume = newVol;
        if (jw && typeof jw.setVolume === 'function') {
            jw.setMute(false);
            jw.setVolume(Math.round(newVol * 100));
        }
        if (media) applyAudioState(media, false, newVol);
        localStorage.setItem("player_volume", String(newVol));
    } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const curVol = (jw && typeof jw.getVolume === 'function') ? (jw.getVolume() / 100) : (media ? (media.volume ?? 1) : 1);
        const newVol = Math.max(0, curVol - 0.1);
        initialVolume = newVol;
        if (jw && typeof jw.setVolume === 'function') {
            jw.setVolume(Math.round(newVol * 100));
            if (newVol === 0) jw.setMute(true);
        }
        if (media) applyAudioState(media, newVol === 0, newVol);
        localStorage.setItem("player_volume", String(newVol));
    } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (jw && typeof jw.getPosition === 'function') {
            jw.seek(Math.max(0, (jw.getPosition() || 0) - 10));
        } else if (media) {
            media.currentTime = Math.max(0, (media.currentTime || 0) - 10);
        }
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (jw && typeof jw.getPosition === 'function') {
            jw.seek((jw.getPosition() || 0) + 10);
        } else if (media) {
            media.currentTime = (media.currentTime || 0) + 10;
        }
    } else if (key === 'f') {
        e.preventDefault();
        if (jw && typeof jw.setFullscreen === 'function' && typeof jw.getFullscreen === 'function') {
            jw.setFullscreen(!jw.getFullscreen());
        } else {
            const target = document.getElementById("videoWrap");
            const fsActive = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
            if (!fsActive && target) {
                if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
                else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
            } else if (fsActive) {
                if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
                else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            }
        }
    }
});

const handleFullscreenChange = () => {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
    if (isFs) {
        enterMobileLandscape();
    } else {
        exitMobileLandscape();
    }
};

document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
document.addEventListener('mozfullscreenchange', handleFullscreenChange);
document.addEventListener('MSFullscreenChange', handleFullscreenChange);

function slug(t) {
    return (t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "channel";
}

function preprocessM3u(m3u) {
    if (!m3u) return "";
    let res = m3u.replace(/\r/g, "");
    res = res.replace(/(#(?:EXTINF|KODIPROP|EXTVLCOPT|EXTHTTP|EXTM3U))/gi, "\n$1");
    res = res.replace(/(#EXTVLCOPT:[^=\n]+=\s*https?:\/\/[^\s#]+?)(https?:\/\/)/gi, "$1\n$2");
    res = res.replace(/(#EXTHTTP:\{.*?\}\s*)(https?:\/\/)/gi, "$1\n$2");
    res = res.replace(/\n\s*\n/g, "\n");
    return res;
}

function hexToBase64Url(hex) {
    hex = hex.replace(/[^a-fA-F0-9]/g, "");
    if (!hex) return "";
    if (hex.length % 2 !== 0) hex = "0" + hex;
    const bytes = new Uint8Array(hex.length / 2);
    for (let c = 0; c < hex.length; c += 2) {
        bytes[c / 2] = parseInt(hex.substr(c, 2), 16);
    }
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToHex(str) {
    if (!str) return "";
    const clean = str.trim();
    if (/^[a-fA-F0-9]{32}$/.test(clean.replace(/-/g, ""))) {
        return clean.replace(/-/g, "").toLowerCase();
    }
    try {
        let b64 = clean.replace(/-/g, "+").replace(/_/g, "/");
        while (b64.length % 4) b64 += "=";
        const bin = atob(b64);
        let hex = "";
        for (let i = 0; i < bin.length; i++) {
            hex += bin.charCodeAt(i).toString(16).padStart(2, "0");
        }
        return hex.toLowerCase();
    } catch (e) {
        return clean.replace(/-/g, "").toLowerCase();
    }
}

function parseClearKeyHexPairs(keyStr) {
    if (!keyStr) return [];
    const trimmed = keyStr.trim();
    const out = [];
    if (trimmed.startsWith("{")) {
        try {
            const obj = JSON.parse(trimmed);
            if (Array.isArray(obj.keys)) {
                for (const item of obj.keys) {
                    if (item.kid && item.k) {
                        out.push({ keyId: base64UrlToHex(item.kid), key: base64UrlToHex(item.k) });
                    }
                }
                return out;
            }
            for (const [k, v] of Object.entries(obj)) {
                if (typeof v === "string") {
                    out.push({ keyId: base64UrlToHex(k), key: base64UrlToHex(v) });
                }
            }
            return out;
        } catch (e) {}
    }
    const pairs = trimmed.split(/[,;\n]+/);
    for (const pair of pairs) {
        const parts = pair.trim().split(":");
        if (parts.length === 2) {
            const kid = parts[0].trim();
            const k = parts[1].trim();
            if (kid && k && !kid.startsWith("http")) {
                out.push({ keyId: base64UrlToHex(kid), key: base64UrlToHex(k) });
            }
        }
    }
    return out;
}

function parseClearKeyToKeyMap(keyStr) {
    if (!keyStr) return {};
    const trimmed = keyStr.trim();
    const map = {};
    if (trimmed.startsWith("{")) {
        try {
            const obj = JSON.parse(trimmed);
            if (Array.isArray(obj.keys)) {
                for (const item of obj.keys) {
                    if (item.kid && item.k) map[item.kid] = item.k;
                }
                return map;
            }
            return obj;
        } catch (e) {}
    }
    const pairs = trimmed.split(/[,;\n]+/);
    for (const pair of pairs) {
        const parts = pair.trim().split(":");
        if (parts.length === 2) {
            const kidHex = parts[0].trim();
            const kHex = parts[1].trim();
            if (kidHex && kHex && !kidHex.startsWith("http")) {
                const kid = kidHex.length === 32 ? hexToBase64Url(kidHex) : kidHex;
                const k = kHex.length === 32 ? hexToBase64Url(kHex) : kHex;
                map[kid] = k;
            }
        }
    }
    return map;
}

function escapeHtmlAttr(val) {
    return String(val || "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function parseM3UList(txt) {
    const parsedChannels = [];
    const usedIds = new Set();
    let currentInfo = null;
    let annotations = [];
    preprocessM3u(txt).split(/\r?\n/).forEach(line => {
        line = line.trim();
        if (line.startsWith("#EXTINF")) {
            const commaIdx = line.lastIndexOf(",");
            const name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "channel";
            if (name.toLowerCase().includes("welcome to playz tv")) {
                currentInfo = null;
                annotations = [];
                return;
            }
            const logo = (line.match(/tvg-logo=["'](.*?)["']/) || line.match(/logo=["'](.*?)["']/) || [])[1] || DEFAULT_LOGO;
            const cat = (line.match(/group-title=["'](.*?)["']/) || [])[1] || "Others";
            if (cat.toLowerCase().includes("not playing")) {
                currentInfo = null;
                annotations = [];
                return;
            }
            const rawSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
            currentInfo = { id: rawSlug || ("ch-" + (parsedChannels.length + 1)), hasAsciiSlug: !!rawSlug, name, logo, cat };
            annotations = [];
        } else if (line.startsWith("#")) {
            if (currentInfo) annotations.push(line);
        } else if (line.toLowerCase().startsWith("http") && currentInfo) {
            const lowerLine = line.toLowerCase();
            if (lowerLine.includes("biostartvworld") || lowerLine.includes("biostartvworld.pages.dev")) {
                currentInfo = null;
                annotations = [];
                return;
            }
            let license_key = "";
            let license_type = "";
            let user_agent = "";
            let headers = {};

            for (const ann of annotations) {
                const lowerAnn = ann.toLowerCase();
                if (lowerAnn.includes("license_key=")) {
                    license_key = ann.substring(ann.indexOf('=') + 1).trim();
                } else if (lowerAnn.includes("license_type=")) {
                    license_type = ann.substring(ann.indexOf('=') + 1).trim();
                } else if (lowerAnn.startsWith("#extvlcopt:http-user-agent=")) {
                    user_agent = ann.substring(ann.indexOf('=') + 1).trim();
                } else if (lowerAnn.startsWith("#extvlcopt:http-referrer=") || lowerAnn.startsWith("#extvlcopt:http-referer=")) {
                    headers['Referer'] = ann.substring(ann.indexOf('=') + 1).trim();
                } else if (lowerAnn.startsWith("#extvlcopt:http-origin=")) {
                    headers['Origin'] = ann.substring(ann.indexOf('=') + 1).trim();
                } else if (lowerAnn.startsWith("#extvlcopt:")) {
                    const opt = ann.substring(11).trim();
                    const eqIdx = opt.indexOf('=');
                    if (eqIdx !== -1) {
                        const rawKey = opt.substring(0, eqIdx).trim();
                        const rawVal = opt.substring(eqIdx + 1).trim();
                        if (rawKey.toLowerCase() === 'http-referrer' || rawKey.toLowerCase() === 'http-referer') {
                            headers['Referer'] = rawVal;
                        } else if (rawKey.toLowerCase() === 'http-origin') {
                            headers['Origin'] = rawVal;
                        } else if (rawKey.toLowerCase() === 'http-user-agent') {
                            user_agent = rawVal;
                        } else {
                            headers[rawKey] = rawVal;
                        }
                    }
                } else if (lowerAnn.startsWith("#exthttp:")) {
                    try {
                        const parsed = JSON.parse(ann.substring(ann.indexOf(':') + 1).trim());
                        headers = { ...headers, ...parsed };
                    } catch (e) {}
                }
            }

            let cleanLicenseKey = license_key;
            let licenseHeaders = {};
            if (license_key.includes('|')) {
                const parts = license_key.split('|');
                cleanLicenseKey = parts[0].trim();
                for (let i = 1; i < parts.length; i++) {
                    const chunk = parts[i].trim();
                    if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
                    const hp = chunk.split('&');
                    for (const pair of hp) {
                        const eqIdx = pair.indexOf('=');
                        if (eqIdx !== -1) {
                            const k = pair.substring(0, eqIdx).trim();
                            const v = pair.substring(eqIdx + 1).trim();
                            try { licenseHeaders[decodeURIComponent(k)] = decodeURIComponent(v); } catch (e) { licenseHeaders[k] = v; }
                        }
                    }
                }
            }

            let cleanStreamLine = line;
            let streamHeaders = {};
            if (line.includes('|')) {
                const parts = line.split('|');
                let baseUrl = parts[0].trim();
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
                                try { user_agent = decodeURIComponent(v); } catch (e) { user_agent = v; }
                            } else if (kLower === 'referer' || kLower === 'origin' || kLower === 'cookie' || kLower === 'authorization' || kLower === 'content-type' || kLower === 'accept') {
                                try { streamHeaders[decodeURIComponent(k)] = decodeURIComponent(v); } catch (e) { streamHeaders[k] = v; }
                            } else {
                                queryParams.push(`${k}=${v}`);
                            }
                        }
                    }
                }
                if (queryParams.length > 0) {
                    const sep = baseUrl.includes('?') ? '&' : '?';
                    baseUrl += sep + queryParams.join('&');
                }
                cleanStreamLine = baseUrl;
            }

            const mergedHeaders = {};
            if (headers) for (const [k, v] of Object.entries(headers)) mergedHeaders[k.toLowerCase()] = v;
            if (licenseHeaders) for (const [k, v] of Object.entries(licenseHeaders)) mergedHeaders[k.toLowerCase()] = v;
            if (streamHeaders) for (const [k, v] of Object.entries(streamHeaders)) mergedHeaders[k.toLowerCase()] = v;
            const finalHeaders = (Object.keys(mergedHeaders).length > 0) ? mergedHeaders : undefined;

            const trackDetail = {
                url: cleanStreamLine,
                ...(finalHeaders ? { headers: finalHeaders } : {}),
                ...(user_agent ? { user_agent } : {}),
                ...(cleanLicenseKey ? { license_key: cleanLicenseKey } : {}),
                ...(license_type ? { license_type } : {})
            };

            const { hasAsciiSlug, ...channelMeta } = currentInfo;
            let finalId = channelMeta.id;
            let dupCounter = 1;
            while (usedIds.has(finalId)) {
                finalId = `${channelMeta.id}-${dupCounter++}`;
            }
            usedIds.add(finalId);
            const newCh = {
                ...channelMeta,
                id: finalId,
                stream: cleanStreamLine,
                stream_url: cleanStreamLine,
                tracks: [cleanStreamLine],
                track_details: [trackDetail],
                license_key: cleanLicenseKey || undefined,
                license_type: license_type || undefined,
                user_agent: user_agent || undefined,
                headers: finalHeaders,
                annotations: annotations
            };
            parsedChannels.push(newCh);
            currentInfo = null;
            annotations = [];
        }
    });
    enrichChannelBackupTracks(parsedChannels);
    return parsedChannels;
}

function parseM3U(txt) {
    channels = parseM3UList(txt);
}

function renderCategory() {
    const cats = ["All", ...new Set(channels.map(c => c.cat))];
    category.innerHTML = "";
    cats.forEach(c => {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "catBtn" + (c === activeCat ? " active" : "");
        d.innerText = c;
        d.onclick = () => {
            activeCat = c;
            renderCategory();
            renderList(c === "All" ? channels : channels.filter(x => x.cat === c));
        };
        category.appendChild(d);
    });
}

function renderList(arr) {
    list.innerHTML = "";
    if (arr.length === 0) {
        list.innerHTML = "<p style='grid-column: 1 / -1; text-align: center; color: #dc2626; padding: 25px 0; font-weight: 600;'>No channels found.</p>";
        return;
    }
    const frag = document.createDocumentFragment();
    const crownBadge = isAkashgoPage ? `<span class="akash-crown">👑</span>` : ``;
    const safeDefaultLogo = escapeHtmlAttr(DEFAULT_LOGO);

    for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        const d = document.createElement("div");
        d.className = "channelItem" + (currentChannel && currentChannel.id === c.id ? " active" : "");
        const safeLogo = escapeHtmlAttr(c.logo || DEFAULT_LOGO);
        const safeName = escapeHtmlAttr(c.name);
        d.innerHTML = `${crownBadge}<div class="channel-logo-wrap"><img src="${safeLogo}" alt="${safeName}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null; this.src='${safeDefaultLogo}';"></div><div class="channel-name-wrap"><span class="channel-name-tag" title="${safeName}">${safeName}</span></div>`;
        d.onclick = () => {
            if (!document.fullscreenElement) document.body.classList.remove('fullscreen-mode');
            playChannel(c);
        };
        frag.appendChild(d);
    }
    list.appendChild(frag);

    requestAnimationFrame(() => {
        const nameTags = list.querySelectorAll('.channel-name-tag');
        const overflows = [];
        for (let i = 0; i < nameTags.length; i++) {
            const tag = nameTags[i];
            if ((tag.textContent || "").length <= 10) continue;
            const wrapEl = tag.parentElement;
            const wrapWidth = wrapEl ? wrapEl.clientWidth : 70;
            const tagWidth = tag.scrollWidth;
            if (tagWidth > wrapWidth && wrapWidth > 0) {
                overflows.push({ tag, scrollDistance: tagWidth - wrapWidth + 10 });
            }
        }
        for (let i = 0; i < overflows.length; i++) {
            const item = overflows[i];
            item.tag.classList.add('is-overflow', 'scroll-active');
            item.tag.style.setProperty('--scroll-dist', `-${item.scrollDistance}px`);
            item.tag.style.setProperty('--scroll-dur', `${Math.max(3.5, item.scrollDistance / 20)}s`);
        }
    });
}

function ensureVideoContainer() {
    const videoWrap = document.getElementById("videoWrap");
    let videoContainer = document.getElementById("video");
    if (videoContainer) {
        videoContainer.remove();
    }
    videoContainer = document.createElement("div");
    videoContainer.id = "video";
    videoContainer.style.position = "absolute";
    videoContainer.style.inset = "0";
    videoContainer.style.width = "100%";
    videoContainer.style.height = "100%";
    videoContainer.style.backgroundColor = "#000000";
    videoContainer.style.zIndex = "1";
    if (videoWrap) {
        videoWrap.prepend(videoContainer);
    }
    return videoContainer;
}

function destroyFallbackPlayer() {
    if (activeGestureCleanup) {
        try { activeGestureCleanup(); } catch (e) {}
        activeGestureCleanup = null;
    }
    if (activeJwPlayer) {
        try {
            if (typeof activeJwPlayer.stop === "function") activeJwPlayer.stop();
            if (typeof activeJwPlayer.remove === "function") activeJwPlayer.remove();
        } catch (e) {}
        activeJwPlayer = null;
    }
    if (activeDashPlayer) {
        try { activeDashPlayer.reset(); } catch (e) {}
        activeDashPlayer = null;
    }
    if (activeMpegtsPlayer) {
        try {
            activeMpegtsPlayer.pause();
            activeMpegtsPlayer.unload();
            activeMpegtsPlayer.detachMediaElement();
            activeMpegtsPlayer.destroy();
        } catch (e) {}
        activeMpegtsPlayer = null;
    }
    if (activeMediaEl) {
        try {
            if (typeof activeMediaEl.pause === "function") activeMediaEl.pause();
            activeMediaEl.removeAttribute("src");
            if (typeof activeMediaEl.load === "function") activeMediaEl.load();
        } catch (e) {}
        activeMediaEl = null;
    }
    const existingWrap = document.getElementById("video");
    if (existingWrap) {
        existingWrap.innerHTML = "";
    }
}

function destroyPlayer() {
    activePlayToken++;
    if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
    destroyFallbackPlayer();
}

function playChannel(c, trackIndex = 0, forceVideoJs = false, proxyOverride = null, triedAlternate = false) {
    currentChannel = c;
    const playToken = ++activePlayToken;
    if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
    if (Number.isNaN(initialVolume) || initialVolume <= 0) {
        initialVolume = 1;
    }
    unlockBrowserAudio();

    left.style.display = "flex";
    backBtn.style.display = "inline-flex";
    document.body.classList.add('channel-active-mode');

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('id')) {
        document.body.classList.add('direct-link-mode');
    }

    if (window.innerWidth <= 968 && !document.body.classList.contains('direct-link-mode')) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    currentLogo.src = c.logo || DEFAULT_LOGO;
    currentLogo.onerror = () => {
        currentLogo.onerror = null;
        currentLogo.src = DEFAULT_LOGO;
    };
    currentName.innerText = c.name;

    setTimeout(() => {
        const container = document.querySelector('.current-name-container');
        if (container && currentName) {
            currentName.classList.remove('scroll-active');
            currentName.style.transform = 'none';
            const containerWidth = container.offsetWidth;
            const textWidth = currentName.scrollWidth;
            if (textWidth > containerWidth) {
                currentName.classList.add('scroll-active');
                const travelDistance = textWidth - containerWidth + 20;
                currentName.style.setProperty('--scroll-dist', `-${travelDistance}px`);
                currentName.style.setProperty('--scroll-dur', `${travelDistance / 30}s`);
            }
        }
    }, 100);

    destroyFallbackPlayer();
    const videoContainer = ensureVideoContainer();
    renderList(activeCat === "All" ? channels : channels.filter(x => x.cat === activeCat));

    const allTracks = c.tracks && Array.isArray(c.tracks) && c.tracks.length ? c.tracks : [c.stream || c.stream_url || ""];
    const rawUrl = allTracks[trackIndex] || allTracks[0] || "";
    const trackMeta = (c.track_details && Array.isArray(c.track_details) && c.track_details[trackIndex]) ? c.track_details[trackIndex] : null;
    const inlineMeta = {
        headers: trackMeta ? (trackMeta.headers ? { ...trackMeta.headers } : {}) : (c.headers ? { ...c.headers } : {}),
        user_agent: trackMeta ? (trackMeta.user_agent || "") : (c.user_agent || "")
    };
    const realDirectUrl = extractRealStreamUrl(rawUrl, inlineMeta);
    const effectiveHeaders = Object.keys(inlineMeta.headers || {}).length > 0 ? inlineMeta.headers : undefined;
    const effectiveUA = inlineMeta.user_agent || undefined;
    const effectiveLicKey = (trackMeta && trackMeta.license_key) ? trackMeta.license_key : c.license_key;
    const effectiveLicType = (trackMeta && trackMeta.license_type) ? trackMeta.license_type : c.license_type;
    const effectiveProxyCh = { id: c.id, headers: effectiveHeaders, user_agent: effectiveUA };

    const directLower = (realDirectUrl || "").toLowerCase();
    const isMixedHttp = window.location.protocol === "https:" && directLower.startsWith("http://");
    const hasForbiddenHeader = Boolean(effectiveUA) || Boolean(
        effectiveHeaders && Object.keys(effectiveHeaders).some(k => {
            const kl = k.toLowerCase().trim();
            return kl === "cookie" || kl === "referer" || kl === "referrer" || kl === "origin" || kl === "host" || kl === "authorization";
        })
    );
    const isCorsDomain = /tapmad|fancode|roar|tsports|akashgo|gpcdn|bingeakashgo|akashim|bioscopelive|bioscope|toffeelive\.com|aynaott|aynascope|getaj\.net|jagobd/i.test(directLower);
    const isStrictProxyDomain = /tapmad|fancode|roar|tsports|akashgo|bingeakashgo|akashim|bioscopelive|bioscope|toffeelive\.com|getaj\.net|jagobd/i.test(directLower);
    const prefersProxy = isMixedHttp || hasForbiddenHeader || isCorsDomain;
    const shouldProxy = (proxyOverride !== null) ? proxyOverride : prefersProxy;
    const canTryDirectFallback = !isMixedHttp && !hasForbiddenHeader && !isStrictProxyDomain;

    const streamUrl = shouldProxy ? getProxiedStreamUrl(c.id, realDirectUrl, effectiveProxyCh) : realDirectUrl;
    const rawLower = (rawUrl || "").toLowerCase();
    const cleanDirectPath = directLower.split('?')[0];

    const licType = (effectiveLicType || "").toLowerCase();
    const isUrlLicense = effectiveLicKey && (effectiveLicKey.startsWith("http://") || effectiveLicKey.startsWith("https://"));

    const isAkashGo = (c.name && c.name.toLowerCase().includes("akash")) ||
        rawLower.includes("akashgo") ||
        (effectiveLicKey && effectiveLicKey.includes("akashgo"));

    const isWidevine = licType.includes("widevine") || licType.includes("com.widevine.alpha") || (isUrlLicense && !licType.includes("clearkey")) || (isAkashGo && directLower.includes(".mpd"));
    const isClearKey = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || (effectiveLicKey && !isUrlLicense);
    const isMpd = directLower.includes(".mpd") || directLower.includes(".dash") || rawLower.includes(".mpd") || rawLower.includes(".dash") || isClearKey || isWidevine;
    const isTsStream = !isMpd && (cleanDirectPath.endsWith(".ts") || cleanDirectPath.endsWith("/mpegts") || cleanDirectPath.includes("/stream/channelid/"));

    const showRetryOverlay = () => {
        if (playToken !== activePlayToken || !document.contains(videoContainer)) return;
        destroyFallbackPlayer();
        const ov = document.createElement("div");
        ov.className = "player-status-overlay";
        ov.innerHTML = `<p>Stream is temporarily unavailable.</p><button type="button" class="player-retry-btn">Retry Channel</button>`;
        const btn = ov.querySelector(".player-retry-btn");
        if (btn) {
            btn.onclick = () => playChannel(c, 0, forceVideoJs, null, false);
        }
        videoContainer.appendChild(ov);
    };

    let isHandlingFailure = false;
    const handlePlaybackFailure = () => {
        if (isHandlingFailure || playToken !== activePlayToken) return;
        if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }

        const allowAlternate = !triedAlternate && (shouldProxy ? canTryDirectFallback : true);
        if (allowAlternate) {
            isHandlingFailure = true;
            playChannel(c, trackIndex, forceVideoJs, !shouldProxy, true);
            return;
        }

        if ((trackIndex + 1) < allTracks.length) {
            isHandlingFailure = true;
            playChannel(c, trackIndex + 1, forceVideoJs, null, false);
            return;
        }

        isHandlingFailure = true;
        showRetryOverlay();
    };

    const mountWatermark = () => {
        if (isAkashgoPage || !document.contains(videoContainer)) return;
        let existingWm = document.getElementById("playerWatermark");
        if (existingWm) existingWm.remove();
        const watermarkEl = document.createElement("div");
        watermarkEl.id = "playerWatermark";
        watermarkEl.className = "player-watermark";
        const watermarkImg = document.createElement("img");
        watermarkImg.src = currentWatermarkUrl || DEFAULT_WATERMARK_LOGO;
        watermarkImg.alt = "Site Logo";
        watermarkImg.onerror = () => {
            watermarkImg.onerror = null;
            watermarkImg.src = DEFAULT_WATERMARK_LOGO;
        };
        watermarkEl.appendChild(watermarkImg);
        videoContainer.appendChild(watermarkEl);
    };

    let mutedFallbackActive = false;
    let gestureListenersAttached = false;
    let unmutePromptBtn = null;

    const removeUnmutePrompt = () => {
        if (unmutePromptBtn && unmutePromptBtn.parentNode) {
            unmutePromptBtn.remove();
        }
        unmutePromptBtn = null;
    };

    const cleanupGestureListeners = (fn) => {
        gestureListenersAttached = false;
        document.removeEventListener('pointerdown', fn, true);
        document.removeEventListener('touchstart', fn, true);
        document.removeEventListener('click', fn, true);
        document.removeEventListener('keydown', fn, true);
        if (activeGestureCleanup) activeGestureCleanup = null;
    };

    const registerUnmuteOnGesture = () => {
        if (!unmutePromptBtn && document.contains(videoContainer)) {
            unmutePromptBtn = document.createElement("button");
            unmutePromptBtn.type = "button";
            unmutePromptBtn.className = "unmute-prompt-btn";
            unmutePromptBtn.textContent = "Tap for Sound";
            videoContainer.appendChild(unmutePromptBtn);
        }
        if (gestureListenersAttached) return;
        gestureListenersAttached = true;

        const attemptUnmute = () => {
            if (playToken !== activePlayToken || !document.contains(videoContainer)) {
                cleanupGestureListeners(attemptUnmute);
                removeUnmutePrompt();
                return;
            }
            unlockBrowserAudio();
            const volPct = Math.round(initialVolume * 100);
            if (activeJwPlayer && typeof activeJwPlayer.setMute === "function") {
                try {
                    activeJwPlayer.setMute(false);
                    if (typeof activeJwPlayer.setVolume === "function") activeJwPlayer.setVolume(volPct);
                    if (typeof activeJwPlayer.play === "function") activeJwPlayer.play(true);
                } catch (e) {}
            }
            const curVid = getActiveMediaElement();
            if (curVid) {
                applyAudioState(curVid, false, initialVolume);
                Promise.resolve(curVid.play()).then(() => {
                    if (!curVid.muted) {
                        mutedFallbackActive = false;
                        removeUnmutePrompt();
                        cleanupGestureListeners(attemptUnmute);
                    }
                }).catch(() => {});
            } else if (activeJwPlayer) {
                mutedFallbackActive = false;
                removeUnmutePrompt();
                cleanupGestureListeners(attemptUnmute);
            }
        };

        activeGestureCleanup = () => cleanupGestureListeners(attemptUnmute);
        document.addEventListener('pointerdown', attemptUnmute, true);
        document.addEventListener('touchstart', attemptUnmute, { capture: true, passive: true });
        document.addEventListener('click', attemptUnmute, true);
        document.addEventListener('keydown', attemptUnmute, true);
        if (unmutePromptBtn) {
            unmutePromptBtn.onclick = (ev) => {
                ev.stopPropagation();
                attemptUnmute();
            };
        }
    };

    const isAutoplayBlockedError = (err) => {
        if (!err) return false;
        const name = String(err.name || "");
        const msg = String(err.message || "").toLowerCase();
        return name === "NotAllowedError" || msg.includes("not allowed") || msg.includes("user didn't interact") || msg.includes("autoplay");
    };

    const attachVideoElementListeners = (mediaEl) => {
        activeMediaEl = mediaEl;
        mediaEl.addEventListener("webkitbeginfullscreen", enterMobileLandscape);
        mediaEl.addEventListener("webkitendfullscreen", exitMobileLandscape);
        applyAudioState(mediaEl, false, initialVolume);

        const triggerPlay = () => {
            if (playToken !== activePlayToken || !mediaEl || !document.contains(mediaEl)) return;
            if (!mutedFallbackActive) {
                applyAudioState(mediaEl, false, initialVolume);
            }
            try {
                const p = mediaEl.play();
                if (p && p.catch) {
                    p.catch((err) => {
                        if (playToken !== activePlayToken || !mediaEl || !document.contains(mediaEl)) return;
                        if (!isAutoplayBlockedError(err)) return;
                        mutedFallbackActive = true;
                        applyAudioState(mediaEl, true, initialVolume);
                        try {
                            const retry = mediaEl.play();
                            if (retry && retry.then) {
                                retry.then(registerUnmuteOnGesture).catch(() => {});
                            } else {
                                registerUnmuteOnGesture();
                            }
                        } catch (e) {}
                    });
                }
            } catch (e) {}
        };

        mediaEl.addEventListener("volumechange", () => {
            if (playToken !== activePlayToken || mutedFallbackActive) return;
            if (!mediaEl.muted && typeof mediaEl.volume === "number" && mediaEl.volume > 0) {
                initialVolume = mediaEl.volume;
                localStorage.setItem("player_volume", String(mediaEl.volume));
            }
        });
        mediaEl.addEventListener("loadedmetadata", triggerPlay);
        mediaEl.addEventListener("canplay", triggerPlay);
        mediaEl.addEventListener("play", () => {
            if (playToken === activePlayToken && !mutedFallbackActive) {
                applyAudioState(mediaEl, false, initialVolume);
            }
        });

        let stallRecoverTimeout = null;
        mediaEl.addEventListener("playing", () => {
            if (playToken === activePlayToken && !mutedFallbackActive) {
                applyAudioState(mediaEl, false, initialVolume);
            }
            if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
            if (stallRecoverTimeout) { clearTimeout(stallRecoverTimeout); stallRecoverTimeout = null; }
        });
        mediaEl.addEventListener("waiting", () => {
            if (stallRecoverTimeout) clearTimeout(stallRecoverTimeout);
            stallRecoverTimeout = setTimeout(() => {
                if (playToken === activePlayToken && mediaEl && document.contains(mediaEl)) {
                    try { Promise.resolve(mediaEl.play()).catch(() => {}); } catch (e) {}
                }
            }, 4000);
        });
        mediaEl.addEventListener("error", () => {
            if (stallRecoverTimeout) clearTimeout(stallRecoverTimeout);
            if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
            setTimeout(handlePlaybackFailure, 150);
        });

        return triggerPlay;
    };

    const mobile = isMobileDevice();

    const startDashFallback = () => {
        if (playToken !== activePlayToken || !document.contains(videoContainer)) return;
        if (activeJwPlayer) {
            try {
                if (typeof activeJwPlayer.stop === "function") activeJwPlayer.stop();
                if (typeof activeJwPlayer.remove === "function") activeJwPlayer.remove();
            } catch (e) {}
            activeJwPlayer = null;
        }
        videoContainer.innerHTML = "";
        const mediaEl = document.createElement("video");
        mediaEl.id = "vjs10-media";
        mediaEl.controls = true;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.muted = false;
        mediaEl.defaultMuted = false;
        mediaEl.volume = initialVolume;
        mediaEl.preload = "auto";
        mediaEl.setAttribute("autoplay", "");
        mediaEl.setAttribute("playsinline", "true");
        mediaEl.setAttribute("webkit-playsinline", "true");
        mediaEl.setAttribute("x5-playsinline", "true");
        mediaEl.setAttribute("x5-video-player-type", "h5");
        mediaEl.setAttribute("crossorigin", "anonymous");
        videoContainer.appendChild(mediaEl);
        mountWatermark();
        const triggerPlay = attachVideoElementListeners(mediaEl);

        const runDash = (dashjsLib) => {
            if (playToken !== activePlayToken || !document.contains(mediaEl) || !dashjsLib) return;
            try {
                const dashPlayer = dashjsLib.MediaPlayer().create();
                activeDashPlayer = dashPlayer;
                dashPlayer.updateSettings({
                    debug: { logLevel: 0 },
                    streaming: {
                        delay: { liveDelay: 4 },
                        abr: {
                            autoSwitchBitrate: { video: true, audio: true },
                            initialBitrate: { video: mobile ? 800 : 1600 }
                        },
                        retryAttempts: { MPD: 1, MediaSegment: 2, InitializationSegment: 1 },
                        retryIntervals: { MPD: 350, MediaSegment: 400, InitializationSegment: 350 }
                    }
                });

                if (effectiveLicKey) {
                    let licenseUrl = effectiveLicKey;
                    const isUrl = licenseUrl.startsWith("http://") || licenseUrl.startsWith("https://");
                    const isClearType = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || !isUrl;
                    const protectionData = {};

                    if (!isUrl || isClearType) {
                        const keyMap = parseClearKeyToKeyMap(licenseUrl);
                        if (Object.keys(keyMap).length > 0) {
                            protectionData["org.w3.clearkey"] = { clearkeys: keyMap };
                        } else if (isUrl) {
                            if (shouldProxy) licenseUrl = proxify(c.id, licenseUrl, false, effectiveProxyCh);
                            const reqHeaders = {};
                            if (effectiveHeaders) {
                                for (const [k, v] of Object.entries(effectiveHeaders)) {
                                    const kl = k.toLowerCase();
                                    if (kl !== "cookie" && kl !== "user-agent" && kl !== "referer" && kl !== "origin" && kl !== "host") {
                                        reqHeaders[k] = String(v);
                                    }
                                }
                            }
                            protectionData["org.w3.clearkey"] = {
                                serverURL: licenseUrl,
                                httpRequestHeaders: reqHeaders
                            };
                        }
                    } else if (isUrl) {
                        if (shouldProxy) licenseUrl = proxify(c.id, licenseUrl, false, effectiveProxyCh);
                        const reqHeaders = {};
                        if (effectiveHeaders) {
                            for (const [k, v] of Object.entries(effectiveHeaders)) {
                                const kl = k.toLowerCase();
                                if (kl !== "cookie" && kl !== "user-agent" && kl !== "referer" && kl !== "origin" && kl !== "host") {
                                    reqHeaders[k] = String(v);
                                }
                            }
                        }
                        protectionData["com.widevine.alpha"] = {
                            serverURL: licenseUrl,
                            httpRequestHeaders: reqHeaders
                        };
                    }

                    if (Object.keys(protectionData).length > 0) {
                        dashPlayer.setProtectionData(protectionData);
                    }
                }

                if (dashjsLib.MediaPlayer && dashjsLib.MediaPlayer.events && dashjsLib.MediaPlayer.events.ERROR) {
                    dashPlayer.on(dashjsLib.MediaPlayer.events.ERROR, () => {
                        if (playToken === activePlayToken) {
                            setTimeout(handlePlaybackFailure, 150);
                        }
                    });
                }

                dashPlayer.initialize(mediaEl, streamUrl, true);
                triggerPlay();
            } catch (e) {
                setTimeout(handlePlaybackFailure, 150);
            }
        };

        if (window.dashjs) {
            runDash(window.dashjs);
        } else {
            loadDashLib().then(runDash).catch(() => {
                if (playToken === activePlayToken) {
                    setTimeout(handlePlaybackFailure, 150);
                }
            });
        }
    };

    const startMpegtsFallback = () => {
        if (playToken !== activePlayToken || !document.contains(videoContainer)) return;
        if (activeJwPlayer) {
            try {
                if (typeof activeJwPlayer.stop === "function") activeJwPlayer.stop();
                if (typeof activeJwPlayer.remove === "function") activeJwPlayer.remove();
            } catch (e) {}
            activeJwPlayer = null;
        }
        videoContainer.innerHTML = "";
        const mediaEl = document.createElement("video");
        mediaEl.id = "vjs10-media";
        mediaEl.controls = true;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.muted = false;
        mediaEl.defaultMuted = false;
        mediaEl.volume = initialVolume;
        mediaEl.preload = "auto";
        mediaEl.setAttribute("autoplay", "");
        mediaEl.setAttribute("playsinline", "true");
        mediaEl.setAttribute("webkit-playsinline", "true");
        mediaEl.setAttribute("x5-playsinline", "true");
        mediaEl.setAttribute("x5-video-player-type", "h5");
        mediaEl.setAttribute("crossorigin", "anonymous");
        videoContainer.appendChild(mediaEl);
        mountWatermark();
        const triggerPlay = attachVideoElementListeners(mediaEl);

        loadMpegtsLib().then(mpegts => {
            if (playToken !== activePlayToken || !document.contains(mediaEl)) return;
            if (mpegts && mpegts.isSupported()) {
                const tsPlayer = mpegts.createPlayer({
                    type: "mpegts",
                    isLive: true,
                    url: streamUrl
                }, {
                    enableWorker: false,
                    liveBufferLatencyChasing: true
                });
                activeMpegtsPlayer = tsPlayer;
                tsPlayer.attachMediaElement(mediaEl);
                tsPlayer.on(mpegts.Events.ERROR, () => {
                    if (playToken === activePlayToken) {
                        setTimeout(handlePlaybackFailure, 150);
                    }
                });
                tsPlayer.load();
                triggerPlay();
            } else {
                mediaEl.src = streamUrl;
                triggerPlay();
            }
        }).catch(() => {
            if (playToken === activePlayToken) {
                setTimeout(handlePlaybackFailure, 150);
            }
        });
    };

    loadTimeout = setTimeout(() => {
        handlePlaybackFailure();
    }, 5500);

    if (isTsStream) {
        startMpegtsFallback();
    } else {
        const jwMount = document.createElement("div");
        jwMount.id = "jwplayer-mount";
        videoContainer.appendChild(jwMount);
        mountWatermark();

        let triedDashFallback = false;
        let triedMpegtsFallback = false;

        loadJwPlayerLib().then((jwFactory) => {
            if (playToken !== activePlayToken || !document.contains(jwMount)) return;

            const jwSource = {
                file: streamUrl,
                type: isMpd ? "dash" : "hls"
            };

            if (isMpd && effectiveLicKey) {
                let licenseUrl = effectiveLicKey;
                const isUrl = licenseUrl.startsWith("http://") || licenseUrl.startsWith("https://");
                const isClearType = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || !isUrl;
                if (!isUrl || isClearType) {
                    const pairs = parseClearKeyHexPairs(licenseUrl);
                    if (pairs.length > 0) {
                        jwSource.drm = { clearkey: { keyId: pairs[0].keyId, key: pairs[0].key } };
                    } else if (isUrl) {
                        const licTarget = shouldProxy ? proxify(c.id, licenseUrl, false, effectiveProxyCh) : licenseUrl;
                        jwSource.drm = { clearkey: { url: licTarget } };
                    }
                } else if (isUrl) {
                    const licTarget = shouldProxy ? proxify(c.id, licenseUrl, false, effectiveProxyCh) : licenseUrl;
                    jwSource.drm = { widevine: { url: licTarget } };
                }
            }

            const player = jwFactory("jwplayer-mount");
            activeJwPlayer = player;
            let bufferRecoveryTimer = null;

            const shareLink = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(c.id)}`;
            player.setup({
                playlist: [{
                    title: c.name || "Live TV",
                    description: c.cat ? `${c.cat} • Live Broadcast` : "Live Broadcast",
                    image: c.logo || DEFAULT_LOGO,
                    sources: [jwSource]
                }],
                width: "100%",
                height: "100%",
                autostart: true,
                mute: false,
                volume: Math.round(initialVolume * 100),
                primary: "html5",
                hlshtml: true,
                androidhls: true,
                safarihlsjs: false,
                preload: "auto",
                controls: true,
                displaytitle: true,
                displaydescription: true,
                displayPlaybackLabel: true,
                playbackRateControls: true,
                playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
                cast: {},
                airplay: true,
                sharing: {
                    heading: "Share Channel",
                    link: shareLink,
                    sites: ["facebook", "twitter", "email", "reddit"]
                },
                allowFullscreen: true,
                stretching: "uniform"
            });

            const syncInnerVideoEl = () => {
                const vid = videoContainer.querySelector("video");
                if (!vid) return null;
                activeMediaEl = vid;
                vid.playsInline = true;
                vid.setAttribute("playsinline", "true");
                vid.setAttribute("webkit-playsinline", "true");
                vid.setAttribute("x5-playsinline", "true");
                vid.setAttribute("x5-video-player-type", "h5");
                if (!vid.dataset.jwFsHooked) {
                    vid.dataset.jwFsHooked = "1";
                    vid.addEventListener("webkitbeginfullscreen", enterMobileLandscape);
                    vid.addEventListener("webkitendfullscreen", exitMobileLandscape);
                }
                return vid;
            };

            player.on("ready", () => {
                if (playToken !== activePlayToken) {
                    try { player.remove(); } catch (e) {}
                    return;
                }
                syncInnerVideoEl();

                if (isMpd && effectiveLicKey && !triedDashFallback) {
                    try {
                        const cfg = typeof player.getConfig === "function" ? player.getConfig() : null;
                        const drmEditions = ["enterprise", "developer", "ads", "unlimited", "trial"];
                        if (cfg && cfg.edition && !drmEditions.includes(cfg.edition)) {
                            triedDashFallback = true;
                            startDashFallback();
                            return;
                        }
                    } catch (e) {}
                }

                try {
                    player.setMute(false);
                    player.setVolume(Math.round(initialVolume * 100));
                    player.play(true);
                } catch (e) {}
            });

            player.on("autostartNotAllowed", () => {
                if (playToken !== activePlayToken) return;
                mutedFallbackActive = true;
                try {
                    player.setMute(true);
                    player.play(true);
                } catch (e) {}
                registerUnmuteOnGesture();
            });

            player.on("firstFrame", () => {
                if (playToken !== activePlayToken) return;
                if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
                if (bufferRecoveryTimer) { clearTimeout(bufferRecoveryTimer); bufferRecoveryTimer = null; }
                syncInnerVideoEl();
                if (!mutedFallbackActive) {
                    try {
                        player.setMute(false);
                        player.setVolume(Math.round(initialVolume * 100));
                    } catch (e) {}
                }
            });

            player.on("play", () => {
                if (playToken !== activePlayToken) return;
                if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
                if (bufferRecoveryTimer) { clearTimeout(bufferRecoveryTimer); bufferRecoveryTimer = null; }
                const vid = syncInnerVideoEl();
                if (!mutedFallbackActive) {
                    try {
                        player.setMute(false);
                        if (vid && vid.muted) vid.muted = false;
                    } catch (e) {}
                }
            });

            player.on("buffer", () => {
                if (bufferRecoveryTimer) clearTimeout(bufferRecoveryTimer);
                bufferRecoveryTimer = setTimeout(() => {
                    if (playToken === activePlayToken && activeJwPlayer === player) {
                        try { player.play(true); } catch (e) {}
                    }
                }, 4500);
            });

            player.on("volume", (ev) => {
                if (playToken !== activePlayToken || mutedFallbackActive) return;
                if (ev && typeof ev.volume === "number" && ev.volume > 0) {
                    initialVolume = Math.min(1, ev.volume / 100);
                    localStorage.setItem("player_volume", String(initialVolume));
                }
            });

            player.on("mute", (ev) => {
                if (playToken !== activePlayToken) return;
                if (ev && !ev.mute && mutedFallbackActive) {
                    mutedFallbackActive = false;
                    removeUnmutePrompt();
                }
            });

            player.on("fullscreen", (ev) => {
                if (ev && ev.fullscreen) enterMobileLandscape();
                else exitMobileLandscape();
            });

            const onJwError = () => {
                if (playToken !== activePlayToken) return;
                if (bufferRecoveryTimer) { clearTimeout(bufferRecoveryTimer); bufferRecoveryTimer = null; }
                if (isMpd && !triedDashFallback) {
                    triedDashFallback = true;
                    startDashFallback();
                    return;
                }
                if (!isMpd && !cleanDirectPath.includes(".m3u8") && !triedMpegtsFallback) {
                    triedMpegtsFallback = true;
                    startMpegtsFallback();
                    return;
                }
                if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
                setTimeout(handlePlaybackFailure, 150);
            };

            player.on("error", onJwError);
            player.on("setupError", onJwError);
        }).catch(() => {
            if (playToken !== activePlayToken) return;
            if (isMpd && !triedDashFallback) {
                triedDashFallback = true;
                startDashFallback();
                return;
            }
            setTimeout(handlePlaybackFailure, 150);
        });
    }
}

backBtn.onclick = () => {
    destroyPlayer();
    left.style.display = "none";
    backBtn.style.display = "none";
    document.body.classList.remove('fullscreen-mode');
    document.body.classList.remove('channel-active-mode');
    document.body.classList.remove('direct-link-mode');
    if (window.history.pushState) {
        window.history.pushState({}, '', window.location.pathname);
    }
};

searchBtn.onclick = () => {
    searchBox.style.display = searchBox.style.display === "block" ? "none" : "block";
    if (searchBox.style.display === "block") {
        searchInput.focus();
    }
};

searchInput.onkeyup = () => {
    const q = searchInput.value.toLowerCase();
    const base = activeCat === "All" ? channels : channels.filter(c => c.cat === activeCat);
    renderList(base.filter(c => c.name.toLowerCase().includes(q)));
};

function afterLoad() {
    renderCategory();
    renderList(channels);
    const urlParams = new URLSearchParams(window.location.search);
    let cid = urlParams.get('id');
    if (cid) {
        cid = cid.replace(/\.m3u8$/i, "");
        const ch = channels.find(x => x.id === cid);
        if (ch) {
            document.body.classList.add('direct-link-mode');
            playChannel(ch);
        }
    }
}

function applySettings(s) {
    if (!s) return;
    if (s.site_name) {
        document.title = s.site_name;
        document.querySelectorAll(".title").forEach(t => {
            const img = t.querySelector("img");
            if (!isAkashgoPage && !t.classList.contains("no-title-text")) {
                t.textContent = " " + s.site_name;
            } else {
                t.textContent = "";
            }
            if (img) t.prepend(img);
        });
    }
    const logoSrc = s.logo_url || DEFAULT_LOGO;
    const headerIconSrc = isAkashgoPage ? "/akashgo/logo.png" : logoSrc;
    document.querySelectorAll(".title img").forEach(i => i.src = headerIconSrc);
    document.querySelectorAll("#currentLogo").forEach(i => i.src = logoSrc);

    if (isAkashgoPage) {
        const existingWm = document.getElementById("playerWatermark");
        if (existingWm) existingWm.remove();
    } else {
        currentWatermarkUrl = s.watermark_url || s.logo_url || DEFAULT_WATERMARK_LOGO;
        const activeWmImg = document.querySelector("#playerWatermark img");
        if (activeWmImg) activeWmImg.src = currentWatermarkUrl;
    }

    if (s.telegram_url) document.querySelectorAll('a[href*="t.me"]').forEach(a => a.href = s.telegram_url);
}

const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
let autoRefreshTimer = null;

function buildPlaylistSignature(listArr) {
    if (!Array.isArray(listArr) || listArr.length === 0) return "0";
    const head = listArr.slice(0, 10).map(c => `${c.id}|${c.stream || c.stream_url || ""}`).join(";");
    const tail = listArr.slice(-5).map(c => `${c.id}|${c.stream || c.stream_url || ""}`).join(";");
    return `${listArr.length}::${head}::${tail}`;
}

function normalizeJsonChannelList(rows) {
    const out = [];
    const usedIds = new Set();
    for (const ch of rows) {
        const stream = ch.stream || ch.stream_url;
        if (!stream) continue;

        const chTracks = (ch.tracks && ch.tracks.length) ? ch.tracks : [stream];
        const chDetails = (ch.track_details && Array.isArray(ch.track_details) && ch.track_details.length === chTracks.length)
            ? ch.track_details
            : chTracks.map(t => ({ url: t, headers: ch.headers, user_agent: ch.user_agent, license_key: ch.license_key, license_type: ch.license_type }));

        const dedupTracks = [];
        const dedupSet = new Set();
        const dedupDetails = [];
        for (let i = 0; i < chTracks.length; i++) {
            const t = chTracks[i];
            if (t && !dedupSet.has(t)) {
                dedupSet.add(t);
                dedupTracks.push(t);
                dedupDetails.push(chDetails[i] || { url: t });
            }
        }

        const baseId = ch.id || slug(ch.name) || ("ch-" + (out.length + 1));
        let finalId = baseId;
        let dupCounter = 1;
        while (usedIds.has(finalId)) {
            finalId = `${baseId}-${dupCounter++}`;
        }
        usedIds.add(finalId);

        out.push({
            ...ch,
            id: finalId,
            cat: ch.cat || ch.category || "Others",
            tracks: dedupTracks,
            track_details: dedupDetails
        });
    }
    enrichChannelBackupTracks(out);
    return out;
}

function applySilentChannelUpdate(nextChannels) {
    if (!Array.isArray(nextChannels) || nextChannels.length === 0) return;
    if (buildPlaylistSignature(nextChannels) === buildPlaylistSignature(channels)) return;
    if (currentChannel) {
        const curName = (currentChannel.name || "").trim().toLowerCase();
        const matched = nextChannels.find(x => x.id === currentChannel.id || (curName && (x.name || "").trim().toLowerCase() === curName));
        if (matched) {
            currentChannel = matched;
        }
    }
    channels = nextChannels;
    if (activeCat !== "All" && !channels.some(c => c.cat === activeCat)) {
        activeCat = "All";
    }
    renderCategory();
    const q = (searchInput && searchInput.value ? searchInput.value : "").toLowerCase().trim();
    const base = activeCat === "All" ? channels : channels.filter(c => c.cat === activeCat);
    renderList(q ? base.filter(c => c.name.toLowerCase().includes(q)) : base);
}

async function refreshPlaylistSilently() {
    const pyType = isAkashgoPage ? "akashgo" : (isAynaPage ? "aynaott" : "biostartvworld");
    const refreshPyUrl = `/api/py_playlist?type=${pyType}&format=m3u&refresh=1`;
    const refreshM3uUrl = `${FALLBACK_M3U}?refresh=1`;
    try {
        let m3uTxt = await fetch(refreshPyUrl, { cache: "no-store" })
            .then(r => r.ok ? r.text() : "")
            .catch(() => "");
        if (!m3uTxt || !m3uTxt.includes("#EXTINF")) {
            m3uTxt = await fetch(refreshM3uUrl, { cache: "no-store" })
                .then(r => r.ok ? r.text() : "")
                .catch(() => "");
        }
        if (m3uTxt && m3uTxt.includes("#EXTINF")) {
            const parsed = parseM3UList(m3uTxt);
            if (parsed.length > 0) {
                applySilentChannelUpdate(parsed);
            }
        }
    } catch (e) {}
}

function scheduleAutoPlaylistRefresh() {
    if (autoRefreshTimer) clearInterval(autoRefreshTimer);
    autoRefreshTimer = setInterval(() => {
        refreshPlaylistSilently();
    }, AUTO_REFRESH_INTERVAL_MS);
}

async function boot() {
    loadJwPlayerLib().catch(() => {});
    const settingsUrl = isAkashgoPage ? "/api/site-settings?type=akashgo" : (isAynaPage ? "/api/site-settings?type=ayna" : "/api/site-settings");
    const pyType = isAkashgoPage ? "akashgo" : (isAynaPage ? "aynaott" : "biostartvworld");
    const pyServerlessM3uUrl = `/api/py_playlist?type=${pyType}&format=m3u`;
    const channelsUrl = `/api/channels-list?type=${pyType}`;
    try {
        const [settings, primaryM3uTxt] = await Promise.all([
            fetch(settingsUrl).then(r => r.ok ? r.json() : null).catch(() => null),
            fetch(FALLBACK_M3U).then(r => r.ok ? r.text() : "").catch(() => "")
        ]);
        if (settings) applySettings(settings);

        let activeM3u = (primaryM3uTxt && primaryM3uTxt.includes("#EXTINF")) ? primaryM3uTxt : "";
        if (!activeM3u) {
            activeM3u = await fetch(pyServerlessM3uUrl)
                .then(r => r.ok ? r.text() : "")
                .catch(() => "");
        }
        if (activeM3u && activeM3u.includes("#EXTINF")) {
            const parsed = parseM3UList(activeM3u);
            if (parsed.length > 0) {
                channels = parsed;
                afterLoad();
                scheduleAutoPlaylistRefresh();
                return;
            }
        }

        const rows = await fetch(channelsUrl).then(r => r.ok ? r.json() : []).catch(() => []);
        if (Array.isArray(rows) && rows.length > 0) {
            channels = normalizeJsonChannelList(rows);
        }
    } catch (e) {}
    afterLoad();
    scheduleAutoPlaylistRefresh();
}

boot();
