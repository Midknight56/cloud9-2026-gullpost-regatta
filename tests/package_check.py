"""Compare a finished booth ZIP against the served folder and its source files."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import json
import re
import sys

if sys.argv[1:] not in ([], ["--extract"], ["--manifest"]):
    sys.exit("Usage: python tests/package_check.py [--extract | --manifest]")
root = Path(__file__).resolve().parents[1]
version = re.search(r'config/version="([^"]+)"', (root / "project.godot").read_text()).group(1)
release = root / "dist" / ("gullpost-" + version)
archive = release.with_name(release.name + "-offline.zip")
engine = {"index.html", "index.js", "index.wasm", "index.pck", "index.png",
          "index.audio.worklet.js", "index.audio.position.worklet.js"}
booth = {"board.html", "board.js", "booth-guide.html", "booth.json", "booth-logic.js", "Fredoka-500.woff2", "Fredoka-600.woff2",
         "Fredoka-700.woff2", "FONT-LICENSES.txt", "GODOT-NOTICES.txt", "gull-stand.png", "harbor-plate.jpg", "launch.js", "LilitaOne.woff2",
         "mascot-cheer.png", "mascot-gasp.png", "mascot-wink.png", "postcard.html", "postcard.js", "postmark.svg", "qrcodegen.js",
         "score-bridge.js", "serve.py", "site.css", "Start-Booth.cmd"}
notices = {"LICENSE", "THIRD-PARTY-NOTICES.md"}
expected = engine | booth | notices
files = []
with ZipFile(archive) as package:
    assert set(package.namelist()) == expected and len(package.infolist()) == len(expected)
    assert set(p.name for p in release.iterdir()) == expected
    assert package.testzip() is None
    for name in sorted(expected):
        data = package.read(name)
        assert data and data == (release / name).read_bytes(), name
        files.append({"name": name, "bytes": len(data), "sha256": sha256(data).hexdigest()})
        if name in booth | notices:
            source = root / "booth" if name in booth else root
            assert data == (source / name).read_bytes(), name
        if name in {"index.html", "score-bridge.js", "booth-guide.html"}:
            assert version.encode() in data, name
    assert package.read("index.wasm").startswith(b"\0asm")
    for name in ("index.html", "board.html", "booth-guide.html"):
        assert b"operator" not in package.read(name).lower(), name
    assert b'href="board.html"' in package.read("booth-guide.html")
    assert b"clear scores" not in package.read("booth-guide.html").lower()
    assert b"?operator=1" not in b"".join(package.read(name) for name in booth | notices)
    pack = package.read("index.pck")
    assert pack.startswith(b"GDPC")
    prints = ("gull", "wing", "bay", "quay", "piles", "hull", "landmarks")
    for print_name in prints:
        filename = print_name + ".svg"
        present = (root / "art" / filename).exists()
        assert (filename.encode() in pack) == present, filename
        if not present:
            assert root.name in {"fallback-" + version, "bare-" + version}, filename
    assert not any(tag in pack for tag in (b"_00001_.png", b"workflow_sha256", b"art-20261213"))
    for excluded in (b"private/", b"node_modules/", b"tests/", b"submission/", b"dist/"):
        assert excluded not in pack, excluded
    if sys.argv[1:] == ["--extract"]:
        target = release.parent / ("extract-" + version)
        assert not target.is_symlink() and target.resolve().parent == release.parent.resolve()
        assert not target.exists() or all(
            f.is_file() and not f.is_symlink() and f.name in expected for f in target.iterdir()
        )
        package.extractall(target)
        assert all((target / name).read_bytes() == package.read(name) for name in expected)
digest = sha256(archive.read_bytes()).hexdigest()
if sys.argv[1:] == ["--manifest"]:
    print(json.dumps({"archive": archive.name, "releaseSha256": digest,
                      "archiveBytes": archive.stat().st_size, "files": files}, indent=2))
else:
    print(f"{len(expected)} release files checked, {archive.stat().st_size} bytes")
    print(digest, archive.name)
