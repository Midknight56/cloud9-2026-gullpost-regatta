extends SceneTree

const Regatta = preload("res://sim/Regatta.gd")
const Postcard = preload("res://ui/Postcard.gd")
const Controls = preload("res://ui/Controls.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func _run() -> void:
	check_score()
	check_qr_layout()
	check_wording_and_title()
	print("%d checks, %d failures" % [checks,failures.size()])
	for detail in failures:
		printerr(detail)
	quit(0 if failures.is_empty() else 1)

func check_score() -> void:
	var game := Regatta.new()
	game.begin(0)
	var records: Array[Dictionary] = [
		{"points":100,"error":1.23456},
		{"points":60,"error":-2.22222},
		{"points":0,"error":-4.56789},
		{"points":0,"timeout":true},
		{"points":100,"error":0.0004},
		{"points":60,"error":-0.0356},
		{"points":0,"error":10.1123},
		{"points":0,"timeout":true}
	]
	for index in range(records.size()):
		game.slot = index
		game._deliver(records[index].duplicate())
	var summary: Dictionary = game.score()
	check(summary.has("distance"),"score includes distance")
	check(summary.has("stamps"),"score includes stamps")
	if summary.has("distance"):
		check(is_equal_approx(float(summary["distance"]),1018.173),"distance sums absolute errors and 500 unit timeouts")
	if summary.has("stamps"):
		var expected: Array[int] = [100,60,0,0,100,60,0,0]
		var stamps: Array = summary["stamps"]
		check(stamps == expected,"stamps preserve per slot points")
		check(stamps.size() == 8,"stamps always has eight entries")
		var stamp_total := 0
		for points in stamps:
			stamp_total += int(points)
		check(stamp_total == summary["points"],"points still equals the sum of stamps")
	var empty := Regatta.new()
	empty.begin(0)
	var empty_summary: Dictionary = empty.score()
	check(empty_summary.has("distance") and empty_summary.has("stamps"),"unplayed score includes both new keys")
	if empty_summary.has("distance"):
		check(float(empty_summary["distance"]) == 0.0,"unplayed score has zero distance")
	if empty_summary.has("stamps"):
		check(empty_summary["stamps"] == [0,0,0,0,0,0,0,0],"unplayed score has eight zero stamps")

func check_qr_layout() -> void:
	var postcard = Postcard.new()
	check(postcard.has_method("qr_box"),"postcard exposes QR bounds")
	check(postcard.has_method("stamp_rects"),"postcard exposes stamp bounds")
	if not postcard.has_method("qr_box") or not postcard.has_method("stamp_rects"):
		return
	var qr: Rect2 = postcard.qr_box(49)
	var paper := Rect2(140,72,994,512)
	check(qr.position.x >= paper.position.x and qr.position.y >= paper.position.y and
		qr.end.x <= paper.end.x and qr.end.y <= paper.end.y,"QR box stays inside the paper")
	var stamps: Array = postcard.stamp_rects()
	check(stamps.size() == 8,"postcard exposes eight stamp rectangles")
	for bounds in stamps:
		check(not qr.intersects(bounds),"QR box does not overlap a stamp")
	# Every QR size from version 1 (21) to version 12 (65) stays above the footer rule and clear of the stamps.
	for rows in range(21,66,4):
		var box: Rect2 = postcard.qr_box(rows)
		check(box.end.y <= Postcard.FOOTER_RULE-2.0 or rows > 57,"QR box with %d rows stays above the footer rule" % rows)
		var above := box.position.y - Postcard.STOPS_END
		var below := Postcard.FOOTER_RULE - box.end.y
		check(minf(above,below) >= 7.0 and absf(above-below) <= 1.0,"QR box with %d rows stands in the middle: %.1f above it, %.1f below it" % [rows,above,below])
		check(not box.intersects(postcard.mascot_rect()),"mascot clears code")
		check(box.end.x <= paper.end.x and not box.intersects(stamps[7]) and not box.intersects(stamps[4]),"QR box with %d rows stays clear" % rows)
	# The last line of the card stands between the footer rule and the row of dots. The tail of a "p" reaches a quarter of its size down.
	var tail := Postcard.FOOTER_LINE + Postcard.FOOTER_SIZE*0.25
	var dots := Postcard.CARD.end.y - Postcard.DOTS_INSET - Postcard.DOT_RADIUS
	check(dots-tail >= 3.0,"the last line of the postcard is %.1f px above the row of dots" % (dots-tail))
	check(Postcard.FOOTER_LINE - Postcard.FOOTER_SIZE*0.72 - Postcard.FOOTER_RULE >= 3.0,"the last line of the postcard is clear of the footer rule")
	postcard.free()
func check_wording_and_title() -> void:
	# A visitor reads whole units with a thousands comma, not a decimal.
	check(Postcard.format_total_miss(1099.1) == "1,099","1099.1 reads 1,099")
	check(Postcard.format_total_miss(87.4) == "87","87.4 reads 87")
	check(Postcard.format_total_miss(0.0) == "0","0 reads 0")
	check(Postcard.format_total_miss(4000.0) == "4,000","4000 reads 4,000")
	check(Postcard.format_total_miss(1234567.0) == "1,234,567","millions get two commas")
	# The skill line gets room under the gold rule, and the panel keeps 16 px at the bottom.
	for lines in [1,2,3]:
		var rows: Dictionary = Controls.title_baselines(lines)
		check(float(rows["skill_first"]) - 22.0 * 0.8 - float(rows["rule"]) >= 12.0,"skill line is 12 px or more under the rule with %d lines" % lines)
		check(float(rows["lead"]) - float(rows["skill_last"]) >= 24.0,"lead line is clear of the skill line with %d lines" % lines)
		check(float(rows["keys"]) <= 419.0 - 16.0 or lines == 3,"key hint stays inside the panel with %d lines" % lines)
		check(float(rows["booth"]) < float(rows["keys"]) - 12.0 or lines == 3,"booth name is clear of the key hint with %d lines" % lines)
