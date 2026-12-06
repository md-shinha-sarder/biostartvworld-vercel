#!/usr/bin/env python3
"""
Biostar TV World - Python Playlist Generator
Fetches, parses, normalizes, merges, and generates M3U & JSON playlists
for Vercel static hosting (/public/*.m3u and /public/data/*.json)
and Python serverless runtime (/api/py_playlist).
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import datetime
import json
import os
import re
import shutil
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent

DEFAULT_PLAYLISTS: Dict[str, List[str]] = {
    "sports-live": [
        "https://raw.githubusercontent.com/srhady/willow-event/refs/heads/main/live_sports.m3u",
        "https://raw.githubusercontent.com/raselmia9/Fancodebd2/refs/heads/main/playlist.m3u",
        "https://gist.githubusercontent.com/albatr0ssss/3cff7a26be49b1d352c15f615067e7cd/raw/tapmad_bd.m3u",
        "https://raw.githubusercontent.com/abusaeeidx/CricHd-playlists-Auto-Update-permanent/refs/heads/main/ALL.m3u",
    ],
    "toffee": [
        "https://raw.githubusercontent.com/srhady/toffee-bd/refs/heads/main/toffee_playlist.m3u",
    ],
    "akashgo": [
        "https://raw.githubusercontent.com/iptvorg-bd/Akash-Go/refs/heads/main/akash_go.m3u",
    ],
    "akashgolive": [
        "https://raw.githubusercontent.com/srhady/Hady/refs/heads/main/akash_live.m3u",
    ],
    "aynaott": [
        "https://raw.githubusercontent.com/MohammadKobirShah/AynaOTT-M3U/refs/heads/main/output/aynaott_live.m3u",
    ],
    "sports": [
        "https://iptv-org.github.io/iptv/categories/sports.m3u",
    ],
    "ind": [
        "https://raw.githubusercontent.com/abusaeeidx/Yupptv-Playlist/refs/heads/main/playlist.m3u",
    ],
    "roarzone": [
        "https://raw.githubusercontent.com/sm-monirulislam/RoarZone-Auto-Update-playlist/refs/heads/main/RoarZone.m3u",
    ],
    "iptv": [
        "https://raw.githubusercontent.com/srhady/willow-event/refs/heads/main/live_sports.m3u",
        "https://raw.githubusercontent.com/raselmia9/Fancodebd2/refs/heads/main/playlist.m3u",
        "https://gist.githubusercontent.com/albatr0ssss/3cff7a26be49b1d352c15f615067e7cd/raw/tapmad_bd.m3u",
        "https://raw.githubusercontent.com/md-shinha-sarder/playlist/refs/heads/main/fifa.m3u",
        "https://raw.githubusercontent.com/biostartvworld/playlist/refs/heads/main/playlist.m3u",
        "https://raw.githubusercontent.com/BINOD-XD/Toffee-Auto-Update-Playlist/refs/heads/main/toffee_NS_Player.m3u",
    ],
    "biostartvworld": [
        "local:///sports-live.m3u",
        "local:///toffee.m3u",
        "local:///akashgo.m3u",
        "local:///aynaott.m3u",
        "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/refs/heads/main/IPTV-Playlist.m3u",
        "https://raw.githubusercontent.com/sm-monirulislam/SM-IPTV/refs/heads/main/Combined_Live_TV.m3u",
        "https://raw.githubusercontent.com/abusaeeidx/CricHd-playlists-Auto-Update-permanent/refs/heads/main/ALL.m3u",
    ],
}

PLAYLIST_DISPLAY_NAMES: Dict[str, str] = {
    "biostartvworld": "Biostar TV World - Playlist",
    "akashgo": "AKASH GO - Playlist",
    "akashgolive": "AKASH Live - Playlist",
    "aynaott": "AynaOTT - Playlist",
    "toffee": "Toffee - Playlist",
    "sports-live": "Sports Live - Playlist",
    "sports": "Sports - Playlist",
    "iptv": "BDIX IPTV - Playlist",
    "ind": "India - Playlist",
    "roarzone": "RoarZone - Playlist",
}

GENERATION_ORDER = [
    "sports-live",
    "toffee",
    "akashgo",
    "akashgolive",
    "aynaott",
    "sports",
    "ind",
    "roarzone",
    "iptv",
    "biostartvworld",
]

UPPERCASE_WORDS = {
    "tv", "hd", "sd", "fhd", "uhd", "ipl", "live", "fm",
    "t20", "odi", "bpl", "btv", "cnn", "bbc", "espn", "vip", "bd",
}

DEFAULT_LOGO = "/public/images/logo.png"
FETCH_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

SSL_CTX = ssl.create_default_context()
SSL_CTX.check_hostname = False
SSL_CTX.verify_mode = ssl.CERT_NONE


def format_header_key(k: str) -> str:
    lower = (k or "").lower().strip()
    mapping = {
        "user-agent": "User-Agent",
        "referer": "Referer",
        "referrer": "Referer",
        "http-referrer": "Referer",
        "http-referer": "Referer",
        "origin": "Origin",
        "http-origin": "Origin",
        "cookie": "Cookie",
        "authorization": "Authorization",
        "content-type": "Content-Type",
        "accept": "Accept",
    }
    return mapping.get(lower, (k or "").strip())


def decode_b64_url(val: str) -> Optional[str]:
    if not val:
        return None
    t = val.replace("-", "+").replace("_", "/")
    pad = len(t) % 4
    if pad:
        t += "=" * (4 - pad)
    try:
        return base64.b64decode(t).decode("utf-8", errors="ignore")
    except Exception:
        return None


def make_slug(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (text or "channel").lower()).strip("-")
    return slug or "channel"


def format_title_case(text: str) -> str:
    if not text:
        return ""
    words = []
    for word in re.split(r"\s+", text.strip()):
        if not word:
            continue
        clean = re.sub(r"[^a-z0-9]", "", word.lower())
        if clean in UPPERCASE_WORDS:
            words.append(word.upper())
        else:
            words.append(word[0].upper() + word[1:].lower())
    return " ".join(words)


def preprocess_m3u(m3u: str) -> str:
    if not m3u:
        return ""
    res = m3u.replace("\r", "")
    res = re.sub(r"(#(?:EXTINF|KODIPROP|EXTVLCOPT|EXTHTTP|EXTM3U))", r"\n\1", res, flags=re.IGNORECASE)
    res = re.sub(r"(#EXTHTTP:\{.*?\}\s*)(https?://)", r"\1\n\2", res, flags=re.IGNORECASE)
    res = re.sub(r"(#EXTVLCOPT:[^\n]+?)(https?://)", r"\1\n\2", res, flags=re.IGNORECASE)
    res = re.sub(r"(,[^\r\n]+?)(https?://)", r"\1\n\2", res, flags=re.IGNORECASE)
    res = re.sub(r"\n\s*\n", "\n", res)
    return res


def extract_original_url(text: str) -> str:
    curr = (text or "").strip()
    for _ in range(8):
        if "/api/key/" in curr:
            try:
                after = curr.split("/api/key/", 1)[1].split("/", 1)[0].split("?", 1)[0]
                dec = decode_b64_url(urllib.parse.unquote(after))
                if dec:
                    cand = dec.split("|||")[0].split("|")[0]
                    if cand and cand != curr and re.match(r"^https?://", cand, re.I):
                        curr = cand
                        continue
            except Exception:
                pass
        if any(p in curr for p in ("key=", "token=", "c=")):
            try:
                fake = curr if re.match(r"^https?://", curr, re.I) else "http://localhost/" + curr.lstrip("/")
                parsed = urllib.parse.urlparse(fake)
                qs = urllib.parse.parse_qs(parsed.query)
                k = (qs.get("key") or qs.get("token") or qs.get("c") or [None])[0]
                if k:
                    dec = decode_b64_url(k)
                    if dec:
                        cand = dec.split("|||")[0].split("|")[0]
                        if cand and cand != curr and re.match(r"^https?://", cand, re.I):
                            curr = cand
                            continue
            except Exception:
                pass
        break
    return curr


def parse_stream_url_and_headers(stream_url: str) -> Tuple[str, Dict[str, str], str]:
    clean_url = extract_original_url(stream_url)
    clean_url = re.sub(r"\[\s*\|Referer=.*?\]", "", clean_url, flags=re.I)
    clean_url = re.sub(r"\[\s*\|.*?\]", "", clean_url, flags=re.I).strip()

    extra_headers: Dict[str, str] = {}
    user_agent = ""

    if "|" in clean_url:
        parts = clean_url.split("|")
        clean_url = parts[0].strip()
        query_params: List[str] = []

        for chunk in parts[1:]:
            chunk = chunk.strip()
            if not chunk or chunk.startswith("R{") or chunk == "R":
                continue
            for pair in chunk.split("&"):
                if "=" not in pair:
                    continue
                k, v = pair.split("=", 1)
                k = k.strip()
                v = v.strip()
                k_lower = k.lower()
                if k_lower == "user-agent":
                    user_agent = urllib.parse.unquote(v)
                elif k_lower in ("referer", "referrer", "origin", "cookie", "authorization", "content-type", "accept"):
                    extra_headers[format_header_key(k)] = urllib.parse.unquote(v)
                else:
                    query_params.append(f"{k}={v}")

        if query_params:
            sep = "&" if "?" in clean_url else "?"
            clean_url += sep + "&".join(query_params)

    return clean_url, extra_headers, user_agent


def normalize_channel_name(name: str) -> str:
    if not name:
        return ""
    norm = name.lower().strip()
    norm = re.sub(r"\s*\[paid\]\s*", "", norm, flags=re.I)
    norm = re.sub(r"\s*-\s*server\s*\d+\s*", "", norm, flags=re.I)
    norm = re.sub(r"\bgazi\s*tv\b", "gtv", norm, flags=re.I)
    norm = re.sub(r"\bt\s*sports\b", "tsports", norm, flags=re.I)
    norm = re.sub(r"\bsony\s*ten\s*sports\s*(\d+)\b", r"sony sports ten \1", norm, flags=re.I)
    norm = re.sub(r"\bsony\s*ten\s*(\d+)\b", r"sony sports ten \1", norm, flags=re.I)
    norm = re.sub(r"\bsony\s*sports\s*ten\s*(\d+)\b", r"sony sports ten \1", norm, flags=re.I)
    norm = re.sub(r"\bstar\s*sports\s*(\d+)\b", r"star sports \1", norm, flags=re.I)
    norm = re.sub(r"\bbein\s*sports\s*(\d+)\b", r"bein sports \1", norm, flags=re.I)
    norm = re.sub(r"\bwillow\s*cricket\b", "willow", norm, flags=re.I)
    norm = re.sub(r"\b(hd|sd|fhd|uhd|4k|stream|live|back|alt|backup|vip|premium|tv|im|telecom|bd|exclusive)\b", "", norm, flags=re.I)
    cleaned = re.sub(r"[^a-z0-9\u0980-\u09ff]", "", norm)
    return cleaned or re.sub(r"\s+", "", norm)


def get_channel_score(ch: Dict[str, Any]) -> int:
    name = (ch.get("name") or "").lower()
    group = (ch.get("category") or "").lower()
    if ch.get("license_key") or "cricket" in group or "cricket" in name or "asia cup" in name:
        return 0
    if "tapmad" in name or "fancode" in name or "tapmad" in group or "fancode" in group:
        return 1
    sport_tokens = ("sport", "ipl", "football", "t-sports", "tsports", "ten", "willow", "star", "bein")
    if any(tok in group or tok in name for tok in sport_tokens):
        return 2
    return 3


def fetch_text(url: str, timeout: int = 8) -> str:
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": FETCH_UA,
                "Accept": "*/*",
            },
        )
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            ct = (resp.headers.get("Content-Type") or "").lower()
            raw = resp.read().decode("utf-8", errors="ignore")
            trimmed = raw.strip()
            if "text/html" in ct or trimmed.lower().startswith(("<!doctype", "<html")):
                return ""
            return raw
    except Exception:
        return ""


def probe_stream_playable(url: str, headers: Dict[str, str], user_agent: str = "") -> bool:
    if not url or not re.match(r"^https?://", url, re.I):
        return False
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.path.lower().endswith(".ts") and ".m3u8" not in url.lower():
            return False
        req_headers = {
            "User-Agent": user_agent or FETCH_UA,
            "Accept": "*/*",
            **headers,
        }
        req = urllib.request.Request(url, headers=req_headers)
        with urllib.request.urlopen(req, timeout=4, context=SSL_CTX) as resp:
            if resp.status >= 400:
                return False
            ct = (resp.headers.get("Content-Type") or "").lower()
            if "text/html" in ct or "image/" in ct:
                return False
            snippet = resp.read(2048).decode("utf-8", errors="ignore").strip()
            if snippet.lower().startswith(("<!doctype", "<html")):
                return False
            return True
    except Exception:
        return False


def parse_m3u_or_json_content(content: str) -> List[Dict[str, Any]]:
    raw_channels: List[Dict[str, Any]] = []
    if not content:
        return raw_channels
    trimmed = content.strip()

    if trimmed.startswith("[") and trimmed.endswith("]"):
        try:
            items = json.loads(trimmed)
            for item in items:
                if not isinstance(item, dict):
                    continue
                name = str(item.get("name") or "Channel")
                if "welcome to playz tv" in name.lower():
                    continue
                link = item.get("link") or item.get("stream") or item.get("stream_url")
                if not link:
                    continue
                clean_url, extra_headers, url_ua = parse_stream_url_and_headers(str(link))
                if not re.match(r"^https?://", clean_url, re.I):
                    continue
                if "biostartvworld" in clean_url.lower():
                    continue
                headers = dict(extra_headers)
                if item.get("cookie"):
                    headers["Cookie"] = str(item["cookie"])
                if isinstance(item.get("headers"), dict):
                    for k, v in item["headers"].items():
                        headers[format_header_key(str(k))] = str(v)

                raw_channels.append({
                    "name": name.strip(),
                    "logo": str(item.get("logo") or DEFAULT_LOGO),
                    "category": str(item.get("category") or item.get("cat") or "LIVE").strip() or "LIVE",
                    "streams": [clean_url],
                    "user_agent": str(item.get("user_agent") or url_ua or ""),
                    "headers": headers,
                    "license_key": str(item.get("license_key") or ""),
                    "license_type": str(item.get("license_type") or ""),
                })
            return raw_channels
        except Exception:
            pass

    lines = preprocess_m3u(content).splitlines()
    current_ch: Optional[Dict[str, Any]] = None

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith("#EXTINF"):
            if current_ch and current_ch["streams"]:
                raw_channels.append(current_ch)

            comma_idx = line.rfind(",")
            name = line[comma_idx + 1:].strip() if comma_idx != -1 else "Channel"
            if "welcome to playz tv" in name.lower():
                current_ch = None
                continue

            tvg_logo = re.search(r'tvg-logo=["\']([^"\']+)["\']', line, re.I) or re.search(r'tvg-logo=([^\s,"]+)', line, re.I)
            logo_attr = re.search(r'\blogo=["\']([^"\']+)["\']', line, re.I) or re.search(r'\blogo=([^\s,"]+)', line, re.I)
            logo = tvg_logo.group(1).strip() if tvg_logo else (logo_attr.group(1).strip() if logo_attr else DEFAULT_LOGO)

            group_match = re.search(r'group-title=["\']([^"\']+)["\']', line, re.I)
            category = group_match.group(1).strip() if group_match else "Others"
            if "not playing" in category.lower():
                current_ch = None
                continue

            tvg_id_match = re.search(r'tvg-id=["\']([^"\']*)["\']', line, re.I)
            tvg_name_match = re.search(r'tvg-name=["\']([^"\']*)["\']', line, re.I)
            tvg_country_match = re.search(r'tvg-country=["\']([^"\']*)["\']', line, re.I)
            tvg_lang_match = re.search(r'tvg-language=["\']([^"\']*)["\']', line, re.I)

            current_ch = {
                "name": name,
                "logo": logo or DEFAULT_LOGO,
                "category": category or "Others",
                "tvg_id": tvg_id_match.group(1).strip() if tvg_id_match else "",
                "tvg_name": tvg_name_match.group(1).strip() if tvg_name_match else "",
                "tvg_country": tvg_country_match.group(1).strip() if tvg_country_match else "",
                "tvg_language": tvg_lang_match.group(1).strip() if tvg_lang_match else "",
                "streams": [],
                "user_agent": "",
                "headers": {},
                "license_key": "",
                "license_type": "",
            }
        elif line.startswith("#"):
            if not current_ch:
                continue
            lower_line = line.lower()
            if lower_line.startswith("#kodiprop:inputstream.adaptive.license_key="):
                full_key = line.split("=", 1)[1].strip()
                if "|" in full_key:
                    key_part, hdr_part = full_key.split("|", 1)
                    current_ch["license_key"] = key_part.strip()
                    for pair in hdr_part.split("&"):
                        if "=" in pair:
                            k, v = pair.split("=", 1)
                            current_ch["headers"][format_header_key(urllib.parse.unquote(k))] = urllib.parse.unquote(v.strip())
                else:
                    current_ch["license_key"] = full_key
            elif lower_line.startswith("#kodiprop:inputstream.adaptive.license_type="):
                current_ch["license_type"] = line.split("=", 1)[1].strip()
            elif lower_line.startswith("#extvlcopt:http-user-agent="):
                current_ch["user_agent"] = line.split("=", 1)[1].strip()
            elif lower_line.startswith("#extvlcopt:http-referrer=") or lower_line.startswith("#extvlcopt:http-referer="):
                current_ch["headers"]["Referer"] = line.split("=", 1)[1].strip()
            elif lower_line.startswith("#extvlcopt:http-origin="):
                current_ch["headers"]["Origin"] = line.split("=", 1)[1].strip()
            elif lower_line.startswith("#exthttp:"):
                try:
                    parsed_hdrs = json.loads(line.split(":", 1)[1].strip())
                    if isinstance(parsed_hdrs, dict):
                        for k, v in parsed_hdrs.items():
                            current_ch["headers"][format_header_key(str(k))] = str(v)
                except Exception:
                    pass
        elif current_ch:
            clean_url, extra_headers, url_ua = parse_stream_url_and_headers(line)
            lower_link = clean_url.lower()
            if (
                not re.match(r"^https?://", clean_url, re.I)
                or "biostartvworld" in lower_link
                or "playztv.pages.dev/promo" in lower_link
                or ("/api/" in lower_link and any(x in lower_link for x in ("key=", "token=", "c=")))
            ):
                continue
            current_ch["streams"].append(clean_url)
            if extra_headers:
                current_ch["headers"].update(extra_headers)
            if url_ua:
                current_ch["user_agent"] = url_ua

    if current_ch and current_ch["streams"]:
        raw_channels.append(current_ch)

    return raw_channels


def resolve_local_ref(url: str, local_m3u_cache: Dict[str, str], root_dir: Path) -> Optional[str]:
    if url.startswith("local:///"):
        name = url[len("local:///"):].lstrip("/").replace(".m3u", "")
        if name in local_m3u_cache:
            return local_m3u_cache[name]
        return None
    if ("biostartvworld.xyz/" in url or "biostartvworld.pages.dev/" in url) and url.endswith(".m3u"):
        name = urllib.parse.urlparse(url).path.lstrip("/").replace(".m3u", "")
        if name in local_m3u_cache:
            return local_m3u_cache[name]
    return None


def load_settings(root_dir: Path) -> Dict[str, Any]:
    settings_path = root_dir / "public" / "data" / "settings.json"
    if settings_path.exists():
        try:
            return json.loads(settings_path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def get_urls_for_type(playlist_type: str, settings: Dict[str, Any]) -> List[str]:
    configured = settings.get("playlists", {}).get(playlist_type)
    if isinstance(configured, list) and len(configured) > 0:
        return [str(u).strip() for u in configured if str(u).strip()]
    return list(DEFAULT_PLAYLISTS.get(playlist_type, DEFAULT_PLAYLISTS["biostartvworld"]))


def expand_playlist_urls(
    urls: List[str],
    local_m3u_cache: Dict[str, str],
    root_dir: Path,
    settings: Dict[str, Any],
    visited: Optional[set] = None,
) -> Tuple[List[str], List[str], List[str]]:
    visited = visited if visited is not None else set()
    contents: List[str] = []
    remote_urls: List[str] = []
    fallback_names: List[str] = []

    for u in urls:
        cached_content = resolve_local_ref(u, local_m3u_cache, root_dir)
        if cached_content is not None:
            if cached_content:
                contents.append(cached_content)
            continue

        if u.startswith("local:///"):
            dep_name = u[len("local:///"):].lstrip("/").replace(".m3u", "")
            if dep_name not in visited:
                visited.add(dep_name)
                fallback_names.append(dep_name)
                dep_urls = get_urls_for_type(dep_name, settings)
                sub_contents, sub_remote, sub_fb = expand_playlist_urls(
                    dep_urls, local_m3u_cache, root_dir, settings, visited
                )
                contents.extend(sub_contents)
                remote_urls.extend(sub_remote)
                fallback_names.extend(sub_fb)
            continue

        remote_urls.append(u)

    # Deduplicate remote URLs while preserving order
    dedup_remote: List[str] = []
    seen = set()
    for r in remote_urls:
        if r not in seen:
            seen.add(r)
            dedup_remote.append(r)

    return contents, dedup_remote, fallback_names


def build_playlist(
    playlist_type: str,
    urls: List[str],
    local_m3u_cache: Optional[Dict[str, str]] = None,
    root_dir: Path = ROOT_DIR,
    verify: bool = False,
    settings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    local_m3u_cache = local_m3u_cache or {}
    effective_settings = settings if settings is not None else load_settings(root_dir)
    contents, remote_urls, fallback_names = expand_playlist_urls(
        urls, local_m3u_cache, root_dir, effective_settings, {playlist_type}
    )

    if remote_urls:
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(12, len(remote_urls))) as ex:
            for text in ex.map(fetch_text, remote_urls):
                if text:
                    contents.append(text)

    raw_channels: List[Dict[str, Any]] = []
    for content in contents:
        raw_channels.extend(parse_m3u_or_json_content(content))

    # Preserve exact playlist entries, names, categories, and order
    ordered_entries: List[Dict[str, Any]] = []
    seen_pairs = set()

    for ch in raw_channels:
        clean_name = str(ch.get("name") or "Channel").strip()
        if not clean_name:
            continue
        for s in ch.get("streams") or []:
            if not s:
                continue
            pair_key = (clean_name.lower(), s)
            if pair_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)
            ordered_entries.append({
                "name": clean_name,
                "logo": ch.get("logo") or DEFAULT_LOGO,
                "category": str(ch.get("category") or "Others").strip() or "Others",
                "tvg_id": ch.get("tvg_id") or "",
                "tvg_name": ch.get("tvg_name") or "",
                "tvg_country": ch.get("tvg_country") or "",
                "tvg_language": ch.get("tvg_language") or "",
                "url": s,
                "user_agent": ch.get("user_agent") or "",
                "headers": dict(ch.get("headers") or {}),
                "license_key": ch.get("license_key") or "",
                "license_type": ch.get("license_type") or "",
            })

    if verify and ordered_entries:
        probe_tasks: Dict[str, Tuple[str, Dict[str, str], str]] = {}
        for td in ordered_entries:
            u = td["url"]
            hdrs = td.get("headers") or {}
            ua = td.get("user_agent") or ""
            pkey = f"{u}|||{ua}|||{json.dumps(hdrs, sort_keys=True)}"
            if pkey not in probe_tasks:
                probe_tasks[pkey] = (u, hdrs, ua)

        probe_results: Dict[str, bool] = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=32) as ex:
            future_map = {
                ex.submit(probe_stream_playable, u, hdrs, ua): pkey
                for pkey, (u, hdrs, ua) in probe_tasks.items()
            }
            for fut in concurrent.futures.as_completed(future_map):
                pkey = future_map[fut]
                try:
                    probe_results[pkey] = bool(fut.result())
                except Exception:
                    probe_results[pkey] = False
    else:
        probe_results = {}

    final_channels: List[Dict[str, Any]] = []
    used_ids = set()
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    for ch in ordered_entries:
        u = ch["url"]
        eff_hdrs = ch.get("headers") or {}
        eff_ua = ch.get("user_agent") or ""
        if verify:
            pkey = f"{u}|||{eff_ua}|||{json.dumps(eff_hdrs, sort_keys=True)}"
            if not probe_results.get(pkey, False):
                continue

        base_slug = make_slug(ch["name"])
        cid = base_slug
        counter = 1
        while cid in used_ids:
            cid = f"{base_slug}-{counter}"
            counter += 1
        used_ids.add(cid)

        logo = ch["logo"] if str(ch["logo"]).startswith("http") else DEFAULT_LOGO
        eff_lic_key = ch.get("license_key") or ""
        eff_lic_type = ch.get("license_type") or ""

        detail: Dict[str, Any] = {"url": u}
        if eff_hdrs:
            detail["headers"] = eff_hdrs
        if eff_ua:
            detail["user_agent"] = eff_ua
        if eff_lic_key:
            detail["license_key"] = eff_lic_key
        if eff_lic_type:
            detail["license_type"] = eff_lic_type

        item: Dict[str, Any] = {
            "id": cid,
            "name": ch["name"],
            "logo": logo,
            "cat": ch["category"],
            "category": ch["category"],
            "stream": u,
            "stream_url": u,
            "tracks": [u],
            "track_details": [detail],
            "updated_at": now_iso,
        }
        if ch.get("tvg_id"):
            item["tvg_id"] = ch["tvg_id"]
        if ch.get("tvg_name"):
            item["tvg_name"] = ch["tvg_name"]
        if ch.get("tvg_country"):
            item["tvg_country"] = ch["tvg_country"]
        if ch.get("tvg_language"):
            item["tvg_language"] = ch["tvg_language"]
        if eff_lic_key:
            item["license_key"] = eff_lic_key
        if eff_lic_type:
            item["license_type"] = eff_lic_type
        if eff_ua:
            item["user_agent"] = eff_ua
        if eff_hdrs:
            item["headers"] = eff_hdrs
        final_channels.append(item)

    # Render clean #EXTM3U output preserving exact playlist structure & order
    bd_tz = datetime.timezone(datetime.timedelta(hours=6), name="BST")
    gen_time = datetime.datetime.now(bd_tz).strftime("%A ; %B %d ; %Y at %I:%M:%S %p BST")
    display_name = PLAYLIST_DISPLAY_NAMES.get(playlist_type, f"{playlist_type} - Playlist")

    m3u_lines = [
        "#ℹ️ Playlist Information",
        "#📺 Website Name: Biostar TV World",
        f"#📺 Playlist Name: {display_name}",
        "#🌐 Live TV Website: https://biostartvworld.xyz",
        "#👨‍💻 Developer: MD. Shinha Sarder",
        "#✈️ Telegram Group: t.me/biostartvworld24",
        f"#⏰ Latest Playlist Updated & Generated Time: {gen_time}",
        f"#📊 Total Channels: {len(final_channels)}",
        "#📢 NB: Do not copy playlist url because these playlist url & token number will be auto updated",
        "",
        "#EXTM3U",
        "",
    ]

    for ch in final_channels:
        safe_logo = str(ch["logo"]).replace('"', "'")
        safe_cat = str(ch["category"]).replace('"', "'")
        attrs = [f'#EXTINF:-1']
        if ch.get("tvg_id"):
            attrs.append(f'tvg-id="{str(ch["tvg_id"]).replace(chr(34), chr(39))}"')
        if ch.get("tvg_name"):
            attrs.append(f'tvg-name="{str(ch["tvg_name"]).replace(chr(34), chr(39))}"')
        if ch.get("tvg_country"):
            attrs.append(f'tvg-country="{str(ch["tvg_country"]).replace(chr(34), chr(39))}"')
        if ch.get("tvg_language"):
            attrs.append(f'tvg-language="{str(ch["tvg_language"]).replace(chr(34), chr(39))}"')
        attrs.append(f'tvg-logo="{safe_logo}"')
        attrs.append(f'group-title="{safe_cat}"')
        m3u_lines.append(f'{" ".join(attrs)},{ch["name"]}')

        lic_key = ch.get("license_key")
        lic_type = ch.get("license_type")
        ua = ch.get("user_agent")
        hdrs = ch.get("headers") or {}
        if lic_key:
            m3u_lines.append(f'#KODIPROP:inputstream.adaptive.license_key={lic_key}')
        if lic_type:
            m3u_lines.append(f'#KODIPROP:inputstream.adaptive.license_type={lic_type}')
        if ua:
            m3u_lines.append(f'#EXTVLCOPT:http-user-agent={ua}')
        if hdrs.get("Referer"):
            m3u_lines.append(f'#EXTVLCOPT:http-referrer={hdrs["Referer"]}')
        if hdrs.get("Origin"):
            m3u_lines.append(f'#EXTVLCOPT:http-origin={hdrs["Origin"]}')
        extra_http = {k: v for k, v in hdrs.items() if k not in ("Referer", "Origin")}
        if extra_http:
            m3u_lines.append(f'#EXTHTTP:{json.dumps(extra_http, separators=(",", ":"))}')
        m3u_lines.append(ch["stream"])

    m3u_text = "\n".join(m3u_lines) + "\n"
    return {
        "type": playlist_type,
        "json": final_channels,
        "m3u": m3u_text,
        "count": len(final_channels),
    }


def sync_static_site_files(root_dir: Path = ROOT_DIR) -> None:
    public_dir = root_dir / "public"
    site_dir = public_dir / "site"
    public_dir.mkdir(parents=True, exist_ok=True)
    site_dir.mkdir(parents=True, exist_ok=True)

    copies = [
        (root_dir / "style.css", public_dir / "style.css"),
        (root_dir / "script.js", public_dir / "script.js"),
        (root_dir / "index.html", site_dir / "index.html"),
        (root_dir / "akashgo" / "index.html", site_dir / "akashgo.html"),
        (root_dir / "ayna" / "index.html", site_dir / "ayna.html"),
    ]
    for src, dst in copies:
        if src.exists():
            shutil.copyfile(src, dst)


def generate_all(
    root_dir: Path = ROOT_DIR,
    groups: Optional[List[str]] = None,
    verify: bool = False,
    write_files: bool = False,
) -> Dict[str, Any]:
    settings = load_settings(root_dir)
    sync_static_site_files(root_dir)

    target_groups = groups if groups else GENERATION_ORDER
    local_m3u_cache: Dict[str, str] = {}
    summary: Dict[str, int] = {}
    results: Dict[str, Dict[str, Any]] = {}

    ordered_targets = [g for g in GENERATION_ORDER if g in target_groups] + [
        g for g in target_groups if g not in GENERATION_ORDER
    ]

    for g in ordered_targets:
        urls = get_urls_for_type(g, settings)
        result = build_playlist(
            playlist_type=g,
            urls=urls,
            local_m3u_cache=local_m3u_cache,
            root_dir=root_dir,
            verify=verify,
            settings=settings,
        )
        local_m3u_cache[g] = result["m3u"]
        summary[g] = result["count"]
        results[g] = result

    return {"summary": summary, "results": results}


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate live M3U & JSON playlists dynamically for Biostar TV World.")
    parser.add_argument("--group", "-g", action="append", help="Specific playlist group(s) to generate")
    parser.add_argument("--verify", action="store_true", help="Probe stream URLs")
    parser.add_argument("--sync-only", action="store_true", help="Only sync static HTML/JS/CSS files to public/")
    parser.add_argument("--format", "-f", choices=["m3u", "json", "bundle", "summary"], default="summary", help="Output format")
    parser.add_argument("--stdout", action="store_true", help="Print playlist output to stdout")
    args = parser.parse_args()

    if args.sync_only:
        sync_static_site_files(ROOT_DIR)
        print(json.dumps({"success": True, "synced": True}))
        return 0

    data = generate_all(root_dir=ROOT_DIR, groups=args.group, verify=args.verify, write_files=False)
    if args.stdout and args.group and len(args.group) == 1:
        res = data["results"].get(args.group[0])
        if res:
            if args.format == "m3u":
                sys.stdout.write(res["m3u"])
                return 0
            if args.format == "json":
                sys.stdout.write(json.dumps(res["json"], ensure_ascii=False))
                return 0
            if args.format == "bundle":
                sys.stdout.write(json.dumps({"m3u": res["m3u"], "json": res["json"]}, ensure_ascii=False))
                return 0

    print(json.dumps({"success": True, "generated": data["summary"]}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
