"""Optional read-only comparison of the two captured Chrome sessions using Pillow."""
from pathlib import Path
import json

from PIL import Image


dist = Path(__file__).resolve().parents[1] / "dist"
release = dist / "evidence-0.2.0"
fallback = dist / "fallback-0.2.0" / "dist" / "evidence-0.2.0"
harbor_ink = (48, 85, 92)
stamp_inks = {(40, 100, 81), (25, 70, 88), (162, 55, 43)}


def masks(folder):
    post = Image.open(folder / "04-postcard.png")
    cuts = []
    for j in range(8):
        scene = Image.open(folder / f"03-stop-{j+1}.png")
        live, stamp = set(), set()
        for y in range(36):
            for x in range(36):
                # Sample cell centers in the 96-pixel live mark. Only count
                # opaque ink, excluding the antialiased edge in either image.
                point = (954 + int((x + .5) * 96 / 36), 350 + int((y + .5) * 96 / 36))
                postcard = (608 + j % 4 * 121 + x, 193 + j // 4 * 162 + y)
                if scene.getpixel(point)[:3] == harbor_ink:
                    live.add((x, y))
                if post.getpixel(postcard)[:3] in stamp_inks:
                    stamp.add((x, y))
        cuts.append((live, stamp))
    return cuts


def run(folder):
    return json.loads((folder / "booth.json").read_text(encoding="utf-8"))


proof = {"releaseSha256": run(release)["releaseSha256"],
         "fallbackSha256": run(fallback)["releaseSha256"], "overlap": []}
cuts = masks(release)
for j, (live, stamp) in enumerate(cuts):
    assert live and stamp
    ratios = [len(live & target) / len(live | target) for _, target in cuts]
    assert ratios[j] > max(ratios[:j] + ratios[j + 1:]), (j + 1, ratios)
    proof["overlap"].append({"stop": j + 1, "same": round(ratios[j], 4),
                             "nextClosest": round(sorted(ratios)[-2], 4)})
proof["fallbackHarborPixels"] = [len(live) for live, _ in masks(fallback)]
assert not any(proof["fallbackHarborPixels"])
print(json.dumps(proof, indent=2))
