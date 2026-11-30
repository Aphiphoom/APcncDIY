#!/usr/bin/env python3
"""Publish the highest AP Cabinet Pro RBZ asset from the fixed GitHub release."""

import io
import json
import zipfile
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


REPO = "Aphiphoom/APcncDIY"
TAG = "AP_Cabinet_Pro"
ASSET_NAME = re.compile(r"^AP_Cabinet_Pro_V(\d+)\.(\d+)\.(\d+)\.rbz$")
METADATA = Path("version.json")


def api_json(url):
    token = os.environ["GITHUB_TOKEN"]
    request = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "apcncdiy-version-sync",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def version_tuple(value):
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", str(value))
    if not match:
        raise ValueError(f"Invalid version: {value!r}")
    return tuple(map(int, match.groups()))


def validate_release_asset(asset, version):
    # Validate the actual uploaded bytes, not the filename or asset size alone.
    request = urllib.request.Request(
        asset["browser_download_url"],
        headers={"User-Agent": "apcncdiy-version-sync"},
    )
    limit = 100 * 1024 * 1024
    if not 0 < asset["size"] <= limit:
        raise RuntimeError("RBZ exceeds validation size limit")
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = response.read(limit + 1)
    if len(payload) != asset["size"]:
        raise RuntimeError("RBZ download size mismatch")
    try:
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            files = [item for item in archive.infolist() if not item.is_dir()]
            names = [item.filename for item in files]
            if len(set(name.casefold() for name in names)) != len(names):
                raise RuntimeError("RBZ contains duplicate paths")
            if any(name.startswith("/") or "\\" in name or
                   ".." in name.split("/") for name in names):
                raise RuntimeError("RBZ contains unsafe paths")
            if sum(item.file_size for item in files) > 300 * 1024 * 1024:
                raise RuntimeError("RBZ expanded size exceeds validation limit")
            if archive.testzip() is not None:
                raise RuntimeError("RBZ CRC validation failed")
            # The root SketchUp registration loader is intentionally readable.
            # All Ruby implementation files under the plugin must be encrypted.
            required = {
                "ap_cabinet_pro/main.rbe",
                "ap_cabinet_pro/core/builder.rbe",
                "ap_cabinet_pro/ui/manual_fitting_tool.rbe",
            }
            missing = required.difference(names)
            if missing:
                raise RuntimeError("Missing encrypted Ruby modules: " + ", ".join(sorted(missing)))
            plain = [name for name in names
                     if name.lower().endswith((".rb", ".rbs")) and name != "ap_cabinet_pro.rb"]
            if plain:
                raise RuntimeError("Unencrypted Ruby files: " + ", ".join(plain[:10]))
            for name in names:
                if name.lower().endswith(".rbe"):
                    with archive.open(name) as module:
                        prefix = module.read(512)
                    if len(prefix) < 16 or prefix.lstrip().startswith(
                        (b"require ", b"require_relative ", b"module ", b"class ", b"#")
                    ):
                        raise RuntimeError("Invalid or plaintext-looking RBE: " + name)
            loader = archive.read("ap_cabinet_pro.rb").decode("utf-8")
            match = re.search(r"(?m)^\s*VERSION\s*=\s*['\"](\d+\.\d+\.\d+)['\"]", loader)
            if not match or match.group(1) != version:
                raise RuntimeError("RBZ internal VERSION does not match asset name")
    except (zipfile.BadZipFile, OSError, KeyError, UnicodeError) as exc:
        raise RuntimeError("Invalid release RBZ: " + str(exc)) from exc
    print(f"RBZ structural encryption validation passed: {version}")


def main():
    release = api_json(f"https://api.github.com/repos/{REPO}/releases/tags/{TAG}")
    if release.get("draft") or release.get("prerelease"):
        raise RuntimeError("The target release must be published and non-prerelease")

    assets = []
    page = 1
    while True:
        batch = api_json(
            f"https://api.github.com/repos/{REPO}/releases/{release['id']}/assets?per_page=100&page={page}"
        )
        assets.extend(batch)
        if len(batch) < 100:
            break
        page += 1

    candidates = []
    for asset in assets:
        match = ASSET_NAME.fullmatch(asset.get("name", ""))
        if not match or asset.get("state") != "uploaded" or asset.get("size", 0) <= 0:
            continue
        expected = f"https://github.com/{REPO}/releases/download/{TAG}/{asset['name']}"
        if asset.get("browser_download_url") != expected:
            continue
        candidates.append((tuple(map(int, match.groups())), asset))

    if not candidates:
        raise RuntimeError("No completed, correctly named AP Cabinet Pro RBZ asset found")

    newest_version, asset = max(candidates, key=lambda item: item[0])
    current = json.loads(METADATA.read_text(encoding="utf-8"))
    old_version = version_tuple(current["latest_version"])
    if newest_version < old_version:
        print("Release is older than version.json; refusing to downgrade")
        return

    # Preserve the release filename's zero-padded version (e.g. 2.2.009).
    version = asset["name"][len("AP_Cabinet_Pro_V"):-len(".rbz")]
    validate_release_asset(asset, version)
    desired = {
        "latest_version": version,
        "file_name": asset["name"],
        "download_url": asset["browser_download_url"],
        "release_url": release["html_url"],
    }
    if newest_version > old_version:
        created = asset.get("created_at") or datetime.now(timezone.utc).isoformat()
        desired["published_at"] = created[:10]
        desired["notes"] = f"AP Cabinet Pro V{version} พร้อมดาวน์โหลดและอัปเดต"

    if all(current.get(key) == value for key, value in desired.items()):
        print(f"Already up to date: {version}")
        return
    current.update(desired)
    METADATA.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated version.json to {version}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, urllib.error.HTTPError, urllib.error.URLError, RuntimeError) as exc:
        print(f"Release sync failed: {exc}", file=sys.stderr)
        sys.exit(1)
