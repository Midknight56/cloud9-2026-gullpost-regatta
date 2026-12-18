extends SceneTree

const Harbor = preload("res://art/Harbor.gd")
const HarborScene = preload("res://ui/Harbor.tscn")
const Course = preload("res://sim/Course.gd")
const Flight = preload("res://sim/Flight.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func _run() -> void:
	check(Harbor.bag_anchor_offset() == Vector2(0,-9), "bag scales from its bottom centre")
	for at_y in [-200.0,0.0,545.0,1200.0]:
		var drawn_bottom: float = at_y+Harbor.bag_anchor_offset().y+Flight.BAG_RADIUS*Harbor.BAG_DRAW_SCALE
		check(is_equal_approx(drawn_bottom,at_y+Flight.BAG_RADIUS),"scaled bag bottom stays at its anchor")
	check(is_equal_approx(Harbor.popup_offset(1.0,true),-36.0), "moving popup rises 36 px")
	check(is_equal_approx(Harbor.popup_offset(1.0,false),0.0), "reduced motion keeps popup still")
	check(is_equal_approx(Harbor.popup_alpha(0.79,true),1.0), "popup stays opaque before fade")
	check(is_equal_approx(Harbor.popup_alpha(1.0,true),0.0), "popup fades by its end")
	check(is_equal_approx(Harbor.popup_alpha(1.0,false),1.0), "reduced motion keeps popup opaque")
	check(Harbor.shake_offset(0.05,true,false) == Vector2.ZERO, "reduced motion disables shake")
	check(Harbor.shake_offset(0.05,false,true) == Vector2.ZERO, "miss disables shake")
	check(Harbor.shake_offset(0.18,true,true) == Vector2.ZERO, "shake ends after 0.18 seconds")
	check(Harbor.shake_offset(0.05,true,true) == Harbor.shake_offset(0.05,true,true), "shake is deterministic")
	for step in range(181):
		var offset: Vector2 = Harbor.shake_offset(step / 1000.0,true,true)
		check(offset.length() <= 5.00001,"shake stays within five pixels")
	var left_hud := Rect2(36,84,267,143)
	var right_hud := Rect2(968,82,277,149)
	for slot in range(Course.STOPS.size()):
		for ferry_x in range(455,826):
			var popup: Rect2 = Harbor.popup_bounds(float(ferry_x))
			check(not popup.intersects(left_hud),"popup avoids left HUD for slot %d at x %d" % [slot,ferry_x])
			check(not popup.intersects(right_hud),"popup avoids right HUD for slot %d at x %d" % [slot,ferry_x])
	var stage = HarborScene.instantiate()
	root.add_child(stage)
	var cases: Array[Dictionary] = [
		{"name":"held bag","held":true,"position":Vector2.ZERO,"points":-1},
		{"name":"flying bag","held":false,"position":Vector2(640,300),"points":-1},
		{"name":"still 100","held":false,"position":Vector2.ZERO,"points":100},
		{"name":"still 60","held":false,"position":Vector2.ZERO,"points":60},
		{"name":"still 0","held":false,"position":Vector2.ZERO,"points":0}
	]
	for item in cases:
		for animated in [true,false]:
			stage.motion = animated
			stage.has_bag = item["held"]
			stage.bag_position = item["position"]
			stage.local_time = 0.25
			stage.still = item["points"] >= 0
			stage.outcome = {"at":0.0,"bag":640.0,"ferry":640.0,"points":item["points"]} if stage.still else {}
			stage.paint()
			await process_frame
			check(stage.is_inside_tree(),"draw frame queued for %s motion=%s" % [item["name"],animated])
	stage.queue_free()
	await process_frame
	print("%d checks, %d failures" % [checks,failures.size()])
	for message in failures.slice(0,30):
		printerr(message)
	quit(0 if failures.is_empty() else 1)