"""
Vercel Python Serverless Function: /api/py_playlist
Unified Python replacement for all legacy Cloudflare /functions/*.m3u.js,
/functions/api/channels-list.js, and /functions/api/site-settings.js.

Query params:
  - type: biostartvworld | akashgo | aynaott | toffee | iptv | sports-live | sports | ind | roarzone | akashgolive
  - format: m3u | json (default: m3u)
  - action: playlist | channels-list | site-settings (optional)
  - verify: 1 | 0 (default: 0)
  - refresh / nocache: 1 | 0 (default: 0)
  - c: base64url encoded stream target URL for inline M3U8/segment proxy
  - ext: optional extension hint (.m3u8, .ts, .key)
"""

from __future__ import annotations

import base64
import json
import re
import sys
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from generate_playlists import (  # noqa: E402
    DEFAULT_PLAYLISTS,
    SSL_CTX,
    build_playlist,
    decode_b64_url,
    get_urls_for_type,
    load_settings,
)


def encode_b64_url(val: str) -> str:
    return (
        base64.urlsafe_b64encode(val.encode("utf-8"))
        .decode("ascii")
        .rstrip("=")
    )


def normalize_type(raw: str, referer: str = "") -> str:
    candidate = (raw or "").lower().strip()
    if not candidate:
        if "/akashgo" in referer:
            candidate = "akashgo"
        elif "/ayna" in referer:
            candidate = "aynaott"
        else:
            candidate = "biostartvworld"
    if candidate in ("akash", "akashgo", "akash_clean"):
        return "akashgo"
    if candidate in ("akashgolive", "akash_live", "akash_live_clean"):
        return "akashgolive"
    if candidate in ("ayna", "aynaott"):
        return "aynaott"
    if candidate in DEFAULT_PLAYLISTS:
        return candidate
    return "biostartvworld"


def get_site_settings_payload(req_type: str) -> dict:
    t = (req_type or "default").lower().strip()
    if t in ("akashgo", "akash"):
        return {
            "site_name": "AKASH GO",
            "logo_url": "/akashgo/icon.png",
            "watermark_url": "",
            "telegram_url": "https://t.me/biostartvworld24",
        }
    if t in ("ayna", "aynaott"):
        return {
            "site_name": "Ayna",
            "logo_url": "/public/images/ayna_logo.svg",
            "watermark_url": "/public/images/ayna_logo.svg",
            "telegram_url": "https://t.me/biostartvworld24",
        }
    loaded = load_settings(ROOT_DIR)
    if loaded:
        return loaded
    return {
        "site_name": "Biostar TV World",
        "logo_url": "/public/images/logo.png",
        "watermark_url": "/public/images/logo.png",
        "telegram_url": "https://t.me/biostartvworld24",
        "notice_title": "Welcome to Biostar TV World!",
        "notice_text": "For the best experience, latest updates, and support, please join our official Telegram channel.",
        "notice_enabled": True,
    }


def rewrite_m3u8_content(m3u8_text: str, final_url: str, proxy_prefix: str, playlist_type: str) -> str:
    parsed_final = urllib.parse.urlparse(final_url)
    final_origin = f"{parsed_final.scheme}://{parsed_final.netloc}"
    base_url = final_url[: final_url.rfind("/") + 1] if "/" in final_url else final_origin + "/"

    def abs_uri(raw: str) -> str:
        p = raw.strip()
        if p.startswith("http://") or p.startswith("https://"):
            return p
        if p.startswith("//"):
            return f"{parsed_final.scheme}:{p}"
        if p.startswith("/"):
            return final_origin + p
        return base_url + p

    out_lines = []
    for line in m3u8_text.splitlines():
        trimmed = line.strip()
        if not trimmed:
            out_lines.append(line)
            continue
        if trimmed.startswith("#"):
            def repl_uri(match: re.Match) -> str:
                target = abs_uri(match.group(1))
                return f'URI="{proxy_prefix}?type={playlist_type}&c={encode_b64_url(target)}&ext=.key"'

            out_lines.append(re.sub(r'URI="([^"]+)"', repl_uri, trimmed))
        else:
            target = abs_uri(trimmed)
            ext = ".m3u8" if ".m3u8" in target.lower() else ".ts"
            out_lines.append(f"{proxy_prefix}?type={playlist_type}&c={encode_b64_url(target)}&ext={ext}")
    return "\n".join(out_lines)


def handle_inline_stream_proxy(req_handler: BaseHTTPRequestHandler, play_target: str, extension: str, playlist_type: str) -> None:
    real_url = decode_b64_url(play_target)
    if not real_url or not re.match(r"^https?://", real_url, re.I):
        req_handler.send_response(400)
        req_handler.send_header("Content-Type", "text/plain; charset=utf-8")
        req_handler.send_header("Access-Control-Allow-Origin", "*")
        req_handler.end_headers()
        req_handler.wfile.write(b"Invalid link format")
        return

    try:
        parsed_target = urllib.parse.urlparse(real_url)
        target_origin = f"{parsed_target.scheme}://{parsed_target.netloc}"
        req = urllib.request.Request(
            real_url,
            headers={
                "User-Agent": "VLC/3.0.16 LibVLC/3.0.16",
                "Accept": "*/*",
                "Referer": target_origin,
            },
        )
        with urllib.request.urlopen(req, timeout=12, context=SSL_CTX) as resp:
            status = getattr(resp, "status", 200)
            if status >= 400:
                req_handler.send_response(302)
                req_handler.send_header("Location", real_url)
                req_handler.end_headers()
                return

            content_type = resp.headers.get("Content-Type") or ""
            final_url = resp.geturl() or real_url
            is_m3u8 = (
                "mpegurl" in content_type.lower()
                or ".m3u8" in real_url.lower()
                or extension.lower() == ".m3u8"
            )
            raw_bytes = resp.read()

            if is_m3u8:
                host = req_handler.headers.get("X-Forwarded-Host") or req_handler.headers.get("Host") or ""
                proto = req_handler.headers.get("X-Forwarded-Proto") or ("http" if "localhost" in host or "127.0.0.1" in host else "https")
                proxy_prefix = f"{proto}://{host}/api/py_playlist" if host else "/api/py_playlist"
                rewritten = rewrite_m3u8_content(
                    raw_bytes.decode("utf-8", errors="ignore"),
                    final_url,
                    proxy_prefix,
                    playlist_type,
                ).encode("utf-8")
                req_handler.send_response(200)
                req_handler.send_header("Content-Type", "application/vnd.apple.mpegurl")
                req_handler.send_header("Access-Control-Allow-Origin", "*")
                req_handler.send_header("Cache-Control", "no-store")
                req_handler.end_headers()
                req_handler.wfile.write(rewritten)
            else:
                req_handler.send_response(200)
                req_handler.send_header("Content-Type", content_type or "video/MP2T")
                req_handler.send_header("Access-Control-Allow-Origin", "*")
                req_handler.send_header("Cache-Control", "public, max-age=3600")
                req_handler.end_headers()
                req_handler.wfile.write(raw_bytes)
    except Exception:
        req_handler.send_response(302)
        req_handler.send_header("Location", real_url)
        req_handler.end_headers()


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        referer = self.headers.get("Referer") or ""

        action = ((qs.get("action") or [""])[0]).lower().strip()
        if action == "site-settings":
            req_type = (qs.get("type") or [""])[0]
            if not req_type:
                req_type = "akashgo" if "/akashgo" in referer else ("ayna" if "/ayna" in referer else "default")
            payload = get_site_settings_payload(req_type)
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            self.wfile.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))
            return

        playlist_type = normalize_type((qs.get("type") or [""])[0], referer=referer)
        play_target = (qs.get("c") or [""])[0]
        if play_target:
            extension = (qs.get("ext") or [""])[0]
            handle_inline_stream_proxy(self, play_target, extension, playlist_type)
            return

        out_format = ((qs.get("format") or ["json" if action == "channels-list" else "m3u"])[0]).lower().strip()
        verify = ((qs.get("verify") or ["0"])[0]) == "1"
        refresh = ((qs.get("refresh") or ["0"])[0]) == "1" or ((qs.get("nocache") or ["0"])[0]) == "1"

        import time
        cache_key = f"{playlist_type}:{'1' if verify else '0'}"
        now_ts = time.time()
        cached_entry = None if refresh else _MEM_CACHE.get(cache_key)
        if cached_entry and (now_ts - cached_entry["ts"] < _CACHE_TTL_SEC):
            result = cached_entry["result"]
        else:
            settings = load_settings(ROOT_DIR)
            urls = get_urls_for_type(playlist_type, settings)
            result = build_playlist(
                playlist_type=playlist_type,
                urls=urls,
                local_m3u_cache={},
                root_dir=ROOT_DIR,
                verify=verify,
                settings=settings,
            )
            if result["count"] > 0:
                _MEM_CACHE[cache_key] = {"ts": now_ts, "result": result}

        if out_format == "json":
            body = json.dumps(result["json"], ensure_ascii=False).encode("utf-8")
            content_type = "application/json; charset=utf-8"
        else:
            body = result["m3u"].encode("utf-8")
            content_type = "text/plain; charset=utf-8"

        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        if refresh:
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        else:
            self.send_header("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600")
        self.end_headers()
        self.wfile.write(body)


_MEM_CACHE: dict = {}
_CACHE_TTL_SEC = 300
