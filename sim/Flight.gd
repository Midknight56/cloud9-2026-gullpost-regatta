extends RefCounted

const GRAVITY := 1050.0
const BAG_RADIUS := 15.0
const DECK_Y := 545.0
const SUBPIXELS := 1000

var origin := Vector2.ZERO
var velocity := Vector2.ZERO
var wind := 0.0
var release_time := 0.0

func _init(at: float, start: Vector2, speed: Vector2, breeze: float) -> void:
	release_time = at
	origin = start
	velocity = speed
	wind = breeze

func point(elapsed: float) -> Vector2:
	return origin + velocity * elapsed + Vector2(wind, GRAVITY) * (0.5 * elapsed * elapsed)

func crossing(before: float, after: float) -> float:
	if point(before).y + BAG_RADIUS >= DECK_Y or point(after).y + BAG_RADIUS < DECK_Y:
		return -1.0
	var height := DECK_Y - BAG_RADIUS - origin.y
	var root := (-velocity.y + sqrt(velocity.y * velocity.y + 2.0 * GRAVITY * height)) / GRAVITY
	return clampf(root, before, after)

static func score(error: float, tolerance: float) -> int:
	var gap := roundi(absf(error) * SUBPIXELS)
	var limit := roundi(tolerance * SUBPIXELS)
	if gap * 3 <= limit:
		return 100
	if gap <= limit:
		return 60
	return 0
