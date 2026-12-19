extends SceneTree

const HarborScript = preload("res://art/Harbor.gd")
const HarborScene = preload("res://ui/Harbor.tscn")
const MainScene = preload("res://ui/Main.tscn")
const Ink = preload("res://art/StageInk.gd")
const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")

const PICTURE_SIZES := {
	"res://art/harbor.png": Vector2i(1920,1080),
	"res://art/crane-pier.png": Vector2i(789,634),
	"res://art/ferry.png": Vector2i(1188,509),
	"res://art/gull-stand.png": Vector2i(662,653)
}

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func _run() -> void:
	for path: String in PICTURE_SIZES:
		var texture := load(path) as Texture2D
		check(texture != null,"%s loads" % path)
		if texture:
			check(Vector2i(texture.get_width(),texture.get_height()) == PICTURE_SIZES[path],"%s has its exact source size" % path)

	var script_holder = HarborScript.new()
	var constants: Dictionary = script_holder.get_script().get_script_constant_map()
	script_holder.free()
	var crane_scale := float(constants.get("CRANE_SCALE",0.0))
	var crane_pos: Vector2 = constants.get("CRANE_POS",Vector2.ZERO)
	var crane_tip: Vector2 = constants.get("CRANE_TIP",Vector2.ZERO)
	var registered_tip := crane_pos+crane_tip*crane_scale
	check(crane_scale > 0.0 and absf(registered_tip.x-Swing.PIVOT.x) <= 1.0 and absf(registered_tip.y-Swing.PIVOT.y) <= 1.0,
		"registered picture jib tip matches Swing.PIVOT within 1 px")
	check(crane_scale > 0.0 and absf(crane_pos.y+486.0*crane_scale-496.0) <= 1.0,
		"registered picture pier top lands at y=496 within 1 px")

	var stage := HarborScene.instantiate()
	root.add_child(stage)
	for ferry_x in [455.0,640.0,825.0]:
		for rail_width in [210.0,270.0]:
			var slices := HarborScript.ferry_slice_rects(ferry_x,rail_width/2.0)
			check(slices.size() == 3,"ferry at %.0f has three slices for %.0f px rail" % [ferry_x,rail_width])
			if slices.size() == 3:
				var left: Rect2 = slices[0]
				var deck: Rect2 = slices[1]
				var right: Rect2 = slices[2]
				check(absf(deck.position.y+306.0*0.38-Flight.DECK_Y) <= 1.0,
					"ferry deck mid row aligns to y=545 at x %.0f and width %.0f" % [ferry_x,rail_width])
				check(absf(deck.size.x-rail_width) <= 0.01,"ferry deck spans its %.0f px scoring rail" % rail_width)
				check(absf(left.position.x-(ferry_x-rail_width/2.0-236.0*0.38)) <= 0.01,
					"ferry left cap placement matches the source cut")
				check(absf(right.end.x-(ferry_x+rail_width/2.0+286.0*0.38)) <= 0.01,
					"ferry right cap placement matches the source cut")
	
	var rendered: Array[Dictionary] = []
	var states: Array[Dictionary] = [
		{"name":"held-bag","held":true,"position":Vector2.ZERO,"points":-1,"practice":false,"motion":true},
		{"name":"flying-bag","held":false,"position":Vector2(640,300),"points":-1,"practice":false,"motion":true},
		{"name":"still-100","held":false,"position":Vector2.ZERO,"points":100,"practice":false,"motion":true},
		{"name":"still-60","held":false,"position":Vector2.ZERO,"points":60,"practice":false,"motion":true},
		{"name":"still-0","held":false,"position":Vector2.ZERO,"points":0,"practice":false,"motion":true},
		{"name":"practice","held":true,"position":Vector2.ZERO,"points":-1,"practice":true,"motion":true},
		{"name":"motion-on","held":true,"position":Vector2.ZERO,"points":-1,"practice":false,"motion":true},
		{"name":"motion-off","held":true,"position":Vector2.ZERO,"points":-1,"practice":false,"motion":false}
	]
	for state: Dictionary in states:
		stage.has_bag = state["held"]
		stage.bag_position = state["position"]
		stage.practice = state["practice"]
		stage.motion = state["motion"]
		stage.local_time = 0.25
		stage.still = state["points"] >= 0
		stage.outcome = {"at":0.0,"bag":640.0,"ferry":640.0,"points":state["points"]} if stage.still else {}
		stage.paint()
		check(stage.is_inside_tree(),"%s queues a frame" % state["name"])
		await process_frame
		check(stage.is_inside_tree(),"%s remains drawable after a headless frame" % state["name"])

	var game := MainScene.instantiate()
	root.add_child(game)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	await process_frame
	check(game.is_inside_tree(),"title scene remains drawable after a headless frame")

	for path: String in PICTURE_SIZES:
		Ink.plates[path] = null
	stage.paint()
	check(stage.is_inside_tree(),"missing picture paths queue the vector fallback frame")
	await process_frame
	check(stage.is_inside_tree(),"missing picture paths keep the vector fallback drawable")
	for path: String in PICTURE_SIZES:
		Ink.plates.erase(path)

	stage.queue_free()
	game.queue_free()
	await process_frame
	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			push_error(failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	quit(0 if failures.is_empty() else 1)