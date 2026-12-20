extends "res://art/Wayfinding.gd"

const Course = preload("res://sim/Course.gd")
const BLUE: Color = Palette.STEEL
const LINE: Color = Palette.NAVY
const PALE: Color = Palette.CREAM
const GOOD: Color = Palette.DEEP_MINT
const MISSED: Color = Palette.TOMATO
const QR_MODULE := 3.0
const QR_QUIET := 12.0
const QR_ROOM := 176.0

var summary: Dictionary = {}
var records: Array[Dictionary] = []
var alias_text := ""
var booth_name := "Cloud9 x JetBrains booth"
var booth_accent: Color = Palette.SUN
var score_to_beat := -1
var qr_rows: Array[String] = []
var day := ""
var ranking := ""
var time_left := 8.0
var reduced := false

func _draw() -> void:
	if summary.is_empty():
		return
	position.y = 0.0 if reduced else 32.0*pow(clampf((time_left-7.76)/0.24,0,1),2)
	draw_rect(Rect2(0,0,1280,629),Color(Palette.NAVY,0.36))
	var paper := Rect2(140,72,994,512)
	surface(paper,Palette.CREAM,8,28,10)
	_draw_scalloped_border(paper)
	var divider := 563.0
	rule(Vector2(divider,112),Vector2(divider,538),LINE,1.0)
	label("OUTBOUND POST  /  " + Course.ID,177,127,BLUE)
	say("Harbor postcard",173,185,43,INK,true,true)
	say(alias_text,177,222,22,BLUE,true)
	say(day,177,251,17,BLUE)
	say(str(summary["points"]),170,353,93,INK,true,true)
	draw_rect(Rect2(170,365,170,6),Palette.SUN)
	say("/ 800  POINTS",350,347,19,BLUE,true)
	var nearest := float(summary["nearest"])
	say("%d centered   ·   %d caught" % [summary["centered"],summary["caught"]],177,391,22,INK)
	if is_finite(nearest):
		say("Nearest miss  %.1f units" % nearest,177,419,17,BLUE)
	say("Total miss  " + format_total_miss(float(summary.get("distance",0.0))),177,443,18,INK,true)
	say("lower wins a tie",177,463,14,BLUE)
	var font_size := 19 if heavy.get_string_size(ranking,HORIZONTAL_ALIGNMENT_LEFT,-1,19).x <= 370 else 16
	say(ranking,177,493,font_size,BLUE,true)
	_draw_mascot()
	say("READY FOR THE NEXT GUEST",177,524,16,BLUE,true)
	var footer := booth_name
	if score_to_beat >= 0:
		footer += "   Score to beat %d" % score_to_beat
	# The accent colour marks the line. The words stay dark so they read on the cream paper.
	var footer_fit := _fit_line(footer,350,13)
	draw_rect(Rect2(177,548,10,10),booth_accent)
	say(footer_fit["text"],195,558,int(footer_fit["size"]),BLUE,true)
	label("EIGHT STOPS  /  DELIVERY RECORD",598,126,BLUE)
	var bounds_list := stamp_rects()
	for i in range(bounds_list.size()):
		var record := records[i] if i < records.size() else {}
		stamp(bounds_list[i],i,record)
	draw_qr()
	rule(Vector2(598,545),Vector2(1079,545),LINE,1)
	say("Tap to sail again",599,565,18,INK,true)
	say("Resets in %ds" % maxi(1,ceili(time_left)),925,565,16,BLUE)

func _draw_scalloped_border(paper: Rect2) -> void:
	var top := paper.position.y+13.0
	var bottom := paper.end.y-13.0
	var left := paper.position.x+13.0
	var right := paper.end.x-13.0
	var index := 0
	for x in range(int(left),int(right),16):
		var color: Color = MISSED if index % 2 == 0 else BLUE
		ink_disc(Vector2(x,top),3.1,color,true,-1,true)
		ink_disc(Vector2(x,bottom),3.1,color,true,-1,true)
		index += 1
	index = 0
	for y in range(int(top+8),int(bottom),16):
		var color: Color = MISSED if index % 2 == 0 else BLUE
		ink_disc(Vector2(left,y),3.1,color,true,-1,true)
		ink_disc(Vector2(right,y),3.1,color,true,-1,true)
		index += 1

func mascot_rect() -> Rect2:
	return Rect2(426,480,64,64)

func mascot_for_points(points: int) -> String:
	if points >= 700:
		return "mascot-cheer.png"
	if points >= 400:
		return "mascot-wink.png"
	return "mascot-gasp.png"

func _draw_mascot() -> void:
	var bounds := mascot_rect()
	var picture := StageInk.plate("res://art/"+mascot_for_points(int(summary.get("points",0))),Vector2(300,300))
	if picture:
		draw_texture_rect(picture,bounds,false)
	else:
		mail_gull(bounds.get_center(),0.72,false,0.0,0.0)

# Whole units with a thousands comma, for example 1,099.
static func format_total_miss(value: float) -> String:
	var digits := str(roundi(absf(value)))
	var out := ""
	while digits.length() > 3:
		out = "," + digits.substr(digits.length() - 3) + out
		digits = digits.left(digits.length() - 3)
	return digits + out

# 3 px per module, or 2 px when a long link makes a bigger code that would cross the footer rule.
func qr_module(row_count: int) -> float:
	return QR_MODULE if float(maxi(0,row_count))*QR_MODULE + QR_QUIET*2.0 <= QR_ROOM else 2.0

func qr_box(row_count: int) -> Rect2:
	var size := maxf(0.0,float(maxi(0,row_count))*qr_module(row_count) + QR_QUIET*2.0)
	return Rect2(Vector2(838.5-size*0.5,369),Vector2(size,size))

func stamp_rects() -> Array[Rect2]:
	var bounds: Array[Rect2] = []
	for index in range(8):
		var origin := Vector2(598 + (index % 4) * 120,139 + floori(index / 4.0) * 114)
		bounds.append(Rect2(origin,Vector2(96,112)))
	return bounds

func draw_qr() -> void:
	if qr_rows.is_empty():
		return
	var count := qr_rows.size()
	for row in qr_rows:
		if row.length() != count:
			return
		for column in range(count):
			if row.substr(column,1) not in ["0","1"]:
				return
	var bounds := qr_box(count)
	var module := qr_module(count)
	draw_rect(bounds,Color.WHITE)
	for row_index in range(count):
		for column in range(count):
			if qr_rows[row_index].substr(column,1) == "1":
				var origin := bounds.position + Vector2(QR_QUIET+column*module,QR_QUIET+row_index*module)
				draw_rect(Rect2(origin,Vector2(module,module)),Color.BLACK)

func _fit_line(value: String, max_width: float, start_size: int) -> Dictionary:
	var text := value
	var size := start_size
	var font: Font = heavy if heavy != null else StageInk.text_font(700)
	while size > 1 and font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x > max_width:
		size -= 1
	while not text.is_empty() and font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x > max_width:
		text = text.left(text.length()-1)
	return {"text":text,"size":size}

func stamp(bounds: Rect2, index: int, record: Dictionary) -> void:
	var points: int = int(record.get("points", 0))
	var shade := GOOD if points == 100 else (BLUE if points == 60 else MISSED)
	var status := "SEALED" if points == 100 else ("CAUGHT" if points == 60 else "MISSED")
	var text_color := stamp_text_color(status.to_lower())
	var inside := bounds.grow(-5)
	surface(bounds,PALE,5,10,5)
	for hole in range(7):
		var x := bounds.position.x + 8.0 + hole * 13.0
		ink_disc(Vector2(x,bounds.position.y),2.3,PAPER,true,-1,true)
		ink_disc(Vector2(x,bounds.end.y),2.3,PAPER,true,-1,true)
	for hole in range(9):
		var y := bounds.position.y + 6.0 + hole * 12.0
		ink_disc(Vector2(bounds.position.x,y),2.3,PAPER,true,-1,true)
		ink_disc(Vector2(bounds.end.x,y),2.3,PAPER,true,-1,true)
	draw_rect(inside,shade,false,1.0)
	var cx := bounds.get_center().x
	var y := bounds.position.y
	centered("%02d" % (index+1),cx,y+22,15,text_color,true)
	var center := Vector2(cx,y+51)
	if landmarks():
		landmark(index,Rect2(bounds.position+Vector2(9,35),Vector2(30,30)),shade)
		center.x += 18
	ink_arc(center,18,0,TAU,36,shade,1.5,true)
	if points > 0:
		if points == 60:
			draw_set_transform(center, -0.24)
			envelope(Vector2.ZERO,21,shade)
			draw_set_transform(Vector2.ZERO)
		else:
			envelope(center,21,shade)
	else:
		for offset in [-8,0,8]:
			ink_disc(center+Vector2(offset,0),2,shade,true,-1,true)
	centered(status,cx,y+83,12,text_color,true)
	centered(Course.NAMES[index],cx,y+101,12,INK)

static func stamp_text_color(_status: String) -> Color:
	return Palette.NAVY
