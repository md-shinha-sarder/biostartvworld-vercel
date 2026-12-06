import { onRequest as runSportsLive } from "./sports-live.m3u.js";
import { onRequest as runToffee } from "./toffee.m3u.js";
import { onRequest as runAkashgo } from "./akashgo.m3u.js";
import { onRequest as runAynaott } from "./aynaott.m3u.js";

export async function onRequest(context) {
    if (context.request.method === "OPTIONS") {
        return new Response(null, {
            status: 204,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS, POST, PUT",
                "Access-Control-Allow-Headers": "*"
            }
        });
    }
    const reqUrl = new URL(context.request.url);

    const encodeBase64 = str => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decodeBase64 = str => {
        let text = str.replace(/-/g, '+').replace(/_/g, '/');
        const pad = text.length % 4;
        if (pad) text += '='.repeat(4 - pad);
        try { return decodeURIComponent(escape(atob(text))); } catch (e) { try { return atob(text); } catch (e2) { return null; } }
    };

    const preprocessM3u = m3u => {
        if (!m3u) return "";
        let res = m3u.replace(/\r/g, "");
        res = res.replace(/(#(?:EXTINF|KODIPROP|EXTVLCOPT|EXTHTTP|EXTM3U))/gi, "\n$1");
        res = res.replace(/(#EXTVLCOPT:[^=\n]+=\s*https?:\/\/[^\s#]+?)(https?:\/\/)/gi, "$1\n$2");
        res = res.replace(/(#EXTHTTP:\{.*?\}\s*)(https?:\/\/)/gi, "$1\n$2");
        res = res.replace(/(,[^\r\n]+?)(https?:\/\/)/gi, "$1\n$2");
        res = res.replace(/\n\s*\n/g, "\n");
        return res;
    };

    const playTarget = reqUrl.searchParams.get('c');
    const extension = reqUrl.searchParams.get('ext') || '';

    if (playTarget) {
        try {
            const realUrl = decodeBase64(playTarget);
            if (!realUrl) return new Response("Invalid link format", { status: 400 });

            const streamResponse = await fetch(realUrl, {
                headers: {
                    "User-Agent": "VLC/3.0.16 LibVLC/3.0.16",
                    "Accept": "*/*",
                    "Referer": new URL(realUrl).origin
                },
                signal: AbortSignal.timeout(12000)
            });

            if (!streamResponse.ok) {
                return Response.redirect(realUrl, 302);
            }

            const contentType = streamResponse.headers.get("content-type") || "";
            const isM3u8 = contentType.toLowerCase().includes("mpegurl") || realUrl.includes(".m3u8") || extension === '.m3u8';

            if (isM3u8) {
                const m3u8Content = await streamResponse.text();
                const finalUrl = streamResponse.url || realUrl;
                const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf('/') + 1);
                const finalOrigin = new URL(finalUrl).origin;

                const fixedM3u8 = m3u8Content.split('\n').map(line => {
                    let trimmed = line.trim();
                    if (!trimmed) return line;

                    if (trimmed.startsWith('#')) {
                        return trimmed.replace(/URI="([^"]+)"/g, (_match, p1) => {
                            let absUrl = p1.startsWith('http') ? p1 : (p1.startsWith('/') ? finalOrigin + p1 : baseUrl + p1);
                            return `URI="${reqUrl.origin}${reqUrl.pathname}?c=${encodeBase64(absUrl)}&ext=.key"`;
                        });
                    } else {
                        let absUrl = trimmed.startsWith('http') ? trimmed : (trimmed.startsWith('/') ? finalOrigin + trimmed : baseUrl + trimmed);
                        let ext = absUrl.includes('.m3u8') ? '.m3u8' : '.ts';
                        return `${reqUrl.origin}${reqUrl.pathname}?c=${encodeBase64(absUrl)}&ext=${ext}`;
                    }
                }).join('\n');

                return new Response(fixedM3u8, {
                    headers: {
                        "Content-Type": "application/vnd.apple.mpegurl",
                        "Access-Control-Allow-Origin": "*",
                        "Cache-Control": "no-store"
                    }
                });
            } else {
                return new Response(streamResponse.body, {
                    headers: {
                        "Content-Type": contentType || "video/MP2T",
                        "Access-Control-Allow-Origin": "*",
                        "Cache-Control": "public, max-age=3600"
                    }
                });
            }
        } catch (error) {
            try {
                const realUrl = decodeBase64(playTarget);
                if (realUrl && /^https?:\/\//i.test(realUrl)) {
                    return Response.redirect(realUrl, 302);
                }
            } catch (e) {}
            return new Response(`Proxy Error: ${error.message}`, { status: 500 });
        }
    }

    const defaultUrls = [
        "local:///sports-live.m3u",
        "local:///toffee.m3u",
        "local:///akashgo.m3u",
        "local:///aynaott.m3u",
        "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/refs/heads/main/IPTV-Playlist.m3u",
        "https://raw.githubusercontent.com/sm-monirulislam/SM-IPTV/refs/heads/main/Combined_Live_TV.m3u",
        "https://raw.githubusercontent.com/abusaeeidx/CricHd-playlists-Auto-Update-permanent/refs/heads/main/ALL.m3u"
    ];
    const customUrls = Array.isArray(context.env?.CUSTOM_URLS) && context.env.CUSTOM_URLS.length > 0 ? context.env.CUSTOM_URLS : [];
    const urls = [...new Set([...defaultUrls, ...customUrls])];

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
    const formatExtinfLine = (line) => {
        if (!line.startsWith("#EXTINF")) return line;
        const commaIdx = line.lastIndexOf(",");
        let name = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "channel";
        let rest = commaIdx !== -1 ? line.substring(0, commaIdx) : line;

        name = formatTitleCase(name);

        const groupTitleMatch = rest.match(/group-title=["']([^"']+)["']/i);
        if (groupTitleMatch) {
            const originalGroup = groupTitleMatch[1];
            const formattedGroup = formatTitleCase(originalGroup);
            rest = rest.replace(/group-title=["']([^"']+)["']/i, `group-title="${formattedGroup}"`);
        } else {
            rest = rest + ` group-title="Live"`;
        }

        return `${rest},${name}`;
    };

    const siblingRunners = {
        "/sports-live.m3u": runSportsLive,
        "/toffee.m3u": runToffee,
        "/akashgo.m3u": runAkashgo,
        "/aynaott.m3u": runAynaott
    };

    const fetchSource = async (url) => {
        if (url.startsWith("local:///") || (url.includes("biostartvworld.pages.dev/") && url.endsWith(".m3u"))) {
            const localPath = url.startsWith("local:///")
                ? "/" + url.slice("local:///".length)
                : new URL(url).pathname;
            if (typeof context.fetchLocal === "function") {
                const res = await context.fetchLocal(localPath);
                if (res) return { text: await res.text(), lastModified: res.headers.get("Last-Modified") };
            }
            const runner = siblingRunners[localPath];
            if (typeof runner === "function") {
                try {
                    const subRes = await runner({
                        request: new Request(`${reqUrl.origin}${localPath}`, { method: "GET", headers: { "User-Agent": "BiostarTVWorker/1.0" } }),
                        env: { ...context.env, CUSTOM_URLS: [] }
                    });
                    if (subRes && subRes.ok) {
                        return { text: await subRes.text(), lastModified: subRes.headers.get("Last-Modified") };
                    }
                } catch (e) {}
            }
            const targetUrl = `${reqUrl.origin}${localPath}`;
            const res = await fetch(targetUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
            if (!res.ok) return null;
            return { text: await res.text(), lastModified: res.headers.get("Last-Modified") };
        }
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) return null;
        return { text: await res.text(), lastModified: res.headers.get("Last-Modified") };
    };

    const results = await Promise.allSettled(urls.map(u => fetchSource(u)));
    const fetchedChannels = [];
    const seenUrls = new Set();
    let latestUpdate = 0;

    for (const r of results) {
        if (r.status !== "fulfilled" || !r.value || !r.value.text) continue;
        if (r.value.lastModified) {
            const ft = new Date(r.value.lastModified).getTime();
            if (!Number.isNaN(ft) && ft > latestUpdate) latestUpdate = ft;
        }
        const trimmedText = r.value.text.trim();

        if (trimmedText.startsWith("[") && trimmedText.endsWith("]")) {
            try {
                const jsonArr = JSON.parse(trimmedText);
                for (const item of jsonArr) {
                    const name = item.name || "channel";
                    const link = item.link || item.stream || item.stream_url;
                    if (!link) continue;
                    const lowerLink = link.toLowerCase();
                    if (lowerLink.includes("biostartvworld") || lowerLink.includes("biostartvworld.pages.dev")) continue;

                    const category = item.category || item.cat || "LIVE";
                    const logo = item.logo || `${reqUrl.origin}/public/images/logo.png`;
                    const cookie = item.cookie;
                    const ua = item.user_agent;
                    const normLink = link.trim().toLowerCase();

                    if (!seenUrls.has(normLink)) {
                        seenUrls.add(normLink);
                        const annotations = [];
                        if (ua) annotations.push(`#EXTVLCOPT:http-user-agent=${ua}`);
                        if (cookie) annotations.push(`#EXTHTTP:{"Cookie":"${cookie}"}`);
                        const titleCaseName = formatTitleCase(name);
                        const extinfLine = `#EXTINF:-1 tvg-logo="${logo}" group-title="${formatTitleCase(category)}",${titleCaseName}`;
                        fetchedChannels.push([extinfLine, ...annotations, link].join("\n"));
                    }
                }
            } catch (jsonErr) {}
            continue;
        }

        let extinf = "";
        let annotations = [];
        for (let line of preprocessM3u(trimmedText).split('\n')) {
            line = line.trim();
            if (!line) continue;
            if (line.startsWith("#EXTINF")) {
                extinf = line;
                annotations = [];
            } else if (line.startsWith("#")) {
                if (extinf) annotations.push(line);
            } else if (extinf) {
                const originalLink = line;
                const normLink = originalLink.trim().toLowerCase();
                const lowerLink = originalLink.toLowerCase();
                const lowerExtinf = extinf.toLowerCase();
                if (lowerLink.includes("biostartvworld") || lowerLink.includes("biostartvworld.pages.dev") || lowerExtinf.includes('group-title="not playing"') || lowerExtinf.includes("welcome to playz tv") || lowerLink.includes("playztv.pages.dev/promo")) {
                    extinf = "";
                    annotations = [];
                    continue;
                }
                if (!seenUrls.has(normLink)) {
                    seenUrls.add(normLink);
                    fetchedChannels.push([formatExtinfLine(extinf), ...annotations, originalLink].join("\n"));
                }
                extinf = "";
                annotations = [];
            }
        }
    }

    const uniqueChannels = [...new Set(fetchedChannels)];
    let newCount = 0;
    let deletedCount = 0;
    let updatedCount = 0;
    let oldChannelsData = "[]";
    let hasKV = false;
    let updateCount = 0;

    try {
        if (context.env?.KV) {
            hasKV = true;
            oldChannelsData = await context.env.KV.get("biostartvworld_channels_list") || "[]";
            updateCount = parseInt(await context.env.KV.get("biostartvworld_update_count") || "0");
        }
    } catch (e) {}

    const oldChannels = JSON.parse(oldChannelsData);
    const getUrl = ch => ch.split('\n').pop()?.trim() || "";
    const getName = ch => ch.split('\n')[0]?.split(',')[1]?.trim() || "";

    const oldMap = new Map();
    oldChannels.forEach(ch => oldMap.set(getUrl(ch), getName(ch)));
    const newMap = new Map();
    uniqueChannels.forEach(ch => newMap.set(getUrl(ch), getName(ch)));

    newMap.forEach((name, link) => {
        if (!oldMap.has(link)) newCount++;
        else if (oldMap.get(link) !== name) updatedCount++;
    });
    oldMap.forEach((_name, link) => {
        if (!newMap.has(link)) deletedCount++;
    });

    const totalChangedCount = newCount + updatedCount + deletedCount;
    const updateDate = latestUpdate > 0 ? new Date(latestUpdate) : new Date();
    let genDate = new Date();

    if (hasKV) {
        try {
            if (totalChangedCount > 0 || oldChannels.length === 0) {
                updateCount++;
                await context.env.KV.put("biostartvworld_channels_list", JSON.stringify(uniqueChannels));
                await context.env.KV.put("biostartvworld_last_gen_time", genDate.toISOString());
                await context.env.KV.put("biostartvworld_update_count", updateCount.toString());
            } else {
                const savedTime = await context.env.KV.get("biostartvworld_last_gen_time");
                if (savedTime) genDate = new Date(savedTime);
            }
        } catch (e) {}
    } else {
        genDate = updateDate;
    }

    const userTz = (context.request.cf && context.request.cf.timezone) ? context.request.cf.timezone : 'Asia/Dhaka';
    const formatTime = (dateObj) => {
        let formatted = new Intl.DateTimeFormat('en-US', {
            timeZone: userTz, weekday: 'long', year: 'numeric', month: 'long',
            day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short'
        }).format(dateObj).replace(/,/g, ' ;');
        const tzMap = { 'Asia/Dhaka': 'BST', 'Asia/Kolkata': 'IST', 'Asia/Karachi': 'PKT' };
        if (tzMap[userTz]) formatted = formatted.replace(/(GMT[+-]\d+|[A-Z]{3,4})/, tzMap[userTz]);
        return formatted;
    };

    const header = `#ℹ️ Playlist Information
#📺 Website Name: Biostar TV World
#📺 Playlist Name: Biostar TV World - Playlist
#🌐 Live TV Website: biostartvworld.pages.dev
#👨‍💻 Developer: MD. Shinha Sarder
#✈️ Telegram Group: t.me/biostartvworld
#⏰ Latest Playlist Updated & Generated Time: ${formatTime(genDate)}
#📊 Total Channels: ${uniqueChannels.length}
#📢 NB: Do not copy playlist url because these playlist url & token number will be auto updated

#EXTM3U

`;
    return new Response(header + uniqueChannels.join("\n") + "\n", {
        headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*"
        }
    });
}
