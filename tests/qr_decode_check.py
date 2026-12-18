import sys

try:
	import cv2
except ImportError:
	print("SKIP no cv2")
	sys.exit(0)

import numpy as np


def main():
	if len(sys.argv) != 3:
		print("usage: qr_decode_check.py MATRIX_FILE EXPECTED_TEXT", file=sys.stderr)
		return 2

	with open(sys.argv[1], "r", encoding="ascii") as matrix_file:
		rows = matrix_file.read().splitlines()
	if not rows or any(len(row) != len(rows) or set(row) - {"0", "1"} for row in rows):
		print("invalid QR matrix", file=sys.stderr)
		return 2

	modules = np.array([[character == "1" for character in row] for row in rows], dtype=np.uint8)
	modules = np.pad(modules, 4, mode="constant", constant_values=0)
	pixels = np.kron(modules, np.ones((10, 10), dtype=np.uint8))
	image = (1 - pixels) * 255
	decoded, _, _ = cv2.QRCodeDetector().detectAndDecode(image)
	if decoded != sys.argv[2]:
		print("QR decode mismatch", file=sys.stderr)
		return 1
	print("OK")
	return 0


if __name__ == "__main__":
	sys.exit(main())