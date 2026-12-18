extends "res://art/StageInk.gd"

const Course = preload("res://sim/Course.gd")
const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")
const NIGHT = Color("#162f44")
const DEEP = Color("#123448")
const GOLD = Color("#fbc873")
const CREAM = Color("#fff0ca")
const ORANGE = Color("#bc5235")
const SEA_GLASS = Color("#87c7af")
const WHITE = Color("#fffaf0")

var animation := 0.0
var motion := true
var contrast := false
var slot := 0
var local_time := 0.0
var has_bag := true
var bag_position := Vector2.ZERO
var practice := false
var difficulty := "pro"
var ghost := false
var outcome: Dictionary = {}
var still := false
var wing_fold := 0.0

func paint() -> void:
	queue_redraw()

func line(a: Vector2, b: Vector2, color: Color, width: float = 1.0) -> void:
	draw_line(a, b, color, width, true)

func _draw() -> void:
	var stop: Vector3 = Course.STOPS[slot]
	var ferry_x := Course.ferry(local_time, stop.y)
	if still and outcome.has("ferry"):
		ferry_x = outcome["ferry"]
	water()
	ferry_wake(ferry_x)
	# The tide and wake run behind both rows of timbers. The live deck
	# stays in front of them even at the leftmost end of its crossing.
	if printed_quay():
		var pier_rect := Rect2(0,496,456,120)
		draw_texture_rect(plate("res://art/piles.svg",Vector2(912,240)),pier_rect,false)
		draw_texture_rect(plate("res://art/quay.svg",Vector2(912,240)),pier_rect,false)
	# The bottom 32 px of each cell are transparent so the painted base
	# can sit exactly at y=440 with no overlap onto the jetty.
	landmark(slot,Rect2(954,350,96,96),NIGHT if contrast else Color("#30555c"))
	distant_boat()
	crane()
	birds()
	tide_marker()
	windsock(stop.z)
	ferry(ferry_x)
	var pendulum := Swing.position(local_time, stop.x)
	if has_bag:
		line(Swing.PIVOT, pendulum, Color("#33474e"), 4)
		line(Swing.PIVOT + Vector2(1,0), pendulum + Vector2(1,0), Color("#f2cb79"), 1)
		ink_disc(Swing.PIVOT, 8, DEEP, true, -1.0, true)
		ink_arc(Swing.PIVOT, 5, 0, TAU, 13, GOLD, 1.8, true)
		ink_arc(pendulum, 6, -PI, PI, 16, GOLD, 2, true)
		if practice and not ghost:
			projected()
	if has_bag or bag_position != Vector2.ZERO:
		mailbag(pendulum if has_bag else bag_position, ghost and not has_bag)
	if still and outcome.has("bag"):
		landing(outcome)

func water() -> void:
	for index in range(83):
		var row := float(index)
		var x := fposmod(row * 79.2 + animation * (4.0 + fmod(row, 8.0)) * (1.0 if motion else 0.0), 1400.0) - 55.0
		var y := 457.0 + fmod(row * 19.67, 270.0)
		var length := 7.0 + fmod(row * 8.77, 47.0)
		var tone := Color("#c6e4d875") if index % 3 else Color("#316a7977")
		line(Vector2(x,y), Vector2(x+length,y+sin(row)*2), tone, 1.4)
		if index % 5 == 0:
			line(Vector2(x-12,y+5),Vector2(x+length*0.76,y+5),Color("#a2d9c646"),1.2)
	for index in range(12):
		var y := 456.0 + index * 13.8
		var center := 1067.0 + sin(index * 1.81 + animation * 1.3) * (11 if motion else 0)
		line(Vector2(center - 48 - index * 4, y), Vector2(center + 48 + index * 4, y), Color("#fce2af42"), 2)

func distant_boat() -> void:
	var offset := sin(animation * 0.11) * 32 if motion else 0.0
	draw_set_transform(Vector2(862 + offset,440))
	ink_polygon([Vector2(-14,0),Vector2(21,0),Vector2(16,5),Vector2(-10,5)],Color("#526b64"))
	ink_polygon([Vector2(2,-20),Vector2(-12,-3),Vector2(2,-3)],Color("#f8ddab"))
	ink_polygon([Vector2(5,-16),Vector2(5,-3),Vector2(16,-3)],Color("#b9826c"))
	line(Vector2(3,-23),Vector2(3,1),Color("#5a7067"),1.5)
	line(Vector2(8,7),Vector2(32,7),Color("#d9e1c6b2"),1)
	draw_set_transform(Vector2.ZERO)

func tide_marker() -> void:
	var bob := sin(animation * 2.5) * 3.5 if motion else 0.0
	draw_set_transform(Vector2(1059,557+bob),sin(animation*1.8)*0.09 if motion else 0.0)
	ink_arc(Vector2.ZERO,24,0,PI,24,Color("#b0dace67"),2.5,true)
	ink_polygon([Vector2(-18,0),Vector2(18,0),Vector2(14,7),Vector2(-14,7)],DEEP)
	ink_polygon([Vector2(-13,-2),Vector2(-7,-14),Vector2(7,-14),Vector2(13,-2)],ORANGE)
	draw_rect(Rect2(-4,-28,8,14),DEEP)
	ink_disc(Vector2(0,-30),5,GOLD,true,-1,true)
	line(Vector2(-9,-5),Vector2(9,-5),CREAM,2)
	draw_set_transform(Vector2.ZERO)

func crane() -> void:
	draw_rect(Rect2(304,523,100,18),Color("#37534d"))
	draw_rect(Rect2(312,520,85,8),Color("#d7a75e"))
	ink_polygon([Vector2(320,527),Vector2(345,54),Vector2(391,54),Vector2(397,527),Vector2(375,527),Vector2(368,97),Vector2(343,527)],DEEP)
	ink_polygon([Vector2(344,59),Vector2(520,18),Vector2(651,50),Vector2(660,66),Vector2(344,79)],DEEP)
	ink_polygon([Vector2(355,60),Vector2(520,27),Vector2(625,51),Vector2(355,70)], Color("#db944c"))
	line(Vector2(347,69),Vector2(646,64),GOLD,4)
	for index in range(7):
		var y := 83.0 + index * 63.0
		line(Vector2(349-index*3,y),Vector2(389+index*0.4,y+34),Color("#537364"),4)
		line(Vector2(385+index*0.4,y),Vector2(351-index*3,y+34),Color("#a37c49"),3)
	for x in range(376, 634, 38):
		ink_disc(Vector2(x, 66), 2.2, CREAM, true, -1, true)
	draw_rect(Rect2(354,477,34,18),Color("#dba350"))
	for i in range(4):
		line(Vector2(354+i*8,493),Vector2(361+i*8,479),NIGHT,2.5)
	ink_disc(Swing.PIVOT, 13.0, NIGHT, true, -1, true)
	if not ghost:
		mail_gull(Vector2(616,37),1.63,false,wing_fold,animation if motion else 0.0)

func birds() -> void:
	for i in range(4):
		var x := 780.0 + i * 37.0 + (sin(animation * 0.33 + i)*28.0 if motion else 0.0)
		var y := 221.0 + fmod(i * 14.6, 31.0)
		var wing := sin(animation * 4 + i) * 3 if motion else 0.0
		ink_path(PackedVector2Array([Vector2(x-8,y-4+wing),Vector2(x-4,y-3),Vector2(x,y),Vector2(x+4,y-3),Vector2(x+8,y-4+wing)]),Color("#415e646e"),1.8,true)

func windsock(wind: float) -> void:
	var top := Vector2(1120, 292)
	line(top, top + Vector2(0,115), DEEP, 3)
	ink_disc(top, 4.5, GOLD,true,-1,true)
	line(top + Vector2(-6,113), top + Vector2(6,113), NIGHT,4)
	var start := top + Vector2(0,11)
	var force := absf(wind) / 105.0
	var toward := signf(wind)
	var end := start + Vector2(toward * (34 + 51 * force), lerpf(50,4,force))
	var sway := sin(animation * 7.8) * (2.5 + force * 3.0) if motion else 0.0
	end.y += sway
	var normal := (end-start).normalized().orthogonal()
	for index in range(5):
		var a := index / 5.0
		var b := (index + 1) / 5.0
		ink_polygon([start.lerp(end,a)+normal*lerpf(8,2,a),start.lerp(end,b)+normal*lerpf(8,2,b),start.lerp(end,b)-normal*lerpf(8,2,b),start.lerp(end,a)-normal*lerpf(8,2,a)], ORANGE if index % 2 == 0 else CREAM)

func hull_strip(paint: Texture2D, vertices: PackedVector2Array, left: float, right: float, u0: float, u1: float) -> void:
	var uv := PackedVector2Array()
	for point in vertices:
		uv.append(Vector2(remap(point.x,left,right,u0,u1),(point.y-9.0)/59.0))
	draw_primitive(vertices,PackedColorArray([Color.WHITE]),uv,paint)

func painted_hull(paint: Texture2D, half: float) -> void:
	# End caps retain 64 stage pixels each. UVs stop at the old keel, never
	# above the deck edge. Split the asymmetric corners into convex quads.
	var left := -half+30
	var right := half-30
	var a := Vector2(-half-34,9)
	var b := Vector2(left,9)
	var c := Vector2(left,68)
	var d := Vector2(-half+10,68)
	var e := Vector2(-half-14,51)
	hull_strip(paint,[a,b,c,e],a.x,left,0,0.23)
	hull_strip(paint,[e,c,d],a.x,left,0,0.23)
	hull_strip(paint,[b,Vector2(right,9),Vector2(right,68),c],left,right,0.23,0.77)
	a = Vector2(right,9)
	b = Vector2(half+34,9)
	c = Vector2(half+9,59)
	d = Vector2(half-12,68)
	e = Vector2(right,68)
	hull_strip(paint,[a,b,c,e],right,b.x,0.77,1)
	hull_strip(paint,[e,c,d],right,b.x,0.77,1)

func ferry_wake(x: float) -> void:
	var half := Course.deck_half(slot,practice,difficulty)
	var wake := sin(animation * 10.2) * 5 if motion else 0.0
	for index in range(4):
		var y := 582.0 + index * 11.0
		var reach := half + 33.0 + index * 11.0
		line(Vector2(x-reach-wake,y),Vector2(x+reach+wake,y),Color("#b0d8c38e"),2.5)

func ferry(x: float) -> void:
	var half := Course.deck_half(slot,practice,difficulty)
	var tick := Vector2(x,Flight.DECK_Y)
	var hull_angle := sin(animation*2.9) * 0.016 if motion and not still else 0.0
	draw_set_transform(tick,hull_angle)
	ink_polygon([Vector2(-half-34,9),Vector2(half+34,9),Vector2(half+9,59),Vector2(half-12,68),Vector2(-half+10,68),Vector2(-half-14,51)],NIGHT)
	ink_polygon([Vector2(-half-30,14),Vector2(half+28,14),Vector2(half+9,48),Vector2(-half-13,48)],Color("#ac4a3b"))
	ink_polygon([Vector2(-half-25,25),Vector2(half+22,25),Vector2(half+13,41),Vector2(-half-16,41)],Color("#e68355"))
	line(Vector2(-half-15,49),Vector2(half+11,49),GOLD,2)
	var paint := plate("res://art/hull.svg",Vector2(1120,256))
	if paint:
		painted_hull(paint,half)
	else:
		for crease in [0,10]:
			var dx: float = half + 3 - crease
			ink_path(PackedVector2Array([Vector2(dx,25),Vector2(dx-5,32),Vector2(dx,40)]),Color("#923d32"),2.4)
	draw_set_transform(tick)
	ink_polygon([Vector2(-half-19,9),Vector2(-half,-1),Vector2(half,-1),Vector2(half+20,9),Vector2(half+11,19),Vector2(-half-11,19)],Color("#563f39"))
	draw_rect(Rect2(-half,0,half*2,10), SEA_GLASS if not contrast else WHITE)
	draw_rect(Rect2(-half,0,half*2,2), WHITE)
	var hatch := (half-Flight.BAG_RADIUS)/3.0
	draw_rect(Rect2(-hatch-3,1,hatch*2+6,15),NIGHT)
	draw_rect(Rect2(-hatch,1,hatch*2,6),GOLD)
	if contrast:
		draw_rect(Rect2(-half,-1,half*2,13),NIGHT,false,2.0)
		draw_rect(Rect2(-half,0,half*2,2),WHITE)
	for frame in [-1,1]:
		var edge: float = frame * (half - 10)
		ink_disc(Vector2(edge,22),8,NIGHT,true,-1,true)
		ink_arc(Vector2(edge,22),4.5,0,TAU,10,Color("#9db0a3"),1.6,true)
		line(Vector2(frame*hatch,1),Vector2(frame*hatch,12),GOLD,3)
		ink_arc(Vector2(frame*(half-17),-5),8,PI,TAU,12,GOLD,2.5,true)
	var rocking := sin(animation*2.9)*0.12 if motion else 0.0
	line(Vector2(half+10,13),Vector2(half+10+rocking*44,-30),CREAM,2)
	ink_polygon([Vector2(half+10+rocking*44,-30),Vector2(half+41+rocking*55,-22),Vector2(half+10+rocking*38,-17)],GOLD)
	for dash in range(8):
		var start := -half+21+dash*(half*2.0-42)/7.0
		line(Vector2(start,55),Vector2(start+6,55),Color("#d2ac6ba1"),2)
	draw_rect(Rect2(-16,28,32,17),Color("#a84638"))
	draw_rect(Rect2(-10,32,20,11),CREAM,false,1.6)
	ink_path(PackedVector2Array([Vector2(-9,33),Vector2(0,39),Vector2(9,33)]),CREAM,1.4,true)
	draw_set_transform(Vector2.ZERO)

func mailbag(at: Vector2, translucent: bool) -> void:
	var alpha := 0.54 if translucent else 1.0
	draw_set_transform(at)
	var edge := Color(NIGHT,alpha)
	ink_polygon([Vector2(-6,-15),Vector2(6,-15),Vector2(8,-8),Vector2(13,-2),Vector2(14,8),Vector2(8,15),Vector2(-8,15),Vector2(-14,8),Vector2(-13,-2),Vector2(-8,-8)],edge)
	ink_polygon([Vector2(-6,-12),Vector2(6,-12),Vector2(4,-6),Vector2(11,-1),Vector2(12,7),Vector2(7,13),Vector2(-7,13),Vector2(-12,7),Vector2(-11,-1),Vector2(-5,-6)],Color(GOLD,alpha))
	ink_polygon([Vector2(-11,0),Vector2(-7,5),Vector2(-7,11),Vector2(5,13),Vector2(8,10),Vector2(-2,10),Vector2(-5,7),Vector2(-5,0)],Color(ORANGE,alpha))
	line(Vector2(-7,-6),Vector2(7,-6),edge,2)
	draw_rect(Rect2(-5,0,10,7),edge,false,1.1)
	ink_path(PackedVector2Array([Vector2(-5,0),Vector2(0,4),Vector2(5,0)]),edge,1.1,true)
	draw_set_transform(Vector2.ZERO)

func projected() -> void:
	var trace := Course.bag(slot, local_time)
	var projected_hit := Course.contact(slot, trace, 0.0, 1.0, true, difficulty)
	if projected_hit.is_empty():
		return
	for index in range(1, 16):
		var at := trace.point(float(projected_hit["elapsed"]) * index / 15.0)
		ink_disc(at, 4.0, Color("#fff5d9b9"), true, -1, true)
		ink_arc(at,4.0,0,TAU,12,Color("#1732499f"),1.4,true)
	var future := Vector2(projected_hit["ferry"],Flight.DECK_Y)
	var half := Course.deck_half(slot,true,difficulty)
	for side in [-1,1]:
		var edge := future + Vector2(side*half,0)
		line(edge+Vector2(0,-18),edge+Vector2(0,-6),WHITE,3)
	line(future+Vector2(-7,-15),future+Vector2(7,-15),WHITE,3)

func landing(hit: Dictionary) -> void:
	var center := Vector2(hit["ferry"], Flight.DECK_Y)
	var at := Vector2(hit["bag"], Flight.DECK_Y)
	var color := GOLD if hit["points"] == 100 else (Color("#bbe7d2") if hit["points"] == 60 else Color("#ffb393"))
	var outline := 6.0 if contrast else 4.5
	line(center+Vector2(0,-22),center-Vector2(0,47),NIGHT,outline)
	ink_disc(at-Vector2(0,8),15,NIGHT,false,outline)
	line(center-Vector2(0,47),at-Vector2(0,47),NIGHT,outline)
	line(at-Vector2(0,42),at-Vector2(0,47),NIGHT,outline)
	line(center + Vector2(0,-22),center+Vector2(0,-47),WHITE,2.5)
	ink_disc(at-Vector2(0,8), 15, color, false, 2.2, true)
	line(center-Vector2(0,47),at-Vector2(0,47),color,2)
	line(at-Vector2(0,42),at-Vector2(0,47),color,2)
	var progress := clampf((local_time-float(hit["at"]))/0.18,0,1) if motion else 1.0
	var impression := at - Vector2(0,78)
	draw_set_transform(impression,-0.24 if hit["points"] == 60 else 0.0,Vector2.ONE*(1+0.54*pow(1-progress,2)))
	ink_disc(Vector2.ZERO,17,NIGHT)
	ink_arc(Vector2.ZERO,15,0,TAU,20,color,2)
	if hit["points"] > 0:
		draw_rect(Rect2(-9,-6,18,12),color,false,1.3)
		ink_path(PackedVector2Array([Vector2(-9,-6),Vector2(0,1),Vector2(9,-6)]),color,1.4,true)
	else:
		for x in [-7,0,7]:
			ink_disc(Vector2(x,0),2,color)
	draw_set_transform(Vector2.ZERO)
	if progress < 1.0:
		var seed := 0.8 + progress
		for i in range(12):
			var angle := PI + float(i) * PI / 11.0
			var endpoint := at + Vector2.from_angle(angle) * (22.0 + float(i%4) * 4.0) * seed
			var size := 2.0 + float(i%3)
			ink_disc(endpoint, size*(1-progress), color)
