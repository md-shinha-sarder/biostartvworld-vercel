"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";

interface TrackDetail {
  url: string;
  headers?: Record<string, string>;
  user_agent?: string;
  license_key?: string;
  license_type?: string;
}

interface Channel {
  id: string;
  name: string;
  logo: string;
  category?: string;
  cat?: string;
  stream: string;
  stream_url?: string;
  tracks?: string[];
  track_details?: TrackDetail[];
  license_key?: string;
  license_type?: string;
  user_agent?: string;
  headers?: Record<string, string>;
}

interface SiteSettings {
  site_name: string;
  logo_url: string;
  watermark_url?: string;
  telegram_url: string;
  notice_title?: string;
  notice_text?: string;
  notice_enabled?: boolean;
}

interface LiveTvPortalProps {
  portalType?: "biostartvworld" | "akashgo" | "ayna";
}

const DEFAULT_LOGO = "/public/images/logo.png";

export default function LiveTvPortal({ portalType = "biostartvworld" }: LiveTvPortalProps) {
  const isAkashgo = portalType === "akashgo";
  const isAyna = portalType === "ayna";

  const [channels, setChannels] = useState<Channel[]>([]);
  const [categories, setCategories] = useState<string[]>(["All"]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [currentChannel, setCurrentChannel] = useState<Channel | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    site_name: isAkashgo ? "AKASH GO" : isAyna ? "Ayna" : "Biostar TV World",
    logo_url: isAkashgo ? "/akashgo/logo.png" : isAyna ? "/public/images/ayna_logo.svg" : DEFAULT_LOGO,
    telegram_url: "https://t.me/biostartvworld24",
  });

  const activeMediaRef = useRef<any>(null);
  const activeJwRef = useRef<any>(null);
  const activeDashRef = useRef<any>(null);
  const activeMpegtsRef = useRef<any>(null);
  const activeGestureCleanupRef = useRef<(() => void) | null>(null);
  const jwPromiseRef = useRef<Promise<any> | null>(null);
  const dashPromiseRef = useRef<Promise<any> | null>(null);
  const mpegtsPromiseRef = useRef<Promise<any> | null>(null);
  const playTokenRef = useRef<number>(0);
  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const volumeRef = useRef<number>(1);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const videoWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isMobileDevice = useCallback(() => {
    if (typeof navigator === "undefined") return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "");
  }, []);

  const loadJwPlayerLib = useCallback(() => {
    if (typeof window === "undefined") return Promise.reject(new Error("No window"));
    if (typeof (window as any).jwplayer === "function") return Promise.resolve((window as any).jwplayer);
    if (jwPromiseRef.current) return jwPromiseRef.current;
    jwPromiseRef.current = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js"]');
      if (existing) {
        let tries = 0;
        const timer = setInterval(() => {
          if (typeof (window as any).jwplayer === "function") {
            clearInterval(timer);
            resolve((window as any).jwplayer);
          } else if (++tries > 100) {
            clearInterval(timer);
            jwPromiseRef.current = null;
            reject(new Error("JW Player init timeout"));
          }
        }, 50);
        return;
      }
      const s = document.createElement("script");
      s.src = "https://jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js";
      s.async = true;
      s.onload = () => {
        if (typeof (window as any).jwplayer === "function") {
          resolve((window as any).jwplayer);
        } else {
          jwPromiseRef.current = null;
          reject(new Error("window.jwplayer unavailable"));
        }
      };
      s.onerror = () => {
        jwPromiseRef.current = null;
        reject(new Error("Failed to load JW Player"));
      };
      document.head.appendChild(s);
    });
    return jwPromiseRef.current;
  }, []);

  const loadDashLib = useCallback(() => {
    if (typeof window === "undefined") return Promise.reject(new Error("No window"));
    if ((window as any).dashjs) return Promise.resolve((window as any).dashjs);
    if (dashPromiseRef.current) return dashPromiseRef.current;
    dashPromiseRef.current = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js";
      s.async = true;
      s.onload = () => resolve((window as any).dashjs);
      s.onerror = () => {
        dashPromiseRef.current = null;
        reject(new Error("Failed to load dashjs"));
      };
      document.head.appendChild(s);
    });
    return dashPromiseRef.current;
  }, []);

  const loadMpegtsLib = useCallback(() => {
    if (typeof window === "undefined") return Promise.reject(new Error("No window"));
    if ((window as any).mpegts) return Promise.resolve((window as any).mpegts);
    if (mpegtsPromiseRef.current) return mpegtsPromiseRef.current;
    mpegtsPromiseRef.current = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/mpegts.js@1.7.3/dist/mpegts.min.js";
      s.async = true;
      s.onload = () => resolve((window as any).mpegts);
      s.onerror = () => {
        mpegtsPromiseRef.current = null;
        reject(new Error("Failed to load mpegts.js"));
      };
      document.head.appendChild(s);
    });
    return mpegtsPromiseRef.current;
  }, []);

  const unlockBrowserAudio = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
        const buffer = audioCtxRef.current.createBuffer(1, 1, 22050);
        const source = audioCtxRef.current.createBufferSource();
        source.buffer = buffer;
        source.connect(audioCtxRef.current.destination);
        source.start(0);
      }
    } catch (e) {}
  }, []);

  const getInnerVideoElement = (mediaEl: any): HTMLVideoElement | null => {
    if (!mediaEl) return null;
    if (mediaEl.target && mediaEl.target.tagName === "VIDEO") return mediaEl.target;
    if (mediaEl.shadowRoot) {
      const sv = mediaEl.shadowRoot.querySelector("video");
      if (sv) return sv;
    }
    return mediaEl.querySelector ? mediaEl.querySelector("video") : null;
  };

  const applyAudioState = (mediaEl: any, muted: boolean, vol: number) => {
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
  };

  const enterMobileLandscape = useCallback(() => {
    document.body.classList.add("fullscreen-mode");
    try {
      if (screen.orientation && (screen.orientation as any).lock) {
        (screen.orientation as any).lock("landscape").catch(() => {
          try {
            (screen.orientation as any).lock("landscape-primary").catch(() => {});
          } catch (e) {}
        });
      } else if ((screen as any).lockOrientation) {
        (screen as any).lockOrientation("landscape");
      }
    } catch (e) {}
  }, []);

  const exitMobileLandscape = useCallback(() => {
    document.body.classList.remove("fullscreen-mode");
    try {
      if (screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      } else if ((screen as any).unlockOrientation) {
        (screen as any).unlockOrientation();
      }
    } catch (e) {}
  }, []);

  const destroyPlayer = useCallback(() => {
    playTokenRef.current += 1;
    if (loadTimeoutRef.current) {
      clearTimeout(loadTimeoutRef.current);
      loadTimeoutRef.current = null;
    }
    if (activeGestureCleanupRef.current) {
      try { activeGestureCleanupRef.current(); } catch (e) {}
      activeGestureCleanupRef.current = null;
    }
    if (activeJwRef.current) {
      try {
        if (typeof activeJwRef.current.stop === "function") activeJwRef.current.stop();
        if (typeof activeJwRef.current.remove === "function") activeJwRef.current.remove();
      } catch (e) {}
      activeJwRef.current = null;
    }
    if (activeDashRef.current) {
      try { activeDashRef.current.reset(); } catch (e) {}
      activeDashRef.current = null;
    }
    if (activeMpegtsRef.current) {
      try {
        activeMpegtsRef.current.pause();
        activeMpegtsRef.current.unload();
        activeMpegtsRef.current.detachMediaElement();
        activeMpegtsRef.current.destroy();
      } catch (e) {}
      activeMpegtsRef.current = null;
    }
    const media = activeMediaRef.current;
    if (media) {
      try {
        if (typeof media.pause === "function") media.pause();
        media.removeAttribute("src");
        if (typeof media.load === "function") media.load();
      } catch (e) {}
      activeMediaRef.current = null;
    }
    if (videoContainerRef.current) {
      videoContainerRef.current.innerHTML = "";
    }
  }, []);

  const encodeB64 = (str: string) => {
    try {
      return btoa(unescape(encodeURIComponent(str)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    } catch (e) {
      return "";
    }
  };

  const decodeB64 = (str: string) => {
    let t = str.replace(/-/g, "+").replace(/_/g, "/");
    const pad = t.length % 4;
    if (pad) t += "=".repeat(4 - pad);
    try {
      return atob(t);
    } catch (e) {
      return null;
    }
  };

  const hexToBase64Url = (hex: string) => {
    let cleanHex = hex.replace(/[^a-fA-F0-9]/g, "");
    if (!cleanHex) return "";
    if (cleanHex.length % 2 !== 0) cleanHex = "0" + cleanHex;
    const bytes = new Uint8Array(cleanHex.length / 2);
    for (let c = 0; c < cleanHex.length; c += 2) {
      bytes[c / 2] = parseInt(cleanHex.substr(c, 2), 16);
    }
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  const base64UrlToHex = (str: string): string => {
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
  };

  const parseClearKeyHexPairs = (keyStr: string): Array<{ keyId: string; key: string }> => {
    if (!keyStr) return [];
    const trimmed = keyStr.trim();
    const out: Array<{ keyId: string; key: string }> = [];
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
  };

  const parseClearKeyToKeyMap = (keyStr: string): Record<string, string> => {
    if (!keyStr) return {};
    const trimmed = keyStr.trim();
    const map: Record<string, string> = {};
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
  };

  const buildProxiedUrl = (slug: string, rawUrl: string, headers?: Record<string, string>, userAgent?: string) => {
    if (!rawUrl) return "";
    const lowPath = rawUrl.toLowerCase().split("?")[0];
    const ext = lowPath.includes(".mpd")
      ? ".mpd"
      : ((lowPath.endsWith(".ts") || lowPath.endsWith("/mpegts") || lowPath.includes("/stream/channelid/")) ? ".ts" : ".m3u8");
    const safeSlug = slug || "live";
    const payload = rawUrl + "|||" + (userAgent || "") + "|||" + JSON.stringify(headers || {});
    const encoded = encodeB64(payload);
    if (!encoded) return rawUrl;
    let filename = safeSlug + ext;
    try {
      const urlObj = new URL(rawUrl.split("?")[0]);
      const fn = urlObj.pathname.substring(urlObj.pathname.lastIndexOf("/") + 1);
      if (fn && (fn.endsWith(".m3u8") || fn.endsWith(".mpd") || fn.endsWith(".ts"))) {
        filename = fn;
      }
    } catch (e) {}
    return `/api/key/${encoded}/${filename}`;
  };

  const extractRealStreamUrl = (rawUrl: string, metaTarget?: { headers: Record<string, string>; user_agent: string }) => {
    if (!rawUrl) return "";
    let url = rawUrl.trim();
    if (url.includes("/api/key/")) {
      const parts = url.substring(url.indexOf("/api/key/") + "/api/key/".length).split("/");
      if (parts[0]) {
        const dec = decodeB64(parts[0]);
        if (dec) {
          if (dec.includes("|||")) {
            const segs = dec.split("|||");
            url = segs[0];
            if (metaTarget && segs[2]) {
              try {
                metaTarget.headers = { ...metaTarget.headers, ...JSON.parse(segs[2]) };
              } catch (e) {}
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
      const queryParams: string[] = [];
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
  };

  const handlePlayChannel = useCallback(
    (
      channel: Channel,
      trackIndex: number = 0,
      proxyOverride: boolean | null = null,
      triedAlternate: boolean = false
    ) => {
      setCurrentChannel(channel);
      destroyPlayer();
      const token = ++playTokenRef.current;
      unlockBrowserAudio();

      if (typeof window !== "undefined") {
        document.body.classList.add("channel-active-mode");
        const url = new URL(window.location.href);
        url.searchParams.set("id", channel.id);
        window.history.pushState({}, "", url.toString());
        if (window.innerWidth <= 968 && !document.body.classList.contains("direct-link-mode")) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }

      const candidateTracks =
        channel.tracks && channel.tracks.length
          ? channel.tracks
          : [channel.stream || channel.stream_url || ""];
      const rawStreamUrl = candidateTracks[trackIndex] || candidateTracks[0] || "";
      if (!rawStreamUrl) return;

      const trackMeta =
        channel.track_details && Array.isArray(channel.track_details) && channel.track_details[trackIndex]
          ? channel.track_details[trackIndex]
          : null;
      const inlineMeta = {
        headers: trackMeta ? (trackMeta.headers ? { ...trackMeta.headers } : {}) : (channel.headers ? { ...channel.headers } : {}),
        user_agent: trackMeta ? (trackMeta.user_agent || "") : (channel.user_agent || ""),
      };
      const directRealUrl = extractRealStreamUrl(rawStreamUrl, inlineMeta);
      const effectiveHeaders = Object.keys(inlineMeta.headers).length > 0 ? inlineMeta.headers : undefined;
      const effectiveUA = inlineMeta.user_agent || undefined;
      const effectiveLicKey = (trackMeta && trackMeta.license_key) ? trackMeta.license_key : channel.license_key;
      const effectiveLicType = (trackMeta && trackMeta.license_type) ? trackMeta.license_type : channel.license_type;

      const directLower = (directRealUrl || "").toLowerCase();
      const isMixedHttp = typeof window !== "undefined" && window.location.protocol === "https:" && directLower.startsWith("http://");
      const hasForbiddenHeader = Boolean(effectiveUA) || Boolean(
        effectiveHeaders &&
        Object.keys(effectiveHeaders).some((k) => {
          const kl = k.toLowerCase().trim();
          return kl === "cookie" || kl === "referer" || kl === "referrer" || kl === "origin" || kl === "host" || kl === "authorization";
        })
      );
      const isCorsDomain = /tapmad|fancode|roar|tsports|akashgo|gpcdn|bingeakashgo|akashim|bioscopelive|bioscope|toffeelive\.com|getaj\.net|jagobd/i.test(directLower);
      const isStrictProxyDomain = /tapmad|fancode|roar|tsports|akashgo|bingeakashgo|akashim|bioscopelive|bioscope|toffeelive\.com|getaj\.net|jagobd/i.test(directLower);
      const prefersProxy = isMixedHttp || hasForbiddenHeader || isCorsDomain;
      const shouldProxy = proxyOverride !== null ? proxyOverride : prefersProxy;
      const canTryDirectFallback = !isMixedHttp && !hasForbiddenHeader && !isStrictProxyDomain;

      const targetUrl = shouldProxy ? buildProxiedUrl(channel.id, directRealUrl, effectiveHeaders, effectiveUA) : directRealUrl;
      const rawLower = rawStreamUrl.toLowerCase();
      const cleanDirectPath = directLower.split("?")[0];

      const licType = (effectiveLicType || "").toLowerCase();
      const isUrlLicense = effectiveLicKey && (effectiveLicKey.startsWith("http://") || effectiveLicKey.startsWith("https://"));
      const isAkashGo =
        (channel.name && channel.name.toLowerCase().includes("akash")) ||
        rawLower.includes("akashgo") ||
        (effectiveLicKey && effectiveLicKey.includes("akashgo"));
      const isWidevine = licType.includes("widevine") || licType.includes("com.widevine.alpha") || (isUrlLicense && !licType.includes("clearkey")) || (isAkashGo && directLower.includes(".mpd"));
      const isClearKey = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || (effectiveLicKey && !isUrlLicense);
      const isMpd = directLower.includes(".mpd") || directLower.includes(".dash") || rawLower.includes(".mpd") || rawLower.includes(".dash") || Boolean(isClearKey) || Boolean(isWidevine);
      const isTsStream = !isMpd && (cleanDirectPath.endsWith(".ts") || cleanDirectPath.endsWith("/mpegts") || cleanDirectPath.includes("/stream/channelid/"));

      const watermarkDefault = isAkashgo ? "/akashgo/logo.png" : isAyna ? "/public/images/ayna_logo.svg" : DEFAULT_LOGO;
      const watermarkSrc = siteSettings.watermark_url || siteSettings.logo_url || watermarkDefault;

      if (!videoContainerRef.current) return;
      const containerEl = videoContainerRef.current;

      const showRetryOverlay = () => {
        if (token !== playTokenRef.current || !document.contains(containerEl)) return;
        destroyPlayer();
        const ov = document.createElement("div");
        ov.className = "player-status-overlay";
        ov.innerHTML = `<p>Stream is temporarily unavailable.</p><button type="button" class="player-retry-btn">Retry Channel</button>`;
        const btn = ov.querySelector(".player-retry-btn") as HTMLButtonElement | null;
        if (btn) {
          btn.onclick = () => handlePlayChannel(channel, 0, null, false);
        }
        containerEl.appendChild(ov);
      };

      let failed = false;
      const handlePortalFailure = () => {
        if (failed || token !== playTokenRef.current) return;
        if (loadTimeoutRef.current) {
          clearTimeout(loadTimeoutRef.current);
          loadTimeoutRef.current = null;
        }
        failed = true;
        const allowAlternate = !triedAlternate && (shouldProxy ? canTryDirectFallback : true);
        if (allowAlternate) {
          handlePlayChannel(channel, trackIndex, !shouldProxy, true);
          return;
        }
        if (trackIndex + 1 < candidateTracks.length) {
          handlePlayChannel(channel, trackIndex + 1, null, false);
          return;
        }
        showRetryOverlay();
      };

      const mountWatermark = () => {
        if (isAkashgo || !document.contains(containerEl)) return;
        const existingWm = document.getElementById("playerWatermark");
        if (existingWm) existingWm.remove();
        const watermarkEl = document.createElement("div");
        watermarkEl.id = "playerWatermark";
        watermarkEl.className = "player-watermark";
        const watermarkImg = document.createElement("img");
        watermarkImg.src = watermarkSrc;
        watermarkImg.alt = "Site Logo";
        watermarkImg.onerror = () => {
          watermarkImg.onerror = null;
          watermarkImg.src = watermarkDefault;
        };
        watermarkEl.appendChild(watermarkImg);
        containerEl.appendChild(watermarkEl);
      };

      let mutedFallbackActive = false;
      let gestureListenersAttached = false;
      let unmutePromptBtn: HTMLButtonElement | null = null;

      const removeUnmutePrompt = () => {
        if (unmutePromptBtn && unmutePromptBtn.parentNode) {
          unmutePromptBtn.remove();
        }
        unmutePromptBtn = null;
      };

      const cleanupGestureListeners = (fn: EventListener) => {
        gestureListenersAttached = false;
        document.removeEventListener("pointerdown", fn, true);
        document.removeEventListener("touchstart", fn, true);
        document.removeEventListener("click", fn, true);
        document.removeEventListener("keydown", fn, true);
        if (activeGestureCleanupRef.current) activeGestureCleanupRef.current = null;
      };

      const registerUnmuteOnGesture = () => {
        if (!unmutePromptBtn && document.contains(containerEl)) {
          unmutePromptBtn = document.createElement("button");
          unmutePromptBtn.type = "button";
          unmutePromptBtn.className = "unmute-prompt-btn";
          unmutePromptBtn.textContent = "Tap for Sound";
          containerEl.appendChild(unmutePromptBtn);
        }
        if (gestureListenersAttached) return;
        gestureListenersAttached = true;

        const attemptUnmute = () => {
          if (token !== playTokenRef.current || !document.contains(containerEl)) {
            cleanupGestureListeners(attemptUnmute);
            removeUnmutePrompt();
            return;
          }
          unlockBrowserAudio();
          const volPct = Math.round(volumeRef.current * 100);
          const jw = activeJwRef.current;
          if (jw && typeof jw.setMute === "function") {
            try {
              jw.setMute(false);
              if (typeof jw.setVolume === "function") jw.setVolume(volPct);
              if (typeof jw.play === "function") jw.play(true);
            } catch (e) {}
          }
          const curVid: HTMLVideoElement | null = activeMediaRef.current || containerEl.querySelector("video");
          if (curVid && document.contains(curVid)) {
            applyAudioState(curVid, false, volumeRef.current);
            Promise.resolve(curVid.play())
              .then(() => {
                if (!curVid.muted) {
                  mutedFallbackActive = false;
                  removeUnmutePrompt();
                  cleanupGestureListeners(attemptUnmute);
                }
              })
              .catch(() => {});
          } else if (jw) {
            mutedFallbackActive = false;
            removeUnmutePrompt();
            cleanupGestureListeners(attemptUnmute);
          }
        };

        activeGestureCleanupRef.current = () => cleanupGestureListeners(attemptUnmute);
        document.addEventListener("pointerdown", attemptUnmute, true);
        document.addEventListener("touchstart", attemptUnmute, { capture: true, passive: true });
        document.addEventListener("click", attemptUnmute, true);
        document.addEventListener("keydown", attemptUnmute, true);
        if (unmutePromptBtn) {
          unmutePromptBtn.onclick = (ev) => {
            ev.stopPropagation();
            attemptUnmute();
          };
        }
      };

      const isAutoplayBlockedError = (err: any) => {
        if (!err) return false;
        const name = String(err.name || "");
        const msg = String(err.message || "").toLowerCase();
        return (
          name === "NotAllowedError" ||
          msg.includes("not allowed") ||
          msg.includes("user didn't interact") ||
          msg.includes("autoplay")
        );
      };

      const attachVideoElementListeners = (mediaEl: HTMLVideoElement) => {
        activeMediaRef.current = mediaEl;
        mediaEl.addEventListener("webkitbeginfullscreen", enterMobileLandscape);
        mediaEl.addEventListener("webkitendfullscreen", exitMobileLandscape);
        applyAudioState(mediaEl, false, volumeRef.current);

        const triggerPlay = () => {
          if (token !== playTokenRef.current || !mediaEl || !document.contains(mediaEl)) return;
          if (!mutedFallbackActive) {
            applyAudioState(mediaEl, false, volumeRef.current);
          }
          try {
            const p = mediaEl.play();
            if (p && p.catch) {
              p.catch((err: any) => {
                if (token !== playTokenRef.current || !mediaEl || !document.contains(mediaEl)) return;
                if (!isAutoplayBlockedError(err)) return;
                mutedFallbackActive = true;
                applyAudioState(mediaEl, true, volumeRef.current);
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
          if (token !== playTokenRef.current || mutedFallbackActive) return;
          if (!mediaEl.muted && typeof mediaEl.volume === "number" && mediaEl.volume > 0) {
            volumeRef.current = mediaEl.volume;
            try {
              localStorage.setItem("player_volume", String(mediaEl.volume));
            } catch (e) {}
          }
        });
        mediaEl.addEventListener("loadedmetadata", triggerPlay);
        mediaEl.addEventListener("canplay", triggerPlay);
        mediaEl.addEventListener("play", () => {
          if (token === playTokenRef.current && !mutedFallbackActive) {
            applyAudioState(mediaEl, false, volumeRef.current);
          }
        });

        let stallRecoverTimeout: ReturnType<typeof setTimeout> | null = null;
        mediaEl.addEventListener("playing", () => {
          if (token === playTokenRef.current && !mutedFallbackActive) {
            applyAudioState(mediaEl, false, volumeRef.current);
          }
          if (loadTimeoutRef.current) {
            clearTimeout(loadTimeoutRef.current);
            loadTimeoutRef.current = null;
          }
          if (stallRecoverTimeout) {
            clearTimeout(stallRecoverTimeout);
            stallRecoverTimeout = null;
          }
        });
        mediaEl.addEventListener("waiting", () => {
          if (stallRecoverTimeout) clearTimeout(stallRecoverTimeout);
          stallRecoverTimeout = setTimeout(() => {
            if (token === playTokenRef.current && mediaEl && document.contains(mediaEl)) {
              try {
                Promise.resolve(mediaEl.play()).catch(() => {});
              } catch (e) {}
            }
          }, 4000);
        });
        mediaEl.addEventListener("error", () => {
          if (stallRecoverTimeout) clearTimeout(stallRecoverTimeout);
          if (loadTimeoutRef.current) {
            clearTimeout(loadTimeoutRef.current);
            loadTimeoutRef.current = null;
          }
          setTimeout(handlePortalFailure, 150);
        });

        return triggerPlay;
      };

      const mobile = isMobileDevice();

      const startDashFallback = () => {
        if (token !== playTokenRef.current || !document.contains(containerEl)) return;
        if (activeJwRef.current) {
          try {
            if (typeof activeJwRef.current.stop === "function") activeJwRef.current.stop();
            if (typeof activeJwRef.current.remove === "function") activeJwRef.current.remove();
          } catch (e) {}
          activeJwRef.current = null;
        }
        containerEl.innerHTML = "";
        const mediaEl: HTMLVideoElement = document.createElement("video");
        mediaEl.id = "vjs10-media";
        mediaEl.controls = true;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.muted = false;
        mediaEl.defaultMuted = false;
        mediaEl.volume = volumeRef.current;
        mediaEl.preload = "auto";
        mediaEl.setAttribute("autoplay", "");
        mediaEl.setAttribute("playsinline", "true");
        mediaEl.setAttribute("webkit-playsinline", "true");
        mediaEl.setAttribute("x5-playsinline", "true");
        mediaEl.setAttribute("x5-video-player-type", "h5");
        mediaEl.setAttribute("crossorigin", "anonymous");
        containerEl.appendChild(mediaEl);
        mountWatermark();
        const triggerPlay = attachVideoElementListeners(mediaEl);

        const runDash = (dashjsLib: any) => {
          if (token !== playTokenRef.current || !document.contains(mediaEl) || !dashjsLib) return;
          try {
            const dashPlayer = dashjsLib.MediaPlayer().create();
            activeDashRef.current = dashPlayer;
            dashPlayer.updateSettings({
              debug: { logLevel: 0 },
              streaming: {
                delay: { liveDelay: 4 },
                abr: {
                  autoSwitchBitrate: { video: true, audio: true },
                  initialBitrate: { video: mobile ? 800 : 1600 },
                },
                retryAttempts: { MPD: 1, MediaSegment: 2, InitializationSegment: 1 },
                retryIntervals: { MPD: 350, MediaSegment: 400, InitializationSegment: 350 },
              },
            });

            if (effectiveLicKey) {
              let licenseUrl = effectiveLicKey;
              const isUrl = licenseUrl.startsWith("http://") || licenseUrl.startsWith("https://");
              const isClearType = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || !isUrl;
              const protectionData: Record<string, any> = {};

              if (!isUrl || isClearType) {
                const keyMap = parseClearKeyToKeyMap(licenseUrl);
                if (Object.keys(keyMap).length > 0) {
                  protectionData["org.w3.clearkey"] = { clearkeys: keyMap };
                } else if (isUrl) {
                  if (shouldProxy) licenseUrl = buildProxiedUrl(channel.id, licenseUrl, effectiveHeaders, effectiveUA);
                  const reqHeaders: Record<string, string> = {};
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
                    httpRequestHeaders: reqHeaders,
                  };
                }
              } else if (isUrl) {
                if (shouldProxy) licenseUrl = buildProxiedUrl(channel.id, licenseUrl, effectiveHeaders, effectiveUA);
                const reqHeaders: Record<string, string> = {};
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
                  httpRequestHeaders: reqHeaders,
                };
              }

              if (Object.keys(protectionData).length > 0) {
                dashPlayer.setProtectionData(protectionData);
              }
            }

            if (dashjsLib.MediaPlayer && dashjsLib.MediaPlayer.events && dashjsLib.MediaPlayer.events.ERROR) {
              dashPlayer.on(dashjsLib.MediaPlayer.events.ERROR, () => {
                if (token === playTokenRef.current) {
                  setTimeout(handlePortalFailure, 150);
                }
              });
            }

            dashPlayer.initialize(mediaEl, targetUrl, true);
            triggerPlay();
          } catch (e) {
            setTimeout(handlePortalFailure, 150);
          }
        };

        const winDash = typeof window !== "undefined" ? (window as any).dashjs : null;
        if (winDash) {
          runDash(winDash);
        } else {
          loadDashLib()
            .then(runDash)
            .catch(() => {
              if (token === playTokenRef.current) {
                setTimeout(handlePortalFailure, 150);
              }
            });
        }
      };

      const startMpegtsFallback = () => {
        if (token !== playTokenRef.current || !document.contains(containerEl)) return;
        if (activeJwRef.current) {
          try {
            if (typeof activeJwRef.current.stop === "function") activeJwRef.current.stop();
            if (typeof activeJwRef.current.remove === "function") activeJwRef.current.remove();
          } catch (e) {}
          activeJwRef.current = null;
        }
        containerEl.innerHTML = "";
        const mediaEl: HTMLVideoElement = document.createElement("video");
        mediaEl.id = "vjs10-media";
        mediaEl.controls = true;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.muted = false;
        mediaEl.defaultMuted = false;
        mediaEl.volume = volumeRef.current;
        mediaEl.preload = "auto";
        mediaEl.setAttribute("autoplay", "");
        mediaEl.setAttribute("playsinline", "true");
        mediaEl.setAttribute("webkit-playsinline", "true");
        mediaEl.setAttribute("x5-playsinline", "true");
        mediaEl.setAttribute("x5-video-player-type", "h5");
        mediaEl.setAttribute("crossorigin", "anonymous");
        containerEl.appendChild(mediaEl);
        mountWatermark();
        const triggerPlay = attachVideoElementListeners(mediaEl);

        loadMpegtsLib()
          .then((mpegts) => {
            if (token !== playTokenRef.current || !document.contains(mediaEl)) return;
            if (mpegts && mpegts.isSupported()) {
              const tsPlayer = mpegts.createPlayer(
                { type: "mpegts", isLive: true, url: targetUrl },
                { enableWorker: false, liveBufferLatencyChasing: true }
              );
              activeMpegtsRef.current = tsPlayer;
              tsPlayer.attachMediaElement(mediaEl);
              tsPlayer.on(mpegts.Events.ERROR, () => {
                if (token === playTokenRef.current) {
                  setTimeout(handlePortalFailure, 150);
                }
              });
              tsPlayer.load();
              triggerPlay();
            } else {
              mediaEl.src = targetUrl;
              triggerPlay();
            }
          })
          .catch(() => {
            if (token === playTokenRef.current) {
              setTimeout(handlePortalFailure, 150);
            }
          });
      };

      loadTimeoutRef.current = setTimeout(() => {
        handlePortalFailure();
      }, 11500);

      if (isTsStream) {
        startMpegtsFallback();
      } else {
        const jwMount = document.createElement("div");
        jwMount.id = "jwplayer-mount";
        containerEl.appendChild(jwMount);
        mountWatermark();

        let triedDashFallback = false;
        let triedMpegtsFallback = false;

        loadJwPlayerLib()
          .then((jwFactory) => {
            if (token !== playTokenRef.current || !document.contains(jwMount)) return;

            const jwSource: Record<string, any> = {
              file: targetUrl,
              type: isMpd ? "dash" : "hls",
            };

            if (isMpd && effectiveLicKey) {
              const licenseUrl = effectiveLicKey;
              const isUrl = licenseUrl.startsWith("http://") || licenseUrl.startsWith("https://");
              const isClearType = licType.includes("clearkey") || licType.includes("org.w3.clearkey") || !isUrl;
              if (!isUrl || isClearType) {
                const pairs = parseClearKeyHexPairs(licenseUrl);
                if (pairs.length > 0) {
                  jwSource.drm = { clearkey: { keyId: pairs[0].keyId, key: pairs[0].key } };
                } else if (isUrl) {
                  const licTarget = shouldProxy ? buildProxiedUrl(channel.id, licenseUrl, effectiveHeaders, effectiveUA) : licenseUrl;
                  jwSource.drm = { clearkey: { url: licTarget } };
                }
              } else if (isUrl) {
                const licTarget = shouldProxy ? buildProxiedUrl(channel.id, licenseUrl, effectiveHeaders, effectiveUA) : licenseUrl;
                jwSource.drm = { widevine: { url: licTarget } };
              }
            }

            const player = jwFactory("jwplayer-mount");
            activeJwRef.current = player;
            let bufferRecoveryTimer: ReturnType<typeof setTimeout> | null = null;

            const shareLink = `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(channel.id)}`;
            player.setup({
              playlist: [
                {
                  title: channel.name || "Live TV",
                  description: (channel.category || channel.cat) ? `${channel.category || channel.cat} • Live Broadcast` : "Live Broadcast",
                  image: channel.logo || DEFAULT_LOGO,
                  sources: [jwSource],
                },
              ],
              width: "100%",
              height: "100%",
              autostart: true,
              mute: false,
              volume: Math.round(volumeRef.current * 100),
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
                sites: ["facebook", "twitter", "email", "reddit"],
              },
              allowFullscreen: true,
              stretching: "uniform",
            });

            const syncInnerVideoEl = () => {
              const vid = containerEl.querySelector("video");
              if (!vid) return null;
              activeMediaRef.current = vid;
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
              if (token !== playTokenRef.current) {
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
                player.setVolume(Math.round(volumeRef.current * 100));
                player.play(true);
              } catch (e) {}
            });

            player.on("autostartNotAllowed", () => {
              if (token !== playTokenRef.current) return;
              mutedFallbackActive = true;
              try {
                player.setMute(true);
                player.play(true);
              } catch (e) {}
              registerUnmuteOnGesture();
            });

            player.on("firstFrame", () => {
              if (token !== playTokenRef.current) return;
              if (loadTimeoutRef.current) {
                clearTimeout(loadTimeoutRef.current);
                loadTimeoutRef.current = null;
              }
              if (bufferRecoveryTimer) {
                clearTimeout(bufferRecoveryTimer);
                bufferRecoveryTimer = null;
              }
              syncInnerVideoEl();
              if (!mutedFallbackActive) {
                try {
                  player.setMute(false);
                  player.setVolume(Math.round(volumeRef.current * 100));
                } catch (e) {}
              }
            });

            player.on("play", () => {
              if (token !== playTokenRef.current) return;
              if (loadTimeoutRef.current) {
                clearTimeout(loadTimeoutRef.current);
                loadTimeoutRef.current = null;
              }
              if (bufferRecoveryTimer) {
                clearTimeout(bufferRecoveryTimer);
                bufferRecoveryTimer = null;
              }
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
                if (token === playTokenRef.current && activeJwRef.current === player) {
                  try { player.play(true); } catch (e) {}
                }
              }, 4500);
            });

            player.on("volume", (ev: any) => {
              if (token !== playTokenRef.current || mutedFallbackActive) return;
              if (ev && typeof ev.volume === "number" && ev.volume > 0) {
                volumeRef.current = Math.min(1, ev.volume / 100);
                try {
                  localStorage.setItem("player_volume", String(volumeRef.current));
                } catch (e) {}
              }
            });

            player.on("mute", (ev: any) => {
              if (token !== playTokenRef.current) return;
              if (ev && !ev.mute && mutedFallbackActive) {
                mutedFallbackActive = false;
                removeUnmutePrompt();
              }
            });

            player.on("fullscreen", (ev: any) => {
              if (ev && ev.fullscreen) enterMobileLandscape();
              else exitMobileLandscape();
            });

            const onJwError = () => {
              if (token !== playTokenRef.current) return;
              if (bufferRecoveryTimer) {
                clearTimeout(bufferRecoveryTimer);
                bufferRecoveryTimer = null;
              }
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
              if (loadTimeoutRef.current) {
                clearTimeout(loadTimeoutRef.current);
                loadTimeoutRef.current = null;
              }
              setTimeout(handlePortalFailure, 150);
            };

            player.on("error", onJwError);
            player.on("setupError", onJwError);
          })
          .catch(() => {
            if (token !== playTokenRef.current) return;
            if (isMpd && !triedDashFallback) {
              triedDashFallback = true;
              startDashFallback();
              return;
            }
            setTimeout(handlePortalFailure, 150);
          });
      }
    },
    [destroyPlayer, unlockBrowserAudio, enterMobileLandscape, exitMobileLandscape, isAkashgo, isAyna, siteSettings.logo_url, siteSettings.watermark_url, isMobileDevice, loadJwPlayerLib, loadDashLib, loadMpegtsLib]
  );

  useEffect(() => {
    const parseM3uPlaylist = (txt: string): Channel[] => {
      const list: Channel[] = [];
      let currentInfo: { id: string; hasAsciiSlug: boolean; name: string; logo: string; cat: string } | null = null;
      let annotations: string[] = [];

      const preprocessed = txt
        .replace(/\r/g, "")
        .replace(/(#(?:EXTINF|KODIPROP|EXTVLCOPT|EXTHTTP|EXTM3U))/gi, "\n$1")
        .replace(/(#EXTVLCOPT:[^=\n]+=\s*https?:\/\/[^\s#]+?)(https?:\/\/)/gi, "$1\n$2")
        .replace(/(#EXTHTTP:\{.*?\}\s*)(https?:\/\/)/gi, "$1\n$2")
        .replace(/\n\s*\n/g, "\n");

      for (let line of preprocessed.split(/\r?\n/)) {
        line = line.trim();
        if (!line) continue;

        if (line.startsWith("#EXTINF")) {
          const commaIdx = line.lastIndexOf(",");
          const name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "channel";
          if (name.toLowerCase().includes("welcome to playz tv")) {
            currentInfo = null;
            annotations = [];
            continue;
          }
          const logo = (line.match(/tvg-logo=["'](.*?)["']/) || line.match(/logo=["'](.*?)["']/) || [])[1] || DEFAULT_LOGO;
          const cat = (line.match(/group-title=["'](.*?)["']/) || [])[1] || "Others";
          if (cat.toLowerCase().includes("not playing")) {
            currentInfo = null;
            annotations = [];
            continue;
          }
          const rawSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
          currentInfo = { id: rawSlug || `ch-${list.length + 1}`, hasAsciiSlug: !!rawSlug, name, logo, cat };
          annotations = [];
        } else if (line.startsWith("#")) {
          if (currentInfo) annotations.push(line);
        } else if (line.toLowerCase().startsWith("http") && currentInfo) {
          const lowerLine = line.toLowerCase();
          if (lowerLine.includes("biostartvworld") || lowerLine.includes("biostartvworld.pages.dev")) {
            currentInfo = null;
            annotations = [];
            continue;
          }

          let license_key = "";
          let license_type = "";
          let user_agent = "";
          let headers: Record<string, string> = {};

          for (const ann of annotations) {
            const lowerAnn = ann.toLowerCase();
            if (lowerAnn.includes("license_key=")) {
              license_key = ann.substring(ann.indexOf("=") + 1).trim();
            } else if (lowerAnn.includes("license_type=")) {
              license_type = ann.substring(ann.indexOf("=") + 1).trim();
            } else if (lowerAnn.startsWith("#extvlcopt:http-user-agent=")) {
              user_agent = ann.substring(ann.indexOf("=") + 1).trim();
            } else if (lowerAnn.startsWith("#extvlcopt:http-referrer=") || lowerAnn.startsWith("#extvlcopt:http-referer=")) {
              headers["Referer"] = ann.substring(ann.indexOf("=") + 1).trim();
            } else if (lowerAnn.startsWith("#extvlcopt:http-origin=")) {
              headers["Origin"] = ann.substring(ann.indexOf("=") + 1).trim();
            } else if (lowerAnn.startsWith("#exthttp:")) {
              try {
                const parsed = JSON.parse(ann.substring(ann.indexOf(":") + 1).trim());
                headers = { ...headers, ...parsed };
              } catch {}
            }
          }

          let cleanLicenseKey = license_key;
          const licenseHeaders: Record<string, string> = {};
          if (license_key.includes("|")) {
            const parts = license_key.split("|");
            cleanLicenseKey = parts[0].trim();
            for (let i = 1; i < parts.length; i++) {
              const chunk = parts[i].trim();
              if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
              for (const pair of chunk.split("&")) {
                const eqIdx = pair.indexOf("=");
                if (eqIdx !== -1) {
                  const k = pair.substring(0, eqIdx).trim();
                  const v = pair.substring(eqIdx + 1).trim();
                  try { licenseHeaders[decodeURIComponent(k)] = decodeURIComponent(v); } catch { licenseHeaders[k] = v; }
                }
              }
            }
          }

          let cleanStreamLine = line;
          const streamHeaders: Record<string, string> = {};
          if (line.includes("|")) {
            const parts = line.split("|");
            let baseUrl = parts[0].trim();
            const queryParams: string[] = [];
            for (let i = 1; i < parts.length; i++) {
              const chunk = parts[i].trim();
              if (!chunk || chunk.startsWith("R{") || chunk === "R") continue;
              for (const pair of chunk.split("&")) {
                const eqIdx = pair.indexOf("=");
                if (eqIdx !== -1) {
                  const k = pair.substring(0, eqIdx).trim();
                  const v = pair.substring(eqIdx + 1).trim();
                  const kLower = k.toLowerCase();
                  if (kLower === "user-agent") {
                    try { user_agent = decodeURIComponent(v); } catch { user_agent = v; }
                  } else if (["referer", "origin", "cookie", "authorization", "content-type", "accept"].includes(kLower)) {
                    try { streamHeaders[decodeURIComponent(k)] = decodeURIComponent(v); } catch { streamHeaders[k] = v; }
                  } else {
                    queryParams.push(`${k}=${v}`);
                  }
                }
              }
            }
            if (queryParams.length > 0) {
              baseUrl += (baseUrl.includes("?") ? "&" : "?") + queryParams.join("&");
            }
            cleanStreamLine = baseUrl;
          }

          const mergedHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(headers)) mergedHeaders[k.toLowerCase()] = v;
          for (const [k, v] of Object.entries(licenseHeaders)) mergedHeaders[k.toLowerCase()] = v;
          for (const [k, v] of Object.entries(streamHeaders)) mergedHeaders[k.toLowerCase()] = v;
          const finalHeaders = Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined;

          const trackDetail: TrackDetail = {
            url: cleanStreamLine,
            ...(finalHeaders ? { headers: finalHeaders } : {}),
            ...(user_agent ? { user_agent } : {}),
            ...(cleanLicenseKey ? { license_key: cleanLicenseKey } : {}),
            ...(license_type ? { license_type } : {}),
          };

          const cleanName = currentInfo.name.toLowerCase().trim();
          const existing = list.find(
            (x) =>
              (x.name && cleanName && x.name.toLowerCase().trim() === cleanName) ||
              (currentInfo!.hasAsciiSlug && x.id === currentInfo!.id)
          );
          if (existing) {
            if (!existing.tracks) existing.tracks = [existing.stream || existing.stream_url || ""];
            if (!existing.track_details) {
              existing.track_details = existing.tracks.map((t) => ({
                url: t,
                headers: existing.headers,
                user_agent: existing.user_agent,
                license_key: existing.license_key,
                license_type: existing.license_type,
              }));
            }
            if (!existing.tracks.includes(cleanStreamLine)) {
              existing.tracks.push(cleanStreamLine);
              existing.track_details.push(trackDetail);
            }
          } else {
            let finalId = currentInfo.id;
            let dupCounter = 1;
            while (list.some((x) => x.id === finalId)) {
              finalId = `${currentInfo.id}-${dupCounter++}`;
            }
            list.push({
              id: finalId,
              name: currentInfo.name,
              logo: currentInfo.logo,
              cat: currentInfo.cat,
              category: currentInfo.cat,
              stream: cleanStreamLine,
              stream_url: cleanStreamLine,
              tracks: [cleanStreamLine],
              track_details: [trackDetail],
              license_key: cleanLicenseKey || undefined,
              license_type: license_type || undefined,
              user_agent: user_agent || undefined,
              headers: finalHeaders,
              annotations,
            });
          }
          currentInfo = null;
          annotations = [];
        }
      }
      const normalizeBackupKey = (name: string) => {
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
      };

      const groups = new Map<string, Channel[]>();
      for (const ch of list) {
        const key = normalizeBackupKey(ch.name);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(ch);
      }
      for (const ch of list) {
        const key = normalizeBackupKey(ch.name);
        if (!key) continue;
        const peers = groups.get(key);
        if (!peers || peers.length <= 1) continue;
        if (!ch.tracks) ch.tracks = [ch.stream || ch.stream_url || ""];
        if (!ch.track_details) {
          ch.track_details = ch.tracks.map((t) => ({
            url: t,
            headers: ch.headers,
            user_agent: ch.user_agent,
            license_key: ch.license_key,
            license_type: ch.license_type,
          }));
        }
        for (const peer of peers) {
          if (peer === ch) continue;
          const pTracks = peer.tracks && peer.tracks.length ? peer.tracks : [peer.stream || peer.stream_url || ""];
          const pDetails =
            peer.track_details && peer.track_details.length === pTracks.length
              ? peer.track_details
              : pTracks.map((t) => ({ url: t, headers: peer.headers, user_agent: peer.user_agent, license_key: peer.license_key, license_type: peer.license_type }));
          for (let i = 0; i < pTracks.length; i++) {
            const t = pTracks[i];
            if (t && !ch.tracks.includes(t)) {
              ch.tracks.push(t);
              ch.track_details.push(pDetails[i] || { url: t });
            }
          }
        }
      }
      return list;
    };

    const loadData = async () => {
      try {
        const settingsUrl = `/api/site-settings?type=${portalType}`;
        const m3uUrl = isAkashgo ? "/akashgo.m3u" : isAyna ? "/aynaott.m3u" : "/biostartvworld.m3u";
        const channelsUrl = `/api/channels-list?type=${portalType}`;

        const [settingsRes, m3uRes] = await Promise.all([
          fetch(settingsUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(m3uUrl, { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")).catch(() => ""),
        ]);

        if (settingsRes) {
          setSiteSettings(settingsRes);
          if (settingsRes.site_name) document.title = settingsRes.site_name;
        }

        let merged: Channel[] = m3uRes && m3uRes.includes("#EXTINF") ? parseM3uPlaylist(m3uRes) : [];

        if (!merged.length) {
          const channelsRes = await fetch(channelsUrl).then((r) => (r.ok ? r.json() : [])).catch(() => []);
          const rawChannelList: Channel[] = Array.isArray(channelsRes) ? channelsRes : [];
          const seenMap = new Map<string, Channel>();
          for (const ch of rawChannelList) {
            const stream = ch.stream || ch.stream_url;
            if (!stream) continue;
            const normName = (ch.name ? ch.name.trim().toLowerCase().replace(/\s+/g, " ") : "") || (ch.id ? String(ch.id).toLowerCase() : "") || stream.toLowerCase();
            if (!normName) continue;

            const chTracks = ch.tracks && ch.tracks.length ? ch.tracks : [stream];
            const chDetails: TrackDetail[] =
              ch.track_details && Array.isArray(ch.track_details) && ch.track_details.length === chTracks.length
                ? ch.track_details
                : chTracks.map((t) => ({ url: t, headers: ch.headers, user_agent: ch.user_agent, license_key: ch.license_key, license_type: ch.license_type }));

            if (seenMap.has(normName)) {
              const existing = seenMap.get(normName)!;
              if (!existing.tracks) existing.tracks = [existing.stream || existing.stream_url || ""];
              if (!existing.track_details) {
                existing.track_details = existing.tracks.map((t) => ({
                  url: t,
                  headers: existing.headers,
                  user_agent: existing.user_agent,
                  license_key: existing.license_key,
                  license_type: existing.license_type,
                }));
              }
              for (let i = 0; i < chTracks.length; i++) {
                const t = chTracks[i];
                if (t && !existing.tracks.includes(t)) {
                  existing.tracks.push(t);
                  existing.track_details.push(chDetails[i] || { url: t });
                }
              }
            } else {
              const copy = { ...ch };
              const dedupTracks: string[] = [];
              const dedupDetails: TrackDetail[] = [];
              for (let i = 0; i < chTracks.length; i++) {
                const t = chTracks[i];
                if (t && !dedupTracks.includes(t)) {
                  dedupTracks.push(t);
                  dedupDetails.push(chDetails[i] || { url: t });
                }
              }
              copy.tracks = dedupTracks;
              copy.track_details = dedupDetails;
              seenMap.set(normName, copy);
              merged.push(copy);
            }
          }
        }
        setChannels(merged);

        const rawCats = merged.map((c) => c.category || c.cat || "Others");
        setCategories(["All", ...Array.from(new Set(rawCats))]);

        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const cid = params.get("id");
          if (cid) {
            const cleanId = cid.replace(/\.m3u8$/i, "");
            const found = merged.find((c) => c.id === cleanId || c.id === cid);
            if (found) {
              document.body.classList.add("direct-link-mode");
              handlePlayChannel(found);
            }
          }
        }
      } catch (e) {}
    };

    try {
      const savedVol = localStorage.getItem("player_volume");
      const parsedVol = savedVol !== null ? parseFloat(savedVol) : 1;
      if (!Number.isNaN(parsedVol) && parsedVol > 0) {
        volumeRef.current = Math.min(1, parsedVol);
      }
    } catch (e) {}

    loadData();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA" || (document.activeElement as HTMLElement).isContentEditable)) {
        return;
      }
      const key = e.key.toLowerCase();
      const jw = activeJwRef.current;
      const media = activeMediaRef.current;
      if (!jw && !media) return;

      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        if (jw && typeof jw.getState === "function") {
          const st = jw.getState();
          if (st === "playing" || st === "buffering") jw.pause();
          else jw.play(true);
        } else if (media) {
          if (media.paused) Promise.resolve(media.play()).catch(() => {});
          else media.pause();
        }
      } else if (key === "m") {
        e.preventDefault();
        if (jw && typeof jw.getMute === "function") {
          jw.setMute(!jw.getMute());
        } else if (media) {
          applyAudioState(media, !media.muted, media.volume ?? volumeRef.current);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const curVol = jw && typeof jw.getVolume === "function" ? jw.getVolume() / 100 : (media ? (media.volume ?? 1) : 1);
        const nextVol = Math.min(1, curVol + 0.1);
        volumeRef.current = nextVol;
        if (jw && typeof jw.setVolume === "function") {
          jw.setMute(false);
          jw.setVolume(Math.round(nextVol * 100));
        }
        if (media) applyAudioState(media, false, nextVol);
        try { localStorage.setItem("player_volume", String(nextVol)); } catch (e) {}
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const curVol = jw && typeof jw.getVolume === "function" ? jw.getVolume() / 100 : (media ? (media.volume ?? 1) : 1);
        const nextVol = Math.max(0, curVol - 0.1);
        volumeRef.current = nextVol;
        if (jw && typeof jw.setVolume === "function") {
          jw.setVolume(Math.round(nextVol * 100));
          if (nextVol === 0) jw.setMute(true);
        }
        if (media) applyAudioState(media, nextVol === 0, nextVol);
        try { localStorage.setItem("player_volume", String(nextVol)); } catch (e) {}
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (jw && typeof jw.getPosition === "function") {
          jw.seek(Math.max(0, (jw.getPosition() || 0) - 10));
        } else if (media) {
          media.currentTime = Math.max(0, (media.currentTime || 0) - 10);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (jw && typeof jw.getPosition === "function") {
          jw.seek((jw.getPosition() || 0) + 10);
        } else if (media) {
          media.currentTime = (media.currentTime || 0) + 10;
        }
      } else if (key === "f") {
        e.preventDefault();
        if (jw && typeof jw.setFullscreen === "function" && typeof jw.getFullscreen === "function") {
          jw.setFullscreen(!jw.getFullscreen());
        } else {
          const wrapEl: any = videoWrapRef.current;
          const fsActive = !!(document.fullscreenElement || (document as any).webkitFullscreenElement || (document as any).mozFullScreenElement);
          if (!fsActive && wrapEl) {
            if (wrapEl.requestFullscreen) wrapEl.requestFullscreen().catch(() => {});
            else if (wrapEl.webkitRequestFullscreen) wrapEl.webkitRequestFullscreen();
          } else if (fsActive) {
            if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
            else if ((document as any).webkitExitFullscreen) (document as any).webkitExitFullscreen();
          }
        }
      }
    };

    const handleFullscreenChange = () => {
      const isFs = !!(document.fullscreenElement || (document as any).webkitFullscreenElement || (document as any).mozFullScreenElement);
      if (isFs) enterMobileLandscape();
      else exitMobileLandscape();
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      destroyPlayer();
    };
  }, [portalType, handlePlayChannel, destroyPlayer, enterMobileLandscape, exitMobileLandscape]);

  const handleBack = () => {
    destroyPlayer();
    setCurrentChannel(null);
    document.body.classList.remove("channel-active-mode", "fullscreen-mode", "direct-link-mode");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("id");
      window.history.pushState({}, "", url.pathname);
    }
  };

  const handleShare = () => {
    if (!currentChannel) return;
    const link = `${window.location.origin}${window.location.pathname}?id=${currentChannel.id}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const filteredChannels = channels.filter((c) => {
    const matchesCategory = activeCategory === "All" || (c.category || c.cat) === activeCategory;
    const matchesSearch = !searchQuery || c.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className={isAkashgo ? "akashgo-theme" : isAyna ? "ayna-theme" : ""}>
      <header>
        <div className="header-left">
          <button
            type="button"
            className="headerBtn"
            id="backBtn"
            aria-label="Back to Channels"
            title="Back to Channels"
            style={{ display: currentChannel ? "inline-flex" : "none" }}
            onClick={handleBack}
          >
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
            </svg>
          </button>
        </div>

        <div className="header-center">
          <div className="title">
            <img
              src={siteSettings.logo_url || DEFAULT_LOGO}
              alt={siteSettings.site_name}
              onError={(e) => {
                (e.target as HTMLImageElement).src = DEFAULT_LOGO;
              }}
            />
            {!isAkashgo && <span>{siteSettings.site_name}</span>}
          </div>
        </div>

        <div className="header-right">
          <button
            type="button"
            className="headerBtn"
            id="searchBtn"
            aria-label="Search Channels"
            title="Search Channels"
            onClick={() => {
              setIsSearchOpen(!isSearchOpen);
              setTimeout(() => searchInputRef.current?.focus(), 100);
            }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
            </svg>
          </button>
        </div>
      </header>

      <div id="searchBox" style={{ display: isSearchOpen ? "block" : "none" }}>
        <input
          ref={searchInputRef}
          type="search"
          id="searchInput"
          placeholder="Search for a channel..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <main id="main">
        <div id="left" style={{ display: currentChannel ? "flex" : "none" }}>
          <div id="videoWrap" ref={videoWrapRef}>
            <div id="video" ref={videoContainerRef} />
          </div>

          <div id="currentInfo">
            <img
              id="currentLogo"
              src={currentChannel?.logo || DEFAULT_LOGO}
              alt={currentChannel?.name || "Channel Logo"}
              onError={(e) => {
                (e.target as HTMLImageElement).src = DEFAULT_LOGO;
              }}
            />
            <div className="current-details">
              <div className="current-name-container">
                <span id="currentName">{currentChannel?.name}</span>
              </div>
              <div className="current-meta">
                <span className="current-badge">
                  <span className="pulse-dot" />
                  LIVE
                </span>
              </div>
            </div>
            <div className="current-controls">
              <button
                type="button"
                id="currentShareBtn"
                className={`current-share-btn ${copiedLink ? "copied" : ""}`}
                onClick={handleShare}
                title="Copy Channel Link"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                  <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div id="right">
          <div id="category">
            {categories.map((cat) => (
              <button
                type="button"
                key={cat}
                className={`catBtn ${activeCategory === cat ? "active" : ""}`}
                onClick={() => setActiveCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div id="list">
            {filteredChannels.length === 0 ? (
              <p style={{ gridColumn: "1 / -1", textAlign: "center", color: "#dc2626", padding: "25px 0", fontWeight: 600 }}>
                No channels found.
              </p>
            ) : (
              filteredChannels.map((c) => {
                const isActive = currentChannel?.id === c.id;
                return (
                  <div
                    key={c.id}
                    className={`channelItem ${isActive ? "active" : ""}`}
                    onClick={() => handlePlayChannel(c)}
                  >
                    {isAkashgo && <span className="akash-crown">👑</span>}
                    <div className="channel-logo-wrap">
                      <img
                        src={c.logo || DEFAULT_LOGO}
                        alt={c.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = DEFAULT_LOGO;
                        }}
                      />
                    </div>
                    <div className="channel-name-wrap">
                      <span className="channel-name-tag" title={c.name}>
                        {c.name}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      <a
        href={siteSettings.telegram_url || "https://t.me/biostartvworld24"}
        target="_blank"
        rel="noopener noreferrer"
        id="telegramBtn"
        aria-label="Telegram"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff">
          <path d="M9.04 15.84 8.7 19.6c.49 0 .7-.21.96-.46l2.3-2.2 4.77 3.49c.87.48 1.49.23 1.7-.8l3.08-14.44h0c.26-1.22-.44-1.7-1.28-1.39L1.62 9.2c-1.18.46-1.16 1.12-.2 1.42l4.7 1.47L17.4 5.9c.55-.36 1.06-.16.64.2" />
        </svg>
      </a>

      <footer id="footer">
        <div className="footer-content">
          <div className="footer-links">
            <span>Developer: MD. Shinha Sarder</span>
            <span>© {siteSettings.site_name}. All Rights Reserved 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
