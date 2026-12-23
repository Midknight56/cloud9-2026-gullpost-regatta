extends RefCounted

const STOP := Rect2(34.67,29.33,373.33,112)
const SCORE := Rect2(917.33,26.67,328,194.67)
const WIND := Rect2(917.33,238.67,328,56)
const PROMPT := Rect2(706.67,360,288,69.33)
const GUIDE := Rect2(943,360,288,69.33)
const NEXT := Rect2(946,306.67,268,28)
const TIMER := Rect2(946,334,268,14)
const HINT := Rect2(1034,458,216,40)
const LOW := Rect2(228,448,342,140)
const HIGH := Rect2(26,236,342,140)
const KEYS := Rect2(942,651,209,30)
const ROUTE := Rect2(312,602,602,104)
const POSES := {"wink":Vector2(392,467),"cheer":Vector2(482,469),"gasp":Vector2(396,473)}

static func pose(points: int) -> String:
	return "cheer" if points == 100 else ("wink" if points == 60 else "gasp")

static func portrait(name: String) -> Rect2:
	# Every gull stands on the bottom edge of the screen, so the flat lower edge of the picture never shows.
	var size: Vector2 = POSES[name]
	var fit := size*((232.0 if name == "cheer" else 240.0)/size.x)
	return Rect2(Vector2(6.0 if name == "cheer" else 13.33,maxf(445.33,721.0-fit.y)),fit)

static func pin(index: int, completed: int) -> Vector2:
	return Vector2(346.67+76*index,656 if index == completed else 666.67)

static func tag(index: int, x: float, half: float) -> Rect2:
	var middle := pin(index,index).x
	# Keep the tag inside the upper lip when the moving keel passes over it.
	return Rect2(middle-24,625 if absf(middle-x) < half+85 else 604,48,17)

static func burst(bubble: Rect2) -> Rect2:
	return Rect2(bubble.position+Vector2(281 if bubble == LOW else 264,-55 if bubble == LOW else -45),Vector2(120,120))

static func tail(bubble: Rect2) -> Rect2:
	if bubble == LOW:
		return Rect2(205,509,32,54)
	return Rect2(102,366,54,38)

static func hull(x: float, half: float) -> Rect2:
	return Rect2(x-half-45,529,half*2+92,87).grow(9)

static func cabin(x: float, half: float) -> Rect2:
	return Rect2(x+9,485,half+44,85).grow(9)

static func bubble(x: float, half: float, still: bool, practice: bool, reduced: bool) -> Rect2:
	# The upper pocket is outside every flight, landing and practice path.
	if still or practice or reduced:
		return HIGH
	for obstacle: Rect2 in [hull(x,half),cabin(x,half)]:
		if LOW.grow_individual(0,0,0,10).grow(6).intersects(obstacle) or burst(LOW).grow(6).intersects(obstacle):
			return HIGH
	return LOW

static func burst_scale(age: float, animate: bool) -> float:
	return lerpf(0.86,1.0,clampf(age/0.14,0,1)) if animate else 1.0

static func award_left(value: String, size: int) -> float:
	return -StageInk.display_font().get_string_size(value,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x/2.0
