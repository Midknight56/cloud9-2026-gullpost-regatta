extends RefCounted

const Course = preload("res://sim/Course.gd")
const Flight = preload("res://sim/Flight.gd")
const CUE_TICKS := 240
# 15 seconds: time to take out a phone and scan the code. A press starts the next guest at once.
const OUTRO_TICKS := 1800
const MAX_FRAME_US := 250000
const STALL_US := 1000000
const INTERRUPT_US := 10000000
const ONE_SECOND := 1000000
const NO_DROP_DISTANCE := 500.0
const PLAY_END := CUE_TICKS + Course.SLOT_TICKS * 8

enum Phase { ATTRACT, CUE, PLAY, RESULTS, PAUSED }

signal phase_changed(current: int)
signal new_slot(index: int)
signal drop_committed(index: int, tick: int)
signal delivered(outcome: Dictionary)

var phase := Phase.ATTRACT
var paused_phase := Phase.ATTRACT
var practice := false
var difficulty := "pro"
var eligible := true
var slots: Array[Dictionary] = []
var slot := -1
var tick := 0
var slot_tick := 0
var queued := -1
var accepted := 0
var release_tick := -1
var epoch_us := 0
var last_frame_us := 0
var pause_us := 0
var reason := ""
var flight: Flight
var outcome: Dictionary = {}

func begin(now_us: int, practice_mode: bool = false, level: String = "pro") -> void:
	epoch_us = now_us
	last_frame_us = now_us
	tick = 0
	practice = practice_mode
	difficulty = level
	eligible = not practice
	slots.clear()
	slot = -1
	accepted = 0
	reason = ""
	_clear_slot()
	_phase(Phase.CUE)

func attract() -> void:
	_clear_slot()
	slot = -1
	_phase(Phase.ATTRACT)

func press(now_us: int) -> bool:
	if phase != Phase.PLAY or queued >= 0 or release_tick >= 0 or not outcome.is_empty():
		return false
	var since_cue := (now_us - epoch_us) * Course.RATE - CUE_TICKS * ONE_SECOND
	var slot_units := since_cue - slot * Course.SLOT_TICKS * ONE_SECOND
	if slot_units < 0 or slot_units >= Course.RELEASE_TICKS * ONE_SECOND:
		return false
	@warning_ignore("integer_division")
	queued = slot_units / ONE_SECOND + 1
	return true

func frame(now_us: int) -> void:
	if phase == Phase.PAUSED:
		if now_us - pause_us >= INTERRUPT_US:
			attract()
		return
	if phase == Phase.ATTRACT:
		return
	var gap := now_us - last_frame_us
	if gap > STALL_US and phase != Phase.RESULTS:
		# Include the time spent suspended, even when the window never lost focus.
		interrupt(last_frame_us, "A long frame interrupted this run.")
		if gap >= INTERRUPT_US:
			attract()
		return
	if gap > MAX_FRAME_US and phase != Phase.RESULTS:
		# One picture moves the run by a quarter second at most. So a slow picture holds the run and never ends it.
		epoch_us += gap - MAX_FRAME_US
	last_frame_us = now_us
	@warning_ignore("integer_division")
	var target := ((now_us - epoch_us) * Course.RATE) / ONE_SECOND
	while tick < target and phase != Phase.ATTRACT and phase != Phase.PAUSED:
		tick += 1
		_step()

func interrupt(now_us: int, explanation: String) -> void:
	if phase != Phase.CUE and phase != Phase.PLAY:
		return
	eligible = false
	queued = -1
	paused_phase = phase
	pause_us = now_us
	reason = explanation
	_phase(Phase.PAUSED)

func resume(now_us: int) -> void:
	if phase != Phase.PAUSED:
		return
	if now_us - pause_us >= INTERRUPT_US:
		attract()
		return
	epoch_us += now_us - last_frame_us
	last_frame_us = now_us
	practice = true
	_phase(paused_phase)

func _phase(next: int) -> void:
	phase = next as Phase
	phase_changed.emit(next)

func _clear_slot() -> void:
	slot_tick = 0
	queued = -1
	release_tick = -1
	flight = null
	outcome = {}

func _step() -> void:
	if tick == CUE_TICKS:
		_advance_slot()
		_phase(Phase.PLAY)
	elif phase == Phase.PLAY:
		if tick == PLAY_END:
			_clear_slot()
			_phase(Phase.RESULTS)
			return
		slot_tick += 1
		if slot_tick == Course.SLOT_TICKS:
			_advance_slot()
		elif slot_tick == queued:
			release_tick = queued
			queued = -1
			accepted += 1
			flight = Course.bag(slot, release_tick * Course.STEP)
			drop_committed.emit(slot, release_tick)
		elif flight != null and outcome.is_empty():
			var elapsed := (slot_tick - release_tick) * Course.STEP
			var result := Course.contact(slot, flight, elapsed - Course.STEP, elapsed, practice, difficulty)
			if not result.is_empty():
				_deliver(result)
		elif slot_tick == Course.RELEASE_TICKS and outcome.is_empty():
			_deliver({"at": slot_tick * Course.STEP, "points": 0, "timeout": true})
	elif phase == Phase.RESULTS and tick == PLAY_END + OUTRO_TICKS:
		attract()

func _advance_slot() -> void:
	slot += 1
	_clear_slot()
	new_slot.emit(slot)

func _deliver(result: Dictionary) -> void:
	outcome = result
	outcome["slot"] = slot
	outcome["tick"] = release_tick
	slots.append(outcome)
	delivered.emit(outcome)

func score() -> Dictionary:
	var total := 0
	var centered := 0
	var catches := 0
	var nearest := INF
	var distance := 0.0
	var stamps: Array[int] = []
	for record in slots:
		var points := int(record["points"])
		stamps.append(points if points in [100,60] else 0)
		total += points
		if points > 0:
			catches += 1
			if points == 100:
				centered += 1
		elif record.has("error"):
			nearest = minf(nearest, absf(record["error"]))
		if record.has("error"):
			distance += absf(record["error"])
		elif record.get("timeout", false):
			# A ferry with no release uses a full 500 units for the tie-break.
			distance += NO_DROP_DISTANCE
	while stamps.size() < 8:
		stamps.append(0)
	if stamps.size() > 8:
		stamps.resize(8)
	return {
		"points": total, "centered": centered, "caught": catches,
		"nearest": nearest, "accepted": accepted, "rankable": eligible and accepted > 0,
		"distance": snappedf(distance, 0.001), "stamps": stamps
	}
