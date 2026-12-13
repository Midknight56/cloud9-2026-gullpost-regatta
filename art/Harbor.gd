extends Node2D

const Course = preload("res://sim/Course.gd")
const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")
const NIGHT = Color("#142e45")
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
var ghost := false
var outcome: Dictionary = {}
var still := false

func paint() -> void:
	queue_redraw()

func poly(coords: Array, color: Color) -> void:
	var pixels := PackedVector2Array()
	for point: Vector2 in coords:
		pixels.append(point)
	draw_colored_polygon(pixels, color)

func line(a: Vector2, b: Vector2, color: Color, width: float = 1.0) -> void:
	draw_line(a, b, color, width, true)

func _draw() -> void:
	var stop: Vector3 = Course.STOPS[slot]
	var ferry_x := Course.ferry(local_time, stop.y)
	if still and outcome.has("ferry"):
		ferry_x = outcome["ferry"]
	water()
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
		draw_circle(Swing.PIVOT, 8, DEEP, true, -1.0, true)
		draw_arc(Swing.PIVOT, 5, 0, TAU, 13, GOLD, 1.8, true)
		draw_arc(pendulum, 6, -PI, PI, 16, GOLD, 2, true)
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
	poly([Vector2(-14,0),Vector2(21,0),Vector2(16,5),Vector2(-10,5)],Color("#526b64"))
	poly([Vector2(2,-20),Vector2(-12,-3),Vector2(2,-3)],Color("#f8ddab"))
	poly([Vector2(5,-16),Vector2(5,-3),Vector2(16,-3)],Color("#b9826c"))
	line(Vector2(3,-23),Vector2(3,1),Color("#5a7067"),1.5)
	line(Vector2(8,7),Vector2(32,7),Color("#d9e1c6b2"),1)
	draw_set_transform(Vector2.ZERO)

func tide_marker() -> void:
	var bob := sin(animation * 2.5) * 3.5 if motion else 0.0
	draw_set_transform(Vector2(1059,557+bob),sin(animation*1.8)*0.09 if motion else 0.0)
	draw_arc(Vector2.ZERO,24,0,PI,24,Color("#b0dace67"),2.5,true)
	poly([Vector2(-18,0),Vector2(18,0),Vector2(14,7),Vector2(-14,7)],DEEP)
	poly([Vector2(-13,-2),Vector2(-7,-14),Vector2(7,-14),Vector2(13,-2)],ORANGE)
	draw_rect(Rect2(-4,-28,8,14),DEEP)
	draw_circle(Vector2(0,-30),5,GOLD,true,-1,true)
	line(Vector2(-9,-5),Vector2(9,-5),CREAM,2)
	draw_set_transform(Vector2.ZERO)

func crane() -> void:
	poly([Vector2(320,527),Vector2(345,54),Vector2(391,54),Vector2(397,527),Vector2(375,527),Vector2(368,97),Vector2(343,527)],DEEP)
	poly([Vector2(344,59),Vector2(520,18),Vector2(651,50),Vector2(660,66),Vector2(344,79)],DEEP)
	poly([Vector2(355,60),Vector2(520,27),Vector2(625,51),Vector2(355,70)], Color("#db944c"))
	line(Vector2(347,69),Vector2(646,64),GOLD,4)
	for index in range(7):
		var y := 83.0 + index * 63.0
		line(Vector2(349-index*3,y),Vector2(389+index*0.4,y+34),Color("#537364"),4)
		line(Vector2(385+index*0.4,y),Vector2(351-index*3,y+34),Color("#a37c49"),3)
	for x in range(376, 634, 38):
		draw_circle(Vector2(x, 66), 2.2, CREAM, true, -1, true)
	draw_rect(Rect2(354,477,34,18),Color("#dba350"))
	for i in range(4):
		line(Vector2(354+i*8,493),Vector2(361+i*8,479),NIGHT,2.5)
	draw_circle(Swing.PIVOT, 13.0, NIGHT, true, -1, true)
	gull(Vector2(616, 37), 1.63)

func gull(at: Vector2, size: float) -> void:
	var rotation := sin(animation * 2.3) * 0.09 if motion else 0.0
	draw_set_transform(at, rotation, Vector2.ONE * size)
	line(Vector2(-8,9),Vector2(-10,15),ORANGE,2)
	line(Vector2(6,8),Vector2(5,14),ORANGE,2)
	poly([Vector2(-27,5),Vector2(-12,-6),Vector2(7,-10),Vector2(15,-4),Vector2(11,5),Vector2(-5,10)],NIGHT)
	poly([Vector2(-23,4),Vector2(-12,-4),Vector2(8,-6),Vector2(9,4),Vector2(-4,8)],CREAM)
	poly([Vector2(-19,3),Vector2(-5,-1),Vector2(4,1),Vector2(-9,6)],Color("#8d9f91"))
	draw_circle(Vector2(11,-10),9.0,NIGHT,true,-1,true)
	draw_circle(Vector2(11,-10),7.0,CREAM,true,-1,true)
	poly([Vector2(17,-9),Vector2(29,-6),Vector2(17,-4)],GOLD)
	draw_circle(Vector2(13,-11),1.8,NIGHT,true,-1,true)
	draw_arc(Vector2(-4,2),4.5,0,TAU,11,ORANGE,1.5,true)
	for index in range(6):
		var offset := Vector2.from_angle(float(index) * TAU/6.0 + (animation*0.14 if motion else 0.0)) * 5.9
		draw_circle(Vector2(-4,2) + offset,1.0,GOLD,true,-1,true)
	draw_circle(Vector2(-4,2),1.7,NIGHT,true,-1,true)
	draw_circle(Vector2(13,-11),0.65,WHITE,true,-1,true)
	draw_set_transform(Vector2.ZERO)

func birds() -> void:
	for i in range(4):
		var x := 780.0 + i * 37.0 + (sin(animation * 0.33 + i)*28.0 if motion else 0.0)
		var y := 221.0 + fmod(i * 14.6, 31.0)
		var wing := sin(animation * 4 + i) * 3 if motion else 0.0
		draw_polyline(PackedVector2Array([Vector2(x-8,y-4+wing),Vector2(x-4,y-3),Vector2(x,y),Vector2(x+4,y-3),Vector2(x+8,y-4+wing)]),Color("#415e646e"),1.8,true)

func windsock(wind: float) -> void:
	var top := Vector2(1120, 292)
	line(top, top + Vector2(0,115), DEEP, 3)
	draw_circle(top, 4.5, GOLD,true,-1,true)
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
		poly([start.lerp(end,a)+normal*lerpf(8,2,a),start.lerp(end,b)+normal*lerpf(8,2,b),start.lerp(end,b)-normal*lerpf(8,2,b),start.lerp(end,a)-normal*lerpf(8,2,a)], ORANGE if index % 2 == 0 else CREAM)

func ferry(x: float) -> void:
	var half := Course.PRACTICE_HALF if practice else Course.DECK_HALF
	var tick := Vector2(x,Flight.DECK_Y)
	var wake := sin(animation * 10.2) * 5 if motion else 0.0
	for index in range(4):
		var y := 582.0 + index * 11.0
		var reach := half + 33.0 + index * 11.0
		line(Vector2(x-reach-wake,y),Vector2(x+reach+wake,y),Color("#b0d8c38e"),2.5)
	var hull_angle := sin(animation*2.9) * 0.016 if motion and not still else 0.0
	draw_set_transform(tick,hull_angle)
	poly([Vector2(-half-34,9),Vector2(half+34,9),Vector2(half+9,59),Vector2(half-12,68),Vector2(-half+10,68),Vector2(-half-14,51)],NIGHT)
	poly([Vector2(-half-30,14),Vector2(half+28,14),Vector2(half+9,48),Vector2(-half-13,48)],Color("#ac4a3b"))
	poly([Vector2(-half-25,25),Vector2(half+22,25),Vector2(half+13,41),Vector2(-half-16,41)],Color("#e68355"))
	line(Vector2(-half-15,49),Vector2(half+11,49),GOLD,2)
	draw_set_transform(tick)
	poly([Vector2(-half-19,9),Vector2(-half,-1),Vector2(half,-1),Vector2(half+20,9),Vector2(half+11,19),Vector2(-half-11,19)],Color("#563f39"))
	draw_rect(Rect2(-half,0,half*2,10), SEA_GLASS if not contrast else WHITE)
	draw_rect(Rect2(-half,0,half*2,2), WHITE)
	draw_rect(Rect2(-45,1,90,15), NIGHT)
	draw_rect(Rect2(-42,1,84,4), CREAM)
	for frame in [-1,1]:
		var edge: float = frame * (half - 10)
		draw_circle(Vector2(edge,22),8,NIGHT,true,-1,true)
		draw_arc(Vector2(edge,22),4.5,0,TAU,10,Color("#9db0a3"),1.6,true)
		var is_center := (half-Flight.BAG_RADIUS)/3.0
		line(Vector2(frame*is_center,1),Vector2(frame*is_center,12),GOLD,3)
		draw_arc(Vector2(frame*(half-17),-5),8,PI,TAU,12,GOLD,2.5,true)
	var rocking := sin(animation*2.9)*0.12 if motion else 0.0
	line(Vector2(half+10,13),Vector2(half+10+rocking*44,-30),CREAM,2)
	poly([Vector2(half+10+rocking*44,-30),Vector2(half+41+rocking*55,-22),Vector2(half+10+rocking*38,-17)],GOLD)
	for hatch in range(8):
		var start := -half+21+hatch*(half*2.0-42)/7.0
		line(Vector2(start,55),Vector2(start+6,55),Color("#d2ac6ba1"),2)
	draw_rect(Rect2(-16,28,32,17),Color("#a84638"))
	draw_rect(Rect2(-10,32,20,11),CREAM,false,1.6)
	draw_polyline(PackedVector2Array([Vector2(-9,33),Vector2(0,39),Vector2(9,33)]),CREAM,1.4,true)
	draw_set_transform(Vector2.ZERO)

func mailbag(at: Vector2, translucent: bool) -> void:
	var alpha := 0.54 if translucent else 1.0
	draw_set_transform(at)
	var edge := Color(NIGHT,alpha)
	poly([Vector2(-6,-15),Vector2(6,-15),Vector2(8,-8),Vector2(13,-2),Vector2(14,8),Vector2(8,15),Vector2(-8,15),Vector2(-14,8),Vector2(-13,-2),Vector2(-8,-8)],edge)
	poly([Vector2(-6,-12),Vector2(6,-12),Vector2(4,-6),Vector2(11,-1),Vector2(12,7),Vector2(7,13),Vector2(-7,13),Vector2(-12,7),Vector2(-11,-1),Vector2(-5,-6)],Color(GOLD,alpha))
	poly([Vector2(-11,0),Vector2(-7,5),Vector2(-7,11),Vector2(5,13),Vector2(8,10),Vector2(-2,10),Vector2(-5,7),Vector2(-5,0)],Color(ORANGE,alpha))
	line(Vector2(-7,-6),Vector2(7,-6),edge,2)
	draw_rect(Rect2(-5,0,10,7),edge,false,1.1)
	draw_polyline(PackedVector2Array([Vector2(-5,0),Vector2(0,4),Vector2(5,0)]),edge,1.1,true)
	draw_set_transform(Vector2.ZERO)

func projected() -> void:
	var trace := Course.bag(slot, local_time)
	var projected_hit := Course.contact(slot, trace, 0.0, 1.0, true)
	if projected_hit.is_empty():
		return
	for index in range(1, 16):
		var at := trace.point(float(projected_hit["elapsed"]) * index / 15.0)
		draw_circle(at, 4.0, Color("#fff5d9b9"), true, -1, true)
		draw_arc(at,4.0,0,TAU,12,Color("#1732499f"),1.4,true)
	var future := Vector2(projected_hit["ferry"],Flight.DECK_Y)
	for side in [-1,1]:
		var edge := future + Vector2(side*Course.PRACTICE_HALF,0)
		line(edge+Vector2(0,-18),edge+Vector2(0,-6),WHITE,3)
	line(future+Vector2(-7,-15),future+Vector2(7,-15),WHITE,3)

func landing(hit: Dictionary) -> void:
	var center := Vector2(hit["ferry"], Flight.DECK_Y)
	var at := Vector2(hit["bag"], Flight.DECK_Y)
	var color := GOLD if hit["points"] == 100 else (SEA_GLASS if hit["points"] == 60 else Color("#ffb393"))
	line(center + Vector2(0,-22),center+Vector2(0,-47),WHITE,2.5)
	draw_circle(at-Vector2(0,8), 15, color, false, 2.2, true)
	line(center-Vector2(0,47),at-Vector2(0,47),color,2)
	line(at-Vector2(0,42),at-Vector2(0,47),color,2)
	if hit["points"] > 0:
		var progress := minf(1.0,maxf(0.0,(local_time-float(hit["at"]))/0.75)) if motion else 0.0
		var lift := 52.0 + 28.0 * progress
		var impression := at - Vector2(0,lift)
		draw_set_transform(impression,0.0 if hit["points"] == 100 else -0.25)
		draw_circle(Vector2.ZERO,16,NIGHT,true,-1,true)
		draw_arc(Vector2.ZERO,15,0,TAU,20,color,2,true)
		draw_rect(Rect2(-9,-6,18,12),color,false,1.3)
		draw_polyline(PackedVector2Array([Vector2(-9,-6),Vector2(0,1),Vector2(9,-6)]),color,1.4,true)
		draw_set_transform(Vector2.ZERO)
	if motion:
		var seed := 0.8 + fmod(animation * 3.0, 1.0)
		for i in range(12):
			var angle := PI + float(i) * PI / 11.0
			var endpoint := at + Vector2.from_angle(angle) * (22.0 + float(i%4) * 4.0) * seed
			var size := 2.0 + float(i%3)
			draw_circle(endpoint, size, color, true, -1, true)
