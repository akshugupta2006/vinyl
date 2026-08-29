# -*- coding: utf-8 -*-
"""
Vinyl Backend - FastAPI
━━━━━━━━━━━━━━━━━━━━━━━
Exclusively calls JioSaavn's internal api.php endpoint.
- Browser-spoofed headers on every request to bypass WAF / 403 blocks.
- Local DES-ECB decryption of encrypted_media_url via pyDes.
- TTL caches on /home (5 min) and /search (2 min).
- Full defensive parsing - every .get() has a safe fallback.
- CORS unrestricted so the Next.js dev server can call freely.
"""

from __future__ import annotations

import asyncio
import base64
import re
from contextlib import asynccontextmanager
from typing import Any, Optional

import httpx
import pyDes
from cachetools import TTLCache
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

# ─── Constants ────────────────────────────────────────────────────────────────

JIOSAAVN_API = "https://www.jiosaavn.com/api.php"
DES_KEY = b"38346591"

# Browser-spoofed headers - essential for bypassing JioSaavn's WAF
BROWSER_HEADERS: dict[str, str] = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/125.0.0.0 Safari/537.36"
    ),
    "Origin": "https://www.jiosaavn.com",
    "Referer": "https://www.jiosaavn.com/",
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "en-US,en;q=0.9,hi;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    "X-Requested-With": "XMLHttpRequest",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    "Sec-Ch-Ua": '"Google Chrome";v="125", "Chromium";v="125", "Not.A/Brand";v="24"',
    "Sec-Ch-Ua-Mobile": "?0",
    "Sec-Ch-Ua-Platform": '"Windows"',
    "Connection": "keep-alive",
}

# Parameters sent with every api.php request
BASE_PARAMS: dict[str, str] = {
    "_format": "json",
    "_marker": "0",
    "api_version": "4",
    "ctx": "web6dot0",
    "cc": "in",
}

# TTL caches
_home_cache: TTLCache = TTLCache(maxsize=4, ttl=300)    # 5 min
_search_cache: TTLCache = TTLCache(maxsize=256, ttl=120) # 2 min

# ─── Lifespan / shared HTTP client ────────────────────────────────────────────

_client: Optional[httpx.AsyncClient] = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _client
    _client = httpx.AsyncClient(
        headers=BROWSER_HEADERS,
        follow_redirects=True,
        timeout=httpx.Timeout(15.0, connect=5.0),
    )
    yield
    await _client.aclose()


# ─── App ──────────────────────────────────────────────────────────────────────

app = FastAPI(title="Vinyl API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Helpers ──────────────────────────────────────────────────────────────────


def decrypt_url(encrypted: str) -> str:
    """
    Decrypt a JioSaavn encrypted_media_url to a usable CDN URL.

    Pipeline:
      1. Base64-decode the encrypted string -> raw bytes
      2. DES-ECB decrypt with key b"38346591" (PKCS5 padded)
      3. Decode UTF-8 and strip whitespace
      4. Upgrade quality suffix (_96.mp4 / _160.mp4) -> _320.mp4
      5. Enforce HTTPS
    """
    try:
        raw_bytes = base64.b64decode(encrypted)
        cipher = pyDes.des(DES_KEY, pyDes.ECB, pad=None, padmode=pyDes.PAD_PKCS5)
        decrypted_bytes = cipher.decrypt(raw_bytes)
        url = decrypted_bytes.decode("utf-8").strip()
        url = re.sub(r"_\d+\.mp4", "_320.mp4", url)
        url = url.replace("http://", "https://")
        return url
    except Exception as exc:
        raise ValueError(f"DES decryption failed: {exc}") from exc


def _safe_str(val: Any, fallback: str = "") -> str:
    """Return val cast to a stripped string, or fallback if falsy."""
    return str(val).strip() if val else fallback


def _safe_list(val: Any) -> list:
    """Return val if it is already a list, else an empty list."""
    return val if isinstance(val, list) else []


def _safe_dict(val: Any) -> dict:
    """Return val if it is already a dict, else an empty dict."""
    return val if isinstance(val, dict) else {}


def parse_track(song: dict) -> dict:
    """
    Normalise a raw JioSaavn song object into a clean, type-safe Track dict.
    Every access uses .get() with a safe fallback - the function never raises.
    """
    if not isinstance(song, dict):
        return {}

    more_info = _safe_dict(song.get("more_info"))
    artist_map = _safe_dict(more_info.get("artistMap"))

    # Artists - primary_artists list, fallback to comma-string
    primary_list = _safe_list(artist_map.get("primary_artists"))
    artists: list[str] = [
        _safe_str(a.get("name"))
        for a in primary_list
        if isinstance(a, dict) and a.get("name")
    ]
    if not artists:
        raw = _safe_str(
            song.get("primary_artists") or more_info.get("primary_artists")
        )
        artists = [a.strip() for a in raw.split(",") if a.strip()]

    # ── Image extraction ─────────────────────────────────────────────────────
    # Priority order (innermost -> outermost) to avoid using the parent
    # container's (album/playlist) cover art:
    #   1. more_info["images"]   – quality array inside track-level more_info
    #   2. more_info["image"]    – single string inside more_info
    #   3. song["image"]         – top-level field (may be parent container art)
    def _pick_image(raw: Any) -> str:
        if isinstance(raw, list):
            chosen = ""
            for obj in raw:
                if isinstance(obj, dict):
                    link = _safe_str(obj.get("link") or obj.get("url"))
                    if link:
                        chosen = link  # last/highest-quality entry wins
            return chosen
        return _safe_str(raw)

    image = (
        _pick_image(song.get("image"))
        or _pick_image(more_info.get("images"))
        or _pick_image(more_info.get("image"))
    )
    # Normalise quality suffix and enforce HTTPS
    for src, dst in [("150x150", "500x500"), ("50x50", "500x500"), ("http://", "https://")]:
        image = image.replace(src, dst)

    # Duration
    try:
        duration = int(more_info.get("duration") or song.get("duration") or 0)
    except (ValueError, TypeError):
        duration = 0

    # Title - JioSaavn uses different keys depending on the endpoint
    title = _safe_str(
        song.get("title") or song.get("song") or song.get("name"),
        "Unknown Title",
    )

    return {
        "id": _safe_str(song.get("id")),
        "title": title,
        "subtitle": _safe_str(song.get("subtitle")),
        "artists": artists,
        "artist_str": ", ".join(artists) if artists else "Unknown Artist",
        "album": _safe_str(more_info.get("album") or song.get("album")),
        "image": image,
        "duration": duration,
        "year": _safe_str(more_info.get("year") or song.get("year")),
        "language": _safe_str(more_info.get("language") or song.get("language")),
        "has_lyrics": str(more_info.get("has_lyrics", "false")).lower() == "true",
        "encrypted_media_url": _safe_str(more_info.get("encrypted_media_url")),
    }


def _extract_song(data: Any, song_id: str) -> Optional[dict]:
    """
    JioSaavn returns song details in several different shapes depending on the
    endpoint and API version.  This function tries every known shape in order.
    Returns the raw song dict or None.
    """
    if not isinstance(data, dict):
        return None

    # Shape 1 - {"<song_id>": {...}}
    if song_id in data and isinstance(data[song_id], dict):
        return data[song_id]

    # Shape 2 - {"songs": [{...}]} or {"songs": {...}}
    songs_raw = data.get("songs")
    if isinstance(songs_raw, list) and songs_raw:
        first = songs_raw[0]
        if isinstance(first, dict):
            return first
    if isinstance(songs_raw, dict) and songs_raw:
        return songs_raw

    # Shape 3 - data itself is the song object
    if data.get("id") or data.get("song"):
        return data

    # Shape 4 - {"song": {...}}
    song_obj = data.get("song")
    if isinstance(song_obj, dict) and song_obj:
        return song_obj

    return None


async def _api_get(params: dict) -> Any:
    """
    Issue a GET to JIOSAAVN_API with the given params merged over BASE_PARAMS.
    Raises httpx.HTTPStatusError on 4xx/5xx.
    """
    merged = {**BASE_PARAMS, **params}
    resp = await _client.get(JIOSAAVN_API, params=merged)
    resp.raise_for_status()
    return resp.json()


async def _search_tracks(query: str, n: int = 15) -> list[dict]:
    """
    Run a search.getResults call and return a list of clean Track dicts.
    Only includes songs that have an encrypted_media_url (i.e. are playable).
    Falls back to [] on any error so asyncio.gather never sees an exception.
    """
    try:
        data = await _api_get(
            {"__call": "search.getResults", "q": query, "n": str(n), "p": "1"}
        )
        raw_results = _safe_list(data.get("results"))
        tracks: list[dict] = []
        for song in raw_results:
            if not isinstance(song, dict):
                continue
            mi = _safe_dict(song.get("more_info"))
            if not _safe_str(mi.get("encrypted_media_url")):
                continue          # skip unplayable items
            track = parse_track(song)
            if track.get("id"):
                tracks.append(track)
        return tracks
    except Exception as exc:
        print(f"[Vinyl] search error for '{query}': {exc}")
        return []


# ─── Routes ───────────────────────────────────────────────────────────────────


@app.get("/health")
async def health():
    return {"status": "ok", "service": "vinyl-api"}


async def _get_playlist_tracks(playlist_id: str, limit: int = 15) -> list[dict]:
    try:
        data = await _api_get({
            "__call": "playlist.getDetails",
            "listid": playlist_id,
        })
    except Exception as exc:
        print(f"[Vinyl] error fetching playlist {playlist_id}: {exc}")
        return []
    
    raw = _safe_list(data.get("list"))
    tracks = []
    for song in raw:
        if not isinstance(song, dict):
            continue
        mi = _safe_dict(song.get("more_info"))
        if not _safe_str(mi.get("encrypted_media_url")):
            continue
        t = parse_track(song)
        if t.get("id"):
            tracks.append(t)
        if len(tracks) >= limit:
            break
    return tracks


@app.get("/home")
async def home():
    """
    Fetch homepage shelves.
    We fetch curated JioSaavn playlists by ID to ensure tracks
    have their original, individual high-res artwork.
    """
    cache_key = "home"
    if cache_key in _home_cache:
        return _home_cache[cache_key]

    shelf_specs = [
        ("47599074", "Trending Now"),
        ("1210453303", "New Songs"),
        ("4144832", "Punjabi Hits"),
        ("171187849", "Haryanvi Hits"),
        ("58057412", "Singers: Arijit Singh"),
        ("247384393", "Singers: Karan Aujla")
    ]

    results = await asyncio.gather(
        *[_get_playlist_tracks(pid, 15) for pid, _ in shelf_specs],
        return_exceptions=True,
    )

    shelves = []
    for (pid, label), tracks in zip(shelf_specs, results):
        if isinstance(tracks, Exception):
            print(f"[Vinyl] shelf '{label}' error: {tracks}")
            tracks = []
        if tracks:
            shelves.append({"title": label, "tracks": tracks})

    response = {"shelves": shelves}
    _home_cache[cache_key] = response
    return response


@app.get("/search")
async def search(q: str, n: int = 20):
    """Full-text track search.  Results cached for 2 minutes."""
    if not q.strip():
        return {"results": [], "query": q, "count": 0}

    cache_key = f"s:{q.lower().strip()}:{n}"
    if cache_key in _search_cache:
        return _search_cache[cache_key]

    tracks = await _search_tracks(q, n)
    result = {"results": tracks, "query": q, "count": len(tracks)}
    _search_cache[cache_key] = result
    return result


@app.get("/suggest")
async def suggest(q: str):
    """Live autocomplete - songs + artists for typeahead dropdowns."""
    if not q.strip():
        return {"suggestions": [], "query": q}

    try:
        data = await _api_get({"__call": "autocomplete.get", "query": q})
    except Exception as exc:
        print(f"[Vinyl] suggest error: {exc}")
        return {"suggestions": [], "query": q}

    suggestions: list[dict] = []

    # Songs
    songs_block = _safe_dict(data.get("songs"))
    for s in _safe_list(songs_block.get("data"))[:6]:
        if not isinstance(s, dict):
            continue
        mi = _safe_dict(s.get("more_info"))
        image = _safe_str(s.get("image")).replace("50x50", "150x150")
        suggestions.append(
            {
                "type": "song",
                "id": _safe_str(s.get("id")),
                "title": _safe_str(s.get("title") or s.get("value")),
                "subtitle": _safe_str(mi.get("singers") or s.get("description")),
                "image": image,
            }
        )

    # Artists
    artists_block = _safe_dict(data.get("artists"))
    for a in _safe_list(artists_block.get("data"))[:3]:
        if not isinstance(a, dict):
            continue
        image = _safe_str(a.get("image")).replace("50x50", "150x150")
        suggestions.append(
            {
                "type": "artist",
                "id": _safe_str(a.get("id")),
                "title": _safe_str(a.get("title") or a.get("value")),
                "subtitle": "Artist",
                "image": image,
            }
        )

    return {"suggestions": suggestions, "query": q}


@app.get("/stream/{song_id}")
async def stream_info(song_id: str, request: Request):
    """
    Resolve a song ID to:
      - stream_url  - decrypted CDN URL (try this first in the browser)
      - proxy_url   - /proxy/{id} fallback served by this server (CORS-safe)

    Decryption: Base64 -> DES-ECB (PKCS5) -> strip -> upgrade quality -> HTTPS.
    """
    try:
        data = await _api_get({"__call": "song.getDetails", "pids": song_id})
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"JioSaavn upstream error: {exc}")

    song = _extract_song(data, song_id)
    if not song:
        raise HTTPException(status_code=404, detail="Song not found in API response")

    mi = _safe_dict(song.get("more_info"))
    encrypted_url = _safe_str(mi.get("encrypted_media_url"))
    if not encrypted_url:
        raise HTTPException(status_code=404, detail="No encrypted_media_url present")

    try:
        cdn_url = decrypt_url(encrypted_url)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to decrypt URL: {exc}")

    # Generate full proxy URL
    scheme = request.url.scheme
    if "up.railway.app" in request.url.hostname or "onrender.com" in request.url.hostname:
        scheme = "https"
    proxy_url = f"{scheme}://{request.url.netloc}/proxy/{song_id}"

    return {
        "stream_url": cdn_url,
        "proxy_url": proxy_url
    }

@app.get("/play/{song_id}")
async def play_redirect(song_id: str, request: Request):
    """
    Direct HTTP 302 redirect to the CDN URL.
    This allows the frontend to set audio.src synchronously, which fixes
    mobile browser restrictions for background auto-playing the next track.
    """
    try:
        data = await _api_get({"__call": "song.getDetails", "pids": song_id})
        song = _extract_song(data, song_id)
        if not song:
            raise HTTPException(status_code=404, detail="Not found")
            
        encrypted_url = _safe_str(_safe_dict(song.get("more_info")).get("encrypted_media_url"))
        cdn_url = decrypt_url(encrypted_url)
        return RedirectResponse(url=cdn_url)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error resolving stream: {exc}")


@app.get("/proxy/{song_id}")
async def proxy_stream(song_id: str, request: Request, dl: int = 0):
    """
    Stream raw audio bytes to the browser.

    - Passes through the Range header so the <audio> element can seek.
    - Adds CORS headers so the browser accepts the response.
    - Used as a fallback when the CDN URL is blocked by CORS policy.
    """
    # Resolve -> decrypt
    try:
        data = await _api_get({"__call": "song.getDetails", "pids": song_id})
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"JioSaavn upstream error: {exc}")

    song = _extract_song(data, song_id)
    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    mi = _safe_dict(song.get("more_info"))
    encrypted_url = _safe_str(mi.get("encrypted_media_url"))
    if not encrypted_url:
        raise HTTPException(status_code=404, detail="No encrypted_media_url present")

    try:
        cdn_url = decrypt_url(encrypted_url)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    # Build upstream request headers
    range_header = request.headers.get("Range")
    upstream_headers: dict[str, str] = {**BROWSER_HEADERS}
    if range_header:
        upstream_headers["Range"] = range_header

    # Probe content-length / content-type without downloading the body
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as probe:
            head = await probe.head(cdn_url, headers=upstream_headers)
        content_type = head.headers.get("content-type", "audio/mpeg")
        content_length = head.headers.get("content-length")
        content_range = head.headers.get("content-range")
    except Exception:
        content_type = "audio/mpeg"
        content_length = None
        content_range = None

    response_headers: dict[str, str] = {
        "Content-Type": content_type,
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
    }
    if content_length:
        response_headers["Content-Length"] = content_length
    if content_range:
        response_headers["Content-Range"] = content_range
        
    if dl == 1:
        response_headers["Content-Disposition"] = f'attachment; filename="track-{song_id}.mp4"'

    status_code = 206 if range_header else 200

    async def byte_stream():
        async with httpx.AsyncClient(
            follow_redirects=True, timeout=httpx.Timeout(60.0, connect=5.0)
        ) as stream_client:
            async with stream_client.stream(
                "GET", cdn_url, headers=upstream_headers
            ) as upstream:
                async for chunk in upstream.aiter_bytes(chunk_size=8192):
                    yield chunk

    return StreamingResponse(
        byte_stream(),
        status_code=status_code,
        headers=response_headers,
    )


@app.get("/radio/{song_id}")
async def radio(song_id: str):
    """
    Return acoustically related tracks for Smart Autoplay.

    Strategy (two-step):
      1. Resolve the seed song's primary artist via song.getDetails.
      2. Search JioSaavn for that artist's songs, exclude the seed track,
         and return up to 10 playable results.

    This guarantees the queue is filled with related content rather than
    literal title-match duplicates from a plain search call.

    Falls back to an empty list on any error so the player degrades gracefully.
    """
    try:
        # ── Step 1: Resolve artist from seed track ────────────────────────────
        detail_data = await _api_get(
            {"__call": "song.getDetails", "pids": song_id}
        )
        seed_song: dict = {}
        if isinstance(detail_data, dict):
            songs_val = detail_data.get("songs")
            if isinstance(songs_val, list) and songs_val:
                seed_song = _safe_dict(songs_val[0])
            elif isinstance(songs_val, dict):
                seed_song = songs_val
            elif song_id in detail_data:
                seed_song = _safe_dict(detail_data[song_id])

        if not seed_song:
            return {"tracks": [], "seed_id": song_id}

        seed_mi = _safe_dict(seed_song.get("more_info"))
        artist_map = _safe_dict(seed_mi.get("artistMap"))
        primary_artists = _safe_list(artist_map.get("primary_artists"))

        # Build artist query: prefer primary artist name, fall back to subtitle
        artist_name = ""
        if primary_artists and isinstance(primary_artists[0], dict):
            artist_name = _safe_str(primary_artists[0].get("name"))
        if not artist_name:
            artist_name = _safe_str(
                seed_mi.get("primary_artists")
                or seed_song.get("subtitle", "").split(" - ")[0]
            ).split(",")[0].strip()

        if not artist_name:
            return {"tracks": [], "seed_id": song_id}

        # ── Step 2: Resolve Artist ID ────────────────────────────────────────
        artist_id = ""
        search_artist = await _api_get(
            {"__call": "search.getArtistResults", "q": artist_name, "n": "1", "p": "1"}
        )
        for r in _safe_list(search_artist.get("results")):
            if isinstance(r, dict) and r.get("id"):
                artist_id = _safe_str(r.get("id"))
                break
        
        if not artist_id:
            return {"tracks": [], "seed_id": song_id}

        # ── Step 3: Fetch Artist Top Songs (Concurrently fetch pages 1, 2, 3) ───
        async def fetch_page(p: int):
            try:
                res = await _api_get(
                    {"__call": "artist.getArtistMoreSong", "artistId": artist_id, "p": str(p), "n": "15"}
                )
                if isinstance(res, dict):
                    ts = res.get("topSongs")
                    if isinstance(ts, dict):
                        return _safe_list(ts.get("songs"))
                    elif isinstance(ts, list):
                        return ts
            except Exception:
                pass
            return []

        pages = await asyncio.gather(fetch_page(1), fetch_page(2), fetch_page(3))
        raw_results = []
        for p in pages:
            raw_results.extend(p)

        tracks: list[dict] = []
        seen_ids: set[str] = {song_id}
        seen_titles: set[str] = set()

        seed_title = seed_song.get("title", "").lower()
        # Clean seed title for fuzzy matching (remove remix, feat, etc)
        seed_clean = seed_title.split("(")[0].split("-")[0].strip()

        for song in raw_results:
            if not isinstance(song, dict):
                continue
            mi = _safe_dict(song.get("more_info"))
            if not _safe_str(mi.get("encrypted_media_url")):
                continue
            track = parse_track(song)
            tid = track.get("id", "")
            ttitle = track.get("title", "").lower()
            
            if not tid or tid in seen_ids or ttitle in seen_titles:
                continue
            
            # Fuzzy match to prevent "Boom Shaka" vs "BOOM SHAKALAKA"
            if len(seed_clean) > 3 and (seed_clean in ttitle or ttitle in seed_clean):
                continue
                
            seen_ids.add(tid)
            seen_titles.add(ttitle)
            tracks.append(track)
            if len(tracks) >= 20:
                break

        # Shuffle slightly to make it feel like radio
        import random
        random.shuffle(tracks)
        
        return {"tracks": tracks[:20], "seed_id": song_id, "artist": artist_name}

    except Exception as exc:
        print(f"[Vinyl] radio error for {song_id}: {exc}")
        return {"tracks": [], "seed_id": song_id}
