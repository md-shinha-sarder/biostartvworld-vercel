export async function onRequest(context) {
    const { request } = context;

    if (request.method === "OPTIONS") {
        return new Response(null, {
            status: 204,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS, POST, PUT, DELETE",
                "Access-Control-Allow-Headers": "*",
                "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition"
            }
        });
    }

    const reqUrl = new URL(request.url);

    function decodeBase64(str) {
        if (!str) return null;
        let t = str.replace(/-/g, "+").replace(/_/g, "/");
        const pad = t.length % 4;
        if (pad) t += "=".repeat(4 - pad);
        try {
            return decodeURIComponent(escape(atob(t)));
        } catch (e) {
            try {
                return atob(t);
            } catch (e2) {
                return null;
            }
        }
    }

    function encodeBase64(str) {
        return btoa(unescape(encodeURIComponent(str)))
            .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    function formatHeaderKey(k) {
        const lower = k.toLowerCase().trim();
        if (lower === "user-agent") return "User-Agent";
        if (lower === "referer" || lower === "referrer" || lower === "http-referrer" || lower === "http-referer") return "Referer";
        if (lower === "origin" || lower === "http-origin") return "Origin";
        if (lower === "cookie") return "Cookie";
        if (lower === "authorization") return "Authorization";
        if (lower === "content-type") return "Content-Type";
        return k.trim();
    }

    function decryptStreamRequest(encryptedText) {
        if (!encryptedText) return { url: "", userAgent: "", headers: {} };
        let text = encryptedText.trim();
        try { text = decodeURIComponent(text); } catch (e) {}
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
                return { url: rawUrl.split("|")[0], userAgent: "", headers: {} };
            }
            return { url: rawUrl, userAgent: "", headers: {} };
        }
        const decoded = decodeBase64(text);
        if (!decoded) return { url: "", userAgent: "", headers: {} };
        if (decoded.includes("|||")) {
            const segs = decoded.split("|||");
            let headers = {};
            if (segs[2]) {
                try { headers = JSON.parse(segs[2]); } catch (e) {}
            }
            return { url: segs[0], userAgent: segs[1] || "", headers };
        }
        if (decoded.includes("|")) {
            return { url: decoded.split("|")[0], userAgent: "", headers: {} };
        }
        return { url: decoded, userAgent: "", headers: {} };
    }

    function parseInlineStreamHeaders(rawStream) {
        let cleanUrl = (rawStream || "").trim();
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
                    if (eqIdx !== -1) {
                        const k = pair.substring(0, eqIdx).trim();
                        const v = pair.substring(eqIdx + 1).trim();
                        const kLower = k.toLowerCase();
                        if (kLower === "user-agent") {
                            try { userAgent = decodeURIComponent(v); } catch (e) { userAgent = v; }
                        } else if (["referer", "referrer", "origin", "cookie", "authorization", "content-type", "accept"].includes(kLower)) {
                            try { extraHeaders[formatHeaderKey(k)] = decodeURIComponent(v); } catch (e) { extraHeaders[formatHeaderKey(k)] = v; }
                        } else {
                            queryParams.push(`${k}=${v}`);
                        }
                    }
                }
            }
            if (queryParams.length > 0) {
                cleanUrl += (cleanUrl.includes("?") ? "&" : "?") + queryParams.join("&");
            }
        }
        return { cleanUrl, extraHeaders, userAgent };
    }

    function getHeadersForUrl(url, clientHeaders, skipDefaultHeaders = false) {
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
        } else if (lowercaseUrl.includes("akashim") || lowercaseUrl.includes("akash")) {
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
            const clientUA = clientHeaders.get("user-agent");
            headers["User-Agent"] = (clientUA && !/^node$/i.test(clientUA.trim()))
                ? clientUA
                : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
        }

        headers["Accept"] = "*/*";
        headers["Accept-Language"] = "en-US,en;q=0.9";

        if (!skipDefaultHeaders) {
            try {
                const parsed = new URL(url);
                if (!headers["Referer"]) headers["Referer"] = parsed.origin + "/";
                if (!headers["Origin"]) headers["Origin"] = parsed.origin;
            } catch (e) {}
        }

        for (const h of ["range", "x-playback-session-id", "icy-metadata"]) {
            const val = clientHeaders.get(h);
            if (val) headers[h] = val;
        }
        return headers;
    }

    let key =
        reqUrl.searchParams.get("url") ||
        reqUrl.searchParams.get("stream") ||
        reqUrl.searchParams.get("link") ||
        reqUrl.searchParams.get("src") ||
        reqUrl.searchParams.get("key") ||
        reqUrl.searchParams.get("token") ||
        reqUrl.searchParams.get("c");
    let relativePath = "";

    if (reqUrl.pathname.startsWith("/api/key/")) {
        const parts = reqUrl.pathname.substring("/api/key/".length).split("/");
        if (parts.length >= 1) {
            key = decodeURIComponent(parts[0]);
            if (parts.length > 1) {
                relativePath = parts.slice(1).join("/");
            }
        }
    } else {
        const m = reqUrl.pathname.match(/^\/api\/(?:v1\/)?(proxy|play|stream|hls|live)\/(.+)/i);
        if (m && m[2]) {
            const parts = m[2].split("/");
            if (!key && parts[0]) key = decodeURIComponent(parts[0]);
            if (parts.length > 1) relativePath = parts.slice(1).join("/");
        }
    }

    if (!key) {
        return new Response("Missing stream key", {
            status: 400,
            headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "text/plain" }
        });
    }

    try {
        const decrypted = decryptStreamRequest(key);
        let realUrl = decrypted.url;
        let userAgent = decrypted.userAgent;
        let customHeaders = decrypted.headers || {};

        if (!realUrl || !/^(https?:|\/\/)/i.test(realUrl)) {
            return new Response("Invalid stream key", {
                status: 400,
                headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "text/plain" }
            });
        }
        if (realUrl.startsWith("//")) realUrl = "https:" + realUrl;

        if (relativePath) {
            try {
                const relParts = relativePath.split("/");
                const decryptedSeg = decryptStreamRequest(relParts[0]);
                if (decryptedSeg && decryptedSeg.url && /^(https?:|\/\/)/i.test(decryptedSeg.url)) {
                    realUrl = decryptedSeg.url.startsWith("//") ? "https:" + decryptedSeg.url : decryptedSeg.url;
                    if (decryptedSeg.userAgent) userAgent = decryptedSeg.userAgent;
                    if (decryptedSeg.headers && Object.keys(decryptedSeg.headers).length > 0) {
                        customHeaders = { ...customHeaders, ...decryptedSeg.headers };
                    }
                } else {
                    const urlObj = new URL(realUrl);
                    const decPathname = urlObj.pathname;
                    const decFilename = decPathname.substring(decPathname.lastIndexOf("/") + 1);
                    const reqFilename = relativePath.includes("/") ? relativePath.substring(relativePath.lastIndexOf("/") + 1) : relativePath;
                    const isVirtualWrapper = relParts.length === 1 && Boolean(decFilename);

                    if (isVirtualWrapper || (decFilename && reqFilename && decFilename.toLowerCase() === reqFilename.toLowerCase())) {
                    } else if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
                        realUrl = relativePath;
                    } else if (relativePath.startsWith("/")) {
                        realUrl = urlObj.origin + relativePath + (urlObj.search || "");
                    } else {
                        const baseUrl = realUrl.split("?")[0].substring(0, realUrl.split("?")[0].lastIndexOf("/") + 1);
                        realUrl = baseUrl + relativePath + (urlObj.search && !relativePath.includes("?") ? urlObj.search : "");
                    }
                }
            } catch (e) {}
        }

        const inlineParsed = parseInlineStreamHeaders(realUrl);
        realUrl = inlineParsed.cleanUrl;
        if (inlineParsed.userAgent && !userAgent) userAgent = inlineParsed.userAgent;
        if (inlineParsed.extraHeaders && Object.keys(inlineParsed.extraHeaders).length > 0) {
            customHeaders = { ...inlineParsed.extraHeaders, ...customHeaders };
        }

        if (reqUrl.searchParams.get("direct") === "1" || reqUrl.searchParams.get("redirect") === "1") {
            return Response.redirect(realUrl, 302);
        }

        const isGetOrHead = request.method === "GET" || request.method === "HEAD";
        const headers = getHeadersForUrl(realUrl, request.headers, false);
        if (userAgent) headers["User-Agent"] = userAgent;

        if (customHeaders) {
            for (const [k, v] of Object.entries(customHeaders)) {
                if (!v) continue;
                const fk = formatHeaderKey(k);
                if (isGetOrHead && fk.toLowerCase() === "content-type") {
                    continue;
                }
                for (const existingKey of Object.keys(headers)) {
                    if (existingKey.toLowerCase() === fk.toLowerCase()) {
                        delete headers[existingKey];
                    }
                }
                headers[fk] = String(v);
            }
        }

        let requestBody = undefined;
        if (request.method === "POST" || request.method === "PUT") {
            requestBody = await request.arrayBuffer();
        }

        const cleanRealPath = realUrl.toLowerCase().split("?")[0];
        const isSegmentPath = /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(cleanRealPath) || cleanRealPath.endsWith("/mpegts") || cleanRealPath.includes("/stream/channelid/");
        const reqTimeoutMs = isSegmentPath ? 12000 : 5000;

        const primaryUA = headers["User-Agent"] || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
        const attempts = [{ ua: primaryUA, stripSyntheticReferer: false }];
        if (!isSegmentPath && isGetOrHead) {
            if (!primaryUA.includes("VLC")) {
                attempts.push({ ua: "VLC/3.0.16 LibVLC/3.0.16", stripSyntheticReferer: false });
            }
            const hasExplicitReferer = Boolean(
                (inlineParsed.extraHeaders && (inlineParsed.extraHeaders.Referer || inlineParsed.extraHeaders.referer)) ||
                (customHeaders && (customHeaders.Referer || customHeaders.referer))
            );
            if (!hasExplicitReferer) {
                attempts.push({ ua: primaryUA, stripSyntheticReferer: true });
            }
        }

        let streamResponse = null;
        for (const att of attempts) {
            const attemptHeaders = { ...headers, "User-Agent": att.ua };
            if (att.stripSyntheticReferer) {
                delete attemptHeaders["Referer"];
                delete attemptHeaders["Origin"];
            }
            const fetchOptions = {
                method: request.method,
                headers: attemptHeaders,
                redirect: "follow",
                signal: AbortSignal.timeout(reqTimeoutMs)
            };
            if (requestBody !== undefined) {
                fetchOptions.body = requestBody;
            }
            streamResponse = await fetch(realUrl, fetchOptions).catch(() => null);
            if (streamResponse && streamResponse.ok) {
                userAgent = att.ua;
                break;
            }
            if (streamResponse && streamResponse.status !== 401 && streamResponse.status !== 403) {
                break;
            }
            if (!streamResponse) {
                break;
            }
        }

        if (!streamResponse || !streamResponse.ok) {
            return new Response("Error: Stream Offline", {
                status: 502,
                headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "text/plain" }
            });
        }

        const contentType = (streamResponse.headers.get("content-type") || "").toLowerCase();
        const extension = (reqUrl.searchParams.get("ext") || "").toLowerCase();
        const reqPathLower = reqUrl.pathname.toLowerCase();

        const isSegmentExt = /\.(ts|m4s|m4v|m4a|mp4|aac|key)(\?|$)/i.test(cleanRealPath) || cleanRealPath.endsWith("/mpegts") || cleanRealPath.includes("/stream/channelid/");
        const isBinaryMediaCt = contentType.startsWith("video/") || contentType.startsWith("audio/") || contentType.includes("mp2t") || contentType.includes("octet-stream");

        const isM3u8 = isGetOrHead && !isSegmentExt && !isBinaryMediaCt && (
            contentType.includes("mpegurl") ||
            contentType.includes("m3u8") ||
            cleanRealPath.endsWith(".m3u8") ||
            cleanRealPath.endsWith(".m3u") ||
            extension === ".m3u8" ||
            extension === ".m3u" ||
            reqPathLower.endsWith(".m3u8") ||
            reqPathLower.endsWith(".m3u")
        );

        const isMpd = isGetOrHead && !isSegmentExt && !isBinaryMediaCt && (
            contentType.includes("dash+xml") ||
            contentType.includes("dash") ||
            cleanRealPath.endsWith(".mpd") ||
            extension === ".mpd" ||
            reqPathLower.endsWith(".mpd")
        );

        if (isM3u8) {
            if (request.method === "HEAD") {
                return new Response(null, {
                    status: 200,
                    headers: {
                        "Content-Type": "application/vnd.apple.mpegurl",
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
                        "Cross-Origin-Resource-Policy": "cross-origin",
                        "Cache-Control": "no-store"
                    }
                });
            }

            let m3u8Content = await streamResponse.text();
            let finalUrl = streamResponse.url || realUrl;

            if (!m3u8Content.includes("#EXTM3U") || m3u8Content.trim().startsWith("<!DOCTYPE") || m3u8Content.trim().startsWith("<html")) {
                let resolvedRealUrl = "";
                const trimmed = m3u8Content.trim();
                if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
                    resolvedRealUrl = trimmed;
                } else if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
                    try {
                        const parsed = JSON.parse(trimmed);
                        resolvedRealUrl = parsed.url || parsed.stream || parsed.link || parsed.stream_url || "";
                    } catch (e) {}
                }

                if (resolvedRealUrl && resolvedRealUrl !== realUrl) {
                    try {
                        const nextRes = await fetch(resolvedRealUrl, { headers, redirect: "follow", signal: AbortSignal.timeout(5000) });
                        if (nextRes.ok) {
                            const nextText = await nextRes.text();
                            if (nextText.includes("#EXTM3U")) {
                                m3u8Content = nextText;
                                finalUrl = nextRes.url || resolvedRealUrl;
                            }
                        }
                    } catch (e) {}
                }
            }

            if (!m3u8Content.includes("#EXTM3U") || m3u8Content.trim().startsWith("<!DOCTYPE") || m3u8Content.trim().startsWith("<html")) {
                return new Response("Error: Upstream returned non-M3U8 content.", {
                    status: 502,
                    headers: { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" }
                });
            }

            const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf("/") + 1);
            const finalOrigin = new URL(finalUrl).origin;
            const finalProto = new URL(finalUrl).protocol;

            const abs = (p) => {
                p = p.trim();
                if (p.startsWith("http://") || p.startsWith("https://")) return p;
                if (p.startsWith("//")) return finalProto + p;
                if (p.startsWith("/")) return finalOrigin + p;
                return baseUrl + p;
            };

            const selfBase = "/api/key";

            const fixedM3u8 = m3u8Content.split("\n").map((line) => {
                const trimmed = line.trim();
                if (!trimmed) return line;

                if (trimmed.startsWith("#")) {
                    return trimmed.replace(/URI=["']([^"']+)["']/g, (_match, p1) => {
                        const absoluteUri = abs(p1);
                        const originalExt = absoluteUri.toLowerCase().includes(".m3u8")
                            ? ".m3u8"
                            : absoluteUri.toLowerCase().includes(".key")
                            ? ".key"
                            : absoluteUri.toLowerCase().includes(".mp4")
                            ? ".mp4"
                            : ".ts";
                        const payload = absoluteUri + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
                        let filename = "key" + originalExt;
                        try {
                            const pathname = new URL(absoluteUri.split("?")[0]).pathname;
                            filename = pathname.substring(pathname.lastIndexOf("/") + 1) || filename;
                        } catch (e) {}
                        return `URI="${selfBase}/${encodeURIComponent(encodeBase64(payload))}/${filename}"`;
                    });
                } else {
                    const absoluteUri = abs(trimmed);
                    const originalExt = absoluteUri.toLowerCase().includes(".m3u8") ? ".m3u8" : ".ts";
                    const payload = absoluteUri + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
                    let filename = "segment" + originalExt;
                    try {
                        const pathname = new URL(absoluteUri.split("?")[0]).pathname;
                        filename = pathname.substring(pathname.lastIndexOf("/") + 1) || filename;
                    } catch (e) {}
                    return `${selfBase}/${encodeURIComponent(encodeBase64(payload))}/${filename}`;
                }
            }).join("\n");

            return new Response(fixedM3u8, {
                headers: {
                    "Content-Type": "application/vnd.apple.mpegurl",
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
                    "Cross-Origin-Resource-Policy": "cross-origin",
                    "Cache-Control": "no-store"
                }
            });
        } else if (isMpd) {
            if (request.method === "HEAD") {
                return new Response(null, {
                    status: 200,
                    headers: {
                        "Content-Type": "application/dash+xml",
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
                        "Cross-Origin-Resource-Policy": "cross-origin",
                        "Cache-Control": "no-store"
                    }
                });
            }

            const mpdContent = await streamResponse.text();
            const finalUrl = streamResponse.url || realUrl;
            const baseUrl = finalUrl.substring(0, finalUrl.lastIndexOf("/") + 1);
            const selfBase = "/api/key";
            const basePayload = baseUrl + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
            const proxyBaseUrl = `${selfBase}/${encodeURIComponent(encodeBase64(basePayload))}/`;

            let fixedMpd = mpdContent;
            if (/<BaseURL/i.test(fixedMpd)) {
                fixedMpd = fixedMpd.replace(/<BaseURL([^>]*)>(.*?)<\/BaseURL>/gi, (m, attrs, p1) => {
                    const trimmedBase = p1.trim();
                    if (trimmedBase.startsWith("/api/key/") || (reqUrl.host && trimmedBase.includes(reqUrl.host))) {
                        return m;
                    }
                    if (trimmedBase.startsWith("http")) {
                        const p = trimmedBase + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
                        return `<BaseURL${attrs}>${selfBase}/${encodeURIComponent(encodeBase64(p))}/</BaseURL>`;
                    }
                    return `<BaseURL${attrs}>${proxyBaseUrl}${trimmedBase}</BaseURL>`;
                });
            } else {
                fixedMpd = fixedMpd.replace(/(<MPD[^>]*>)/i, `$1\n  <BaseURL>${proxyBaseUrl}</BaseURL>`);
            }

            fixedMpd = fixedMpd.replace(/https?:\/\/[^\s"'><]+/g, (match, offset, str) => {
                if (match.includes("/api/key/") || (reqUrl.host && match.includes(reqUrl.host))) return match;
                const prefix = str.slice(Math.max(0, offset - 32), offset).toLowerCase();
                if (/(?:xmlns(?::[a-z0-9_-]+)?|schemalocation|schemeiduri)\s*=\s*["']?[^"']*$/i.test(prefix)) {
                    return match;
                }
                const payload = match + "|||" + (userAgent || "") + "|||" + JSON.stringify(customHeaders || {});
                let filename = "segment.m4s";
                try {
                    const pathname = new URL(match.split("?")[0]).pathname;
                    filename = pathname.substring(pathname.lastIndexOf("/") + 1) || filename;
                } catch (e) {}
                return `${selfBase}/${encodeURIComponent(encodeBase64(payload))}/${filename}`;
            });

            return new Response(fixedMpd, {
                headers: {
                    "Content-Type": "application/dash+xml",
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, Content-Type",
                    "Cross-Origin-Resource-Policy": "cross-origin",
                    "Cache-Control": "no-store"
                }
            });
        } else {
            if (contentType.includes("text/html") || contentType.includes("application/json")) {
                return new Response("Error: Upstream returned non-media content.", {
                    status: 502,
                    headers: { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" }
                });
            }
            const responseHeaders = new Headers();
            responseHeaders.set("Access-Control-Allow-Origin", "*");
            responseHeaders.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition");
            responseHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
            responseHeaders.set("Content-Type", contentType || "application/octet-stream");

            for (const h of ["content-length", "content-range", "accept-ranges", "cache-control", "expires", "last-modified", "etag"]) {
                const val = streamResponse.headers.get(h);
                if (val) responseHeaders.set(h, val);
            }

            return new Response(request.method === "HEAD" ? null : streamResponse.body, {
                status: streamResponse.status,
                headers: responseHeaders
            });
        }
    } catch (error) {
        return new Response(`Proxy Error: ${error.message}`, {
            status: 500,
            headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "text/plain" }
        });
    }
}
