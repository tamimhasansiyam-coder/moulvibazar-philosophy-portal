#!/usr/bin/env python3
"""Download Supabase Storage objects using the authenticated Storage API."""
import json, os, pathlib, sys, time, urllib.parse, urllib.request

BASE = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
OUT = pathlib.Path("storage-backup")
OUT.mkdir(parents=True, exist_ok=True)
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
manifest = {"supabase_url": BASE, "buckets": [], "objects": [], "created_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

def request_json(url, method="GET", payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    headers = dict(HEADERS)
    if data is not None: headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=120) as response:
        return json.loads(response.read().decode())

def safe_path(value):
    p = pathlib.PurePosixPath(value)
    if p.is_absolute() or ".." in p.parts:
        raise RuntimeError(f"Unsafe Storage object path: {value!r}")
    return p

def download(bucket, object_path, destination):
    b = urllib.parse.quote(bucket, safe="")
    p = urllib.parse.quote(object_path, safe="/")
    req = urllib.request.Request(f"{BASE}/storage/v1/object/authenticated/{b}/{p}", headers=HEADERS)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(req, timeout=300) as response, destination.open("wb") as target:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk: break
            target.write(chunk)

def main():
    buckets = request_json(f"{BASE}/storage/v1/bucket")
    if not isinstance(buckets, list): raise RuntimeError("Unexpected bucket-list response")
    print(f"Storage buckets found: {len(buckets)}")
    for info in buckets:
        bucket = info["name"]
        manifest["buckets"].append(info)
        print(f"Scanning bucket: {bucket}")
        seen = set()
        def scan(prefix=""):
            if prefix in seen: return
            seen.add(prefix)
            offset = 0
            while True:
                url = f"{BASE}/storage/v1/object/list/{urllib.parse.quote(bucket, safe='')}"
                entries = request_json(url, "POST", {"prefix": prefix, "limit": 1000, "offset": offset, "sortBy": {"column": "name", "order": "asc"}})
                if not isinstance(entries, list): raise RuntimeError(f"Unexpected listing for {bucket}/{prefix}")
                for entry in entries:
                    name = entry.get("name")
                    if not name: continue
                    if entry.get("id") is None and not entry.get("metadata"):
                        scan(prefix + name + "/")
                        continue
                    relative = safe_path(prefix + name)
                    target = OUT / bucket / pathlib.Path(*relative.parts)
                    download(bucket, str(relative), target)
                    manifest["objects"].append({"bucket": bucket, "name": str(relative), "size_bytes": target.stat().st_size, "metadata": entry.get("metadata"), "updated_at": entry.get("updated_at"), "created_at": entry.get("created_at")})
                    print(f"Downloaded {bucket}/{relative}")
                if len(entries) < 1000: break
                offset += len(entries)
        scan()
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Storage backup complete: {len(manifest['objects'])} objects in {len(manifest['buckets'])} buckets.")

if __name__ == "__main__":
    try: main()
    except Exception as exc:
        print(f"::error::Storage backup failed: {exc}", file=sys.stderr)
        raise
