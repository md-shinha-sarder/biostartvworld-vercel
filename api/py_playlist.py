"""
Vercel Python Serverless Function: /api/py_playlist
Generates M3U or JSON playlists dynamically on Vercel using Python.
Query params:
  - type: biostartvworld | akashgo | aynaott | toffee | iptv | sports-live | sports | ind | roarzone | akashgolive
  - format: m3u | json (default: m3u)
  - verify: 1 | 0 (default: 0)
"""

import json
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from generate_playlists import (  # noqa: E402
    DEFAULT_PLAYLISTS,
    build_playlist,
    get_urls_for_type,
    load_settings,
)


def normalize_type(raw: str) -> str:
    t = (raw or "biostartvworld").lower().strip()
    if t in ("akash", "akashgo"):
        return "akashgo"
    if t in ("ayna", "aynaott"):
        return "aynaott"
    if t in DEFAULT_PLAYLISTS:
        return t
    return "biostartvworld"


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

        playlist_type = normalize_type((qs.get("type") or ["biostartvworld"])[0])
        out_format = ((qs.get("format") or ["m3u"])[0]).lower().strip()
        verify = ((qs.get("verify") or ["0"])[0]) == "1"

        settings = load_settings(ROOT_DIR)
        local_cache = {}

        if playlist_type == "biostartvworld":
            for dep in ("sports-live", "toffee", "akashgo", "aynaott"):
                dep_file = ROOT_DIR / "public" / f"{dep}.m3u"
                if dep_file.exists():
                    local_cache[dep] = dep_file.read_text(encoding="utf-8", errors="ignore")

        urls = get_urls_for_type(playlist_type, settings)
        result = build_playlist(
            playlist_type=playlist_type,
            urls=urls,
            local_m3u_cache=local_cache,
            root_dir=ROOT_DIR,
            verify=verify,
        )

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
        self.send_header("Cache-Control", "public, max-age=0, s-maxage=300, stale-while-revalidate=600")
        self.end_headers()
        self.wfile.write(body)
