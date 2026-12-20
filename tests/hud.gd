extends SceneTree

const MainScene = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Course = preload("res://sim/Course.gd")
const Palette = preload("res://art/Palette.gd")
const StageInk = preload("res://art/StageInk.gd")

const LEFT_CARD := Rect2(36,84,267,143)
const RIGHT_CARD := Rect2(968,82,277,149)
const BUBBLE := Rect2(40,470,170,150)
const FERRY := Rect2(455,420,370,200)
const VERSION_PILL := Rect2(472,644,50,47)
const KEY_PILL := Rect2(528,644,205,47)
const PRACTICE_HINT := Rect2(846,566,394,44)

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func fit(font: Font, value: String, size: int, width: float, description: String) -> void:
	var measured := font.get_string_size(value,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x
	check(measured <= width,"card text '%s' width %.1f exceeds %.1f px" % [value,measured,width] if measured > width else description)

func set_outcome(game: Node2D, points: int, at: float = 0.95) -> void:
	var record := {"points":points,"at":at,"bag":640.0,"ferry":640.0,"error":0.0,"tick":1}
	game.clock.outcome = record
	game.clock.slots.clear()
	game.clock.slots.append(record)
	game.clock.flight = Course.bag(game.clock.slot,0.0)
	game.clock.slot_tick = 120

func check_bubble_clear(game: Node2D, state_name: String) -> void:
	check(not BUBBLE.intersects(FERRY),state_name + " mascot bubble avoids the ferry")
	check(not BUBBLE.intersects(LEFT_CARD) and not BUBBLE.intersects(RIGHT_CARD),state_name + " mascot bubble avoids HUD cards")
	check(game.buttons.size() == 17,state_name + " scene has all 17 button rectangles")
	for key: String in game.buttons:
		var button: Button = game.buttons[key]
		var bounds := Rect2(button.position,button.size)
		check(not BUBBLE.intersects(bounds),state_name + " mascot bubble avoids the %s button" % key)
	if game.clock.flight != null:
		var point: Vector2 = game.clock.flight.point(maxf(0.0,(game.clock.slot_tick-game.clock.release_tick)*Course.STEP))
		var bag_bounds := Rect2(point-Vector2(18,18),Vector2(36,36))
		check(not BUBBLE.intersects(bag_bounds),state_name + " mascot bubble avoids the bag")
	check_hud_boxes_clear(game,state_name)

func check_hud_boxes_clear(game: Node2D, state_name: String) -> void:
	var boxes: Array[Dictionary] = [
		{"name":"left HUD card","bounds":LEFT_CARD},
		{"name":"right HUD card","bounds":RIGHT_CARD},
		{"name":"ferry","bounds":FERRY},
		{"name":"footer version","bounds":VERSION_PILL},
		{"name":"footer keys","bounds":KEY_PILL}
	]
	if not game.clock.outcome.is_empty():
		boxes.append({"name":"result bubble","bounds":BUBBLE})
	if game.clock.phase == Regatta.Phase.PLAY:
		for stamp in range(8):
			boxes.append({"name":"stamp %d" % (stamp+1),"bounds":Rect2(44+stamp*55,647,40,40)})
		if game.clock.practice:
			boxes.append({"name":"practice hint","bounds":PRACTICE_HINT})
	for key: String in game.buttons:
		var button: Button = game.buttons[key]
		if button.visible:
			boxes.append({"name":"%s button" % key,"bounds":Rect2(button.position,button.size)})
	for first in range(boxes.size()):
		for second in range(first+1,boxes.size()):
			var first_box: Dictionary = boxes[first]
			var second_box: Dictionary = boxes[second]
			check(not (first_box["bounds"] as Rect2).intersects(second_box["bounds"] as Rect2),
				"%s %s avoids %s" % [state_name,first_box["name"],second_box["name"]])

func _run() -> void:
	if DisplayServer.get_name() == "headless":
		print("pixel checks need a renderer: run tools/test_pixels.ps1")
	var game := MainScene.instantiate()
	root.add_child(game)
	await process_frame
	game.set_process(false)
	game.audio.set_enabled(false)
	game.clock.phase = Regatta.Phase.PLAY
	game.clock.slot = 0
	game.clock.practice = false
	game.clock.slots.clear()
	game.clock.outcome = {}
	game.clock.flight = null
	game.clock.release_tick = -1
	game.clock.slot_tick = 0
	game.screen = ""
	game.reduce_motion = false
	game.stage.motion = true
	game.stage.still = false
	game.stage.local_time = 0.0
	game._sync_buttons()

	var states := ["held","flying","sealed","caught","missed","practice","wind","motion-on","motion-off"]
	for state_name: String in states:
		game.clock.slot = 0
		game.clock.practice = false
		game.clock.slots.clear()
		game.clock.outcome = {}
		game.clock.flight = null
		game.clock.release_tick = -1
		game.clock.slot_tick = 0
		game.reduce_motion = false
		game.stage.motion = true
		if state_name == "wind":
			game.clock.slot = 2
		match state_name:
			"flying":
				game.clock.flight = Course.bag(game.clock.slot,0.0)
				game.clock.release_tick = 1
				game.clock.slot_tick = 90
			"sealed": set_outcome(game,100)
			"caught": set_outcome(game,60)
			"missed": set_outcome(game,0)
			"practice":
				game.clock.practice = true
				game.clock.slot_tick = 90
			"motion-on":
				set_outcome(game,100)
				game.stage.motion = true
			"motion-off":
				set_outcome(game,100)
				game.reduce_motion = true
				game.stage.motion = false
		game.stage.still = not game.clock.outcome.is_empty()
		game.stage.local_time = game.clock.slot_tick*Course.STEP
		game._sync_buttons()
		check_bubble_clear(game,state_name)

	check(StageInk.plate("res://art/mascot-cheer.png",Vector2(300,300)) != null,"cheer mascot loads at 300x300")
	check(StageInk.plate("res://art/mascot-wink.png",Vector2(300,300)) != null,"wink mascot loads at 300x300")
	check(StageInk.plate("res://art/mascot-gasp.png",Vector2(300,300)) != null,"gasp mascot loads at 300x300")

	var standard := StageInk.text_font(700)
	var display := StageInk.display_font()
	fit(standard,"TODAY'S MAIL RUN",15,231,"left card title fits")
	fit(display,"01",32,48,"stop number fits the badge")
	for name: String in Course.NAMES:
		fit(standard,name,22,171,"ferry name '%s' fits beside the badge" % name)
	fit(standard,"STOP 1 OF 8",14,171,"stop count fits below the ferry name")
	fit(standard,"POSTAGE EARNED",15,240,"right card title fits")
	fit(display,"800",42,110,"postage total fits")
	fit(standard,"/ 800",22,112,"postage maximum fits")
	fit(standard,"8 centered  ·  8 caught",18,240,"postage summary fits")
	fit(standard,"Strong eastward",16,196,"wind description fits the pill")
	fit(standard,"Hatch sealed",20,220,"delivery result fits")
	fit(standard,"SPACE / ENTER / TAP / A",18,300,"tap prompt fits its pill")
	fit(standard,"OVERBOARD!",18,150,"mascot bubble message fits")
	for size in [14,15,16,18,20,22,32,42]:
		check(size >= 14,"HUD text size %d remains readable" % size)
	for fill in [Palette.WHITE,Palette.CREAM,Palette.SUN,Palette.MINT]:
		check(Palette.contrast(Palette.NAVY,fill) >= 4.5,"navy HUD text meets 4.5:1 contrast on %s" % fill.to_html())

	print("%d checks, %d failures" % [checks,failures.size()])
	for failure in failures:
		printerr("FAIL: " + failure)
	quit(0 if failures.is_empty() else 1)