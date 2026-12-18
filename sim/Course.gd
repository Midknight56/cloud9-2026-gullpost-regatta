extends RefCounted

const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")
const ID := "G01"
const RATE := 120
const STEP := 1.0 / RATE
const RELEASE_TICKS := 420
const SLOT_TICKS := 600
const STAGE_WIDTH := 1280.0
const DECK_HALF := 105.0
const PRACTICE_HALF := 135.0
const BOOTH_WIDEN := 1.33
const BOOTH_FIRST_SLOT := 4
const STOPS := [
	Vector3(3.0, 4.0, 0.0), Vector3(0.0, 0.9, 0.0),
	Vector3(2.5, 4.0, 45.0), Vector3(3.0, 5.0, -45.0),
	Vector3(2.0, 1.0, 80.0), Vector3(1.0, 4.0, -80.0),
	Vector3(1.75, 0.0, -105.0), Vector3(5.0, 3.0, 105.0)
]
const NAMES := [
	"Breakwater", "Old Lantern", "Sunward Shoal", "East Lock",
	"Salt Wharf", "Tern Channel", "Signal Point", "Outer Light"
]

static func ferry(time: float, phase: float) -> float:
	return 640.0 + 185.0 * sin(1.15 * time + phase)

static func bag(slot: int, at: float) -> Flight:
	var stop: Vector3 = STOPS[slot]
	return Flight.new(at, Swing.position(at, stop.x), Swing.velocity(at, stop.x), stop.z)

static func tolerance(slot: int, practice: bool, difficulty: String) -> float:
	if practice:
		return maxf(PRACTICE_HALF - Flight.BAG_RADIUS, tolerance(slot,false,"booth"))
	var standard := DECK_HALF - Flight.BAG_RADIUS
	return standard * BOOTH_WIDEN if difficulty == "booth" and slot >= BOOTH_FIRST_SLOT else standard

static func deck_half(slot: int, practice: bool, difficulty: String) -> float:
	return tolerance(slot,practice,difficulty) + Flight.BAG_RADIUS

static func contact(slot: int, flight: Flight, before: float, after: float, practice: bool, difficulty: String = "pro") -> Dictionary:
	var intersect := flight.crossing(before, after)
	if intersect < 0.0:
		return {}
	var point := flight.point(intersect)
	var clock := flight.release_time + intersect
	var target := ferry(clock, STOPS[slot].y)
	var error := point.x - target
	var catch_tolerance := tolerance(slot,practice,difficulty)
	return {
		"elapsed": intersect,
		"at": clock,
		"bag": point.x,
		"ferry": target,
		"error": error,
		"points": Flight.score(error, catch_tolerance)
	}
