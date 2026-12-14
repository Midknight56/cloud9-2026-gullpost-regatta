extends "res://art/Wayfinding.gd"

const Course = preload("res://sim/Course.gd")
const BLUE = Color("#194658")
const LINE = Color("#af8767")
const PALE = Color("#f3dfad")
const GOOD = Color("#286451")
const MISSED = Color("#a2372b")

var summary: Dictionary = {}
var records: Array[Dictionary] = []
var alias_text := ""
var day := ""
var ranking := ""
var time_left := 8.0
var reduced := false

func _draw() -> void:
	if summary.is_empty():
		return
	position.y = 0.0 if reduced else 32.0*pow(clampf((time_left-7.76)/0.24,0,1),2)
	draw_rect(Rect2(0,0,1280,629),Color("#132a425d"))
	surface(Rect2(150,82,994,512),Color("#132a426f"),Color.TRANSPARENT,22)
	surface(Rect2(140,72,994,512),PAPER,Color("#d6bb83"),16)
	for i in range(36):
		var x := 155.0 + float(i) * 27.6
		rule(Vector2(x,85),Vector2(x+12,85),BLUE if i % 2 else MISSED,3)
		rule(Vector2(x,571),Vector2(x+12,571),BLUE if i % 2 else MISSED,3)
	var divider := 563.0
	rule(Vector2(divider,112),Vector2(divider,538),LINE,1.0)
	label("OUTBOUND POST  /  " + Course.ID,177,127,BLUE)
	say("Harbor postcard",173,185,43,INK,true)
	say(alias_text,177,222,22,BLUE,true)
	say(day,177,251,17,BLUE)
	say(str(summary["points"]),170,353,93,INK,true)
	say("/ 800  POINTS",350,347,19,BLUE,true)
	var nearest := float(summary["nearest"])
	say("%d centered   ·   %d caught" % [summary["centered"],summary["caught"]],177,391,22,INK)
	if is_finite(nearest):
		say("Nearest miss  %.1f units" % nearest,177,422,17,BLUE)
	var font_size := 19 if heavy.get_string_size(ranking,HORIZONTAL_ALIGNMENT_LEFT,-1,19).x <= 370 else 16
	say(ranking,177,479,font_size,BLUE,true)
	say("READY FOR THE NEXT GUEST",177,539,16,BLUE,true)
	label("EIGHT STOPS  /  DELIVERY RECORD",598,126,BLUE)
	for i in range(8):
		var origin := Vector2(597 + (i % 4) * 121, 151 + floori(i / 4.0) * 162)
		var record := records[i] if i < records.size() else {}
		stamp(Rect2(origin,Vector2(108,137)),i,record)
	rule(Vector2(598,510),Vector2(1079,510),LINE,1)
	say("Tap to sail again",599,539,19,INK,true)
	say("Resets in %ds" % maxi(1,ceili(time_left)),925,539,17,BLUE)

func stamp(bounds: Rect2, index: int, record: Dictionary) -> void:
	var points: int = int(record.get("points", 0))
	var shade := GOOD if points == 100 else (BLUE if points == 60 else MISSED)
	var inside := bounds.grow(-5)
	surface(bounds, PALE, LINE, 5)
	for hole in range(7):
		var x := bounds.position.x + 9.0 + hole * 15.0
		ink_disc(Vector2(x,bounds.position.y),2.3,PAPER,true,-1,true)
		ink_disc(Vector2(x,bounds.end.y),2.3,PAPER,true,-1,true)
	for hole in range(10):
		var y := bounds.position.y + 8.0 + hole * 13.0
		ink_disc(Vector2(bounds.position.x,y),2.3,PAPER,true,-1,true)
		ink_disc(Vector2(bounds.end.x,y),2.3,PAPER,true,-1,true)
	draw_rect(inside,shade,false,1.0)
	var cx := bounds.get_center().x
	var y := bounds.position.y
	centered("%02d" % (index+1),cx,y+26,16,shade,true)
	var center := Vector2(cx,y+60)
	if landmarks():
		landmark(index,Rect2(bounds.position+Vector2(11,42),Vector2(36,36)),shade)
		center.x += 22
	ink_arc(center,21,0,TAU,36,shade,1.5,true)
	if points > 0:
		if points == 60:
			draw_set_transform(center, -0.24)
			envelope(Vector2.ZERO,24,shade)
			draw_set_transform(Vector2.ZERO)
		else:
			envelope(center,24,shade)
	else:
		for offset in [-10,0,10]:
			ink_disc(center+Vector2(offset,0),2,shade,true,-1,true)
	var status := "SEALED" if points == 100 else ("CAUGHT" if points == 60 else "MISSED")
	centered(status,cx,y+100,14,shade,true)
	centered(Course.NAMES[index],cx,y+120,13,INK)
