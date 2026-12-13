extends RefCounted

const PIVOT = Vector2(640.0, 66.0)
const LENGTH := 215.0
const AMPLITUDE := 0.55
const FREQUENCY := 1.65

static func angle(time: float, phase: float) -> float:
	return AMPLITUDE * sin(FREQUENCY * time + phase)

static func position(time: float, phase: float) -> Vector2:
	var theta := angle(time, phase)
	return PIVOT + LENGTH * Vector2(sin(theta), cos(theta))

static func velocity(time: float, phase: float) -> Vector2:
	var theta := angle(time, phase)
	var angular_speed := AMPLITUDE * FREQUENCY * cos(FREQUENCY * time + phase)
	return LENGTH * angular_speed * Vector2(cos(theta), -sin(theta))
