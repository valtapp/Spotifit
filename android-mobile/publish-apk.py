"""Creates (or updates) the Android release and uploads the APK as a raw file.

GitHub stores the request body as the asset, so the APK must be sent as the body
itself. Wrapping it in multipart/form-data stores that wrapper instead, and the
phone then refuses to install the file.
"""

import json
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

REPO = "valtapp/nartya-updates"
TAG = "spotifit-android-v2.2.0"
APK = Path(
    "C:/Users/valla/Documents/Windows/Spotifit/android-mobile/app/build/outputs/apk/debug/app-debug.apk"
)
NAME = "Spotifit-Android-2.2.0.apk"
NOTES = (
    "Spotifit pour Android : la meme application que sur PC (accueil, recherche, "
    "albums, playlists, paroles) avec lecture audio YouTube. APK a installer "
    "directement, sans Play Store."
)


def token() -> str:
    out = subprocess.run(
        ["git", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    for line in out.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("no github token")


def call(method: str, url: str, data: bytes = b"", content_type: str = "application/json"):
    req = urllib.request.Request(
        url,
        data=data if method in {"POST", "PATCH"} else None,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "Content-Type": content_type,
            "User-Agent": "spotifit-release",
        },
    )
    with urllib.request.urlopen(req) as response:
        body = response.read()
    return json.loads(body) if body else None


TOKEN = token()
api = f"https://api.github.com/repos/{REPO}"
payload = json.dumps(
    {
        "tag_name": TAG,
        "name": "Spotifit Android 2.2.0",
        "body": NOTES,
        "draft": False,
        "prerelease": False,
    }
).encode()

try:
    release = call("POST", f"{api}/releases", payload)
except urllib.error.HTTPError as error:
    if error.code != 422:
        raise
    release = call("GET", f"{api}/releases/tags/{TAG}")

print("release", release["id"])

for asset in release.get("assets", []):
    if asset["name"] == NAME:
        call("DELETE", f"{api}/releases/assets/{asset['id']}")
        print("removed old asset", asset["id"])

uploaded = call(
    "POST",
    f"https://uploads.github.com/repos/{REPO}/releases/{release['id']}/assets?name={NAME}",
    APK.read_bytes(),
    "application/vnd.android.package-archive",
)
print(uploaded["browser_download_url"], uploaded["size"], uploaded.get("state"))
