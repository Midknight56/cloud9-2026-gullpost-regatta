"""Compare three booth captures at rendered size. All input images are read-only."""
from hashlib import sha256
from pathlib import Path
import json

from PIL import Image


dist = Path(__file__).resolve().parents[1] / "dist"
release = dist / "evidence-0.3.0"
fallback = dist / "fallback-0.3.0" / "dist" / "evidence-0.3.0"
bare = dist / "bare-0.3.0" / "dist" / "evidence-0.3.0"
harbor_ink = (48, 85, 92)
stamp_inks = {(40, 100, 81), (25, 70, 88), (162, 55, 43)}


def luma(rgb):
    return 299 * rgb[0] + 587 * rgb[1] + 114 * rgb[2]


def masks(folder, matte=None):
    post = Image.open(folder / "04-postcard.png")
    cuts = []
    for j in range(8):
        scene = Image.open(folder / f"03-stop-{j+1}.png")
        left, top = 608 + j % 4 * 121, 193 + j // 4 * 162
        if matte is not None:
            # Compare grayscale silhouettes at half coverage as well as the
            # original full-ink test. The 36 px print has softer edges.
            ground = Image.open(matte / f"03-stop-{j+1}.png")
            shades = {post.getpixel((left+x, top+y))[:3] for x in range(36) for y in range(36)}
            ink, = shades & stamp_inks
            paper = (243, 223, 173)
            assert paper in shades
        live, stamp = set(), set()
        for y in range(36):
            for x in range(36):
                # Sample cell centers in the 96-pixel live mark.
                point = (954 + int((x + .5) * 96 / 36), 350 + int((y + .5) * 96 / 36))
                coast = scene.getpixel(point)[:3]
                print_rgb = post.getpixel((left+x, top+y))[:3]
                live_ink = coast == harbor_ink
                stamp_ink = print_rgb in stamp_inks
                if matte is not None:
                    live_ink = 2*luma(coast) <= luma(harbor_ink) + luma(ground.getpixel(point))
                    stamp_ink = 2*luma(print_rgb) <= luma(ink) + luma(paper)
                if live_ink:
                    live.add((x, y))
                if stamp_ink:
                    stamp.add((x, y))
        cuts.append((live, stamp))
        scene.close()
        if matte is not None:
            ground.close()
    post.close()
    return cuts


def run(folder):
    report = json.loads((folder / "booth.json").read_text(encoding="utf-8"))
    archive = folder.parent / "gullpost-0.3.0-offline.zip"
    assert report["releaseSha256"] == sha256(archive.read_bytes()).hexdigest()
    assert report["extracted"] and not any(report[k] for k in ("external", "pageErrors", "consoleErrors"))
    return report


def palette(folder):
    # Check the published pictures, not just the artwork present in the pack.
    def count(im, box, rgb):
        x0, y0, x1, y1 = box
        ink = tuple(bytes.fromhex(rgb))
        return sum(im.getpixel((x, y))[:3] == ink for y in range(y0, y1) for x in range(x0, x1))

    with Image.open(folder / "01-attract.png") as title:
        counts = {"titleGull": count(title, (735, 14, 962, 185), "fff7df"),
                  "titleWing": count(title, (735, 14, 962, 185), "f9eac4")}
    with Image.open(folder / "03-stop-1.png") as first:
        counts.update({
            "perchGull": count(first, (570, 0, 665, 62), "fff7df"),
            "bay": count(first, (0, 0, 100, 12), "a6d6d6"),
            "facing": count(first, (0, 530, 278, 542), "f3b158"),
            "timbers": count(first, (0, 553, 226, 611), "294051"),
            "keel": count(first, (218, 562, 1120, 619), "152e49")
        })
    return counts


def rail(file, practice=False):
    # Span across the fixed top edge. The middle of a contact ring may
    # obscure some pixels, so use the two ends instead of counting white.
    with Image.open(file) as im:
        assert im.size == (1280, 775)

        def endpoints(y, ink):
            xs = [x for x in range(100, 1150) if im.getpixel((x, y))[:3] == ink]
            assert xs, (file, y)
            return xs[-1] - xs[0] + 1, (xs[0] + xs[-1]) / 2

        width, center = endpoints(545, (255, 250, 240))
        ticks, hatch = endpoints(550, (251, 200, 115))
        assert width == (270 if practice else 210), (file, width)
        # The tick strokes straddle the exact simulation boundaries.
        assert ticks in ((81, 82) if practice else (61, 62)), (file, ticks)
        assert abs(hatch - center) <= .5, (file, center, hatch)
        return {"whiteSpan": width, "amberSpan": ticks, "centerDelta": abs(hatch - center)}


proof = {"releaseSha256": run(release)["releaseSha256"],
         "fallbackSha256": run(fallback)["releaseSha256"], "bareSha256": run(bare)["releaseSha256"],
         "overlap": [], "grayscale": [], "ink": {}, "rail": {}, "captures": {}}
for key, folder in (("release", release), ("withoutAtlas", fallback), ("withoutPrints", bare)):
    names = ["01-attract.png", "04-postcard.png"] + [f"03-stop-{j}.png" for j in range(1, 9)]
    if folder == release:
        names.append("11-timeout.png")
    proof["captures"][key] = {name: sha256((folder / name).read_bytes()).hexdigest() for name in names}
    counts = palette(folder)
    if folder == bare:
        assert not any(counts.values()), counts
    else:
        assert min(counts.values()) >= 25, counts
    proof["ink"][key] = counts
    proof["rail"][key] = [rail(folder / f"03-stop-{j}.png") for j in range(1, 9)]
proof["practiceRail"] = rail(release / "11-timeout.png", True)
for key, cuts in (("overlap", masks(release)), ("grayscale", masks(release, fallback))):
    for j, (live, stamp) in enumerate(cuts):
        assert live and stamp
        ratios = [len(live & target) / len(live | target) for _, target in cuts]
        assert ratios[j] > max(ratios[:j] + ratios[j + 1:]), (j + 1, ratios)
        proof[key].append({"stop": j + 1, "same": round(ratios[j], 4),
                           "nextClosest": round(sorted(ratios)[-2], 4)})
proof["fallbackHarborPixels"] = [len(live) for live, _ in masks(fallback)]
assert not any(proof["fallbackHarborPixels"])
assert not any(live for live, _ in masks(bare))
print(json.dumps(proof, indent=2))
