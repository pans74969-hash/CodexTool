"""Download an iOS developer image into a caller-selected directory."""
import argparse
import hashlib
import http.client
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

REVISION = "a1020f81b6429f5ce40408cbe21c690512b613b5"

REPO = "doronz88/DeveloperDiskImage"
SOURCES = (
    ("GitHub Raw", f"https://raw.githubusercontent.com/{REPO}/{REVISION}/{{folder}}/{{name}}"),
    ("jsDelivr", f"https://cdn.jsdelivr.net/gh/{REPO}@{REVISION}/{{folder}}/{{name}}"),
    ("GitHub API", f"https://api.github.com/repos/{REPO}/contents/{{folder}}/{{name}}?ref={REVISION}"),
)
PERSONALIZED = {
    "BuildManifest.plist": "3c4eee2be4a0a853044dc32dbbd62699302b1dfd317aaf4f1cf36368b7639bb0",
    "Image.dmg": "0de55b0ccde9d5790c9c9f4e1a413225443fce7ea75acb503aca11e7d8156646",
    "Image.dmg.trustcache": "f0fb56da2829f69b8aae113584349635738e68d77c82a726ed72040890f16bf4",
}


CRYPTEX = {
    "BuildManifest.plist": "537391eb2f37e604fc693f422c1568af97220067853e663391ba3e8258569d6e",
    "Image.dmg": "500d4139f7963650e6c796d950267ed38909e7d183ad26bba073257529bfe173",
    "Image.dmg.trustcache": "2719aa3f1c99245432512116fb8a56d55ec224c706e545772d4c17c1233ac475",
    "Image.dmg.cryptex_info": "0180ee20ce5daa7978fe38f24c742361726789ea6af82c3c1d2afc480734a531",
    "Image.dmg.root_hash": "5f3281961396be5fe008e11641ffc25c7db24c11d3789ff0c4ff0fa6d47b94ca",
}
IMAGES = {"cryptex": CRYPTEX, "personalized": PERSONALIZED}


def digest(path):
    checksum = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            checksum.update(block)
    return checksum.hexdigest()


def console_progress(message, transient=False):
    print(message, file=sys.stderr, flush=True)


def download(directory, progress=console_progress, *, image_type="personalized"):
    directory.mkdir(parents=True, exist_ok=True)
    folder = f"PersonalizedImages/Xcode_iOS_DDI_{image_type.capitalize()}"
    for name, expected in IMAGES[image_type].items():
        target = directory / name
        if target.is_file() and digest(target) == expected:
            progress(f"复用已校验的 {name}")
            continue
        with tempfile.TemporaryDirectory(dir=directory) as staging:
            partial = Path(staging) / name
            failures = []
            for source, template in SOURCES:
                offset = partial.stat().st_size if partial.exists() else 0
                label = f"{name} · {source}"
                progress(f"正在连接 {label}（已有 {offset / 1048576:.2f} MiB）")
                headers = {"Accept": "application/vnd.github.raw+json"} if source == "GitHub API" else {}
                if offset:
                    headers["Range"] = f"bytes={offset}-"
                request = urllib.request.Request(template.format(name=name, folder=folder), headers=headers)
                try:
                    with urllib.request.urlopen(request, timeout=20) as response:
                        if response.status == 206:
                            if not response.headers.get("Content-Range", "").startswith(f"bytes {offset}-"):
                                raise ValueError("续传起点不匹配")
                        else:
                            offset = 0
                        length = response.headers.get("Content-Length")
                        total = offset + int(length) if length else None
                        received = offset
                        last = 0
                        with partial.open("ab" if offset else "wb") as output:
                            while block := response.read1(128 * 1024):
                                output.write(block)
                                received += len(block)
                                now = time.monotonic()
                                if now - last >= 1 or received == total:
                                    size = f"{received / 1048576:.2f} MiB"
                                    if total:
                                        size += f" / {total / 1048576:.2f} MiB（{received / total:.0%}）"
                                    progress(f"正在下载 {label} · {size}", transient=True)
                                    last = now
                        if total and received < total:
                            raise OSError("传输提前结束")
                except (OSError, http.client.HTTPException, ValueError) as exc:
                    failures.append(f"{source}: {exc}")
                else:
                    if digest(partial) == expected:
                        partial.replace(target)
                        progress(f"{name} 校验完成")
                        break
                    partial.unlink()
                    failures.append(f"{source}: SHA-256 校验失败")
                progress(f"{name} 下载失败 · {failures[-1]}")
            else:
                raise RuntimeError(f"{name} 所有下载源均失败：" + "；".join(failures))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--type", choices=IMAGES, default="personalized")
    args = parser.parse_args()
    directory = args.destination.resolve()
    download(directory, image_type=args.type)
    print(directory)
