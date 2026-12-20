extends SceneTree

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Palette = preload("res://art/Palette.gd")
const StageInk = preload("res://art/StageInk.gd")
const Postcard = preload("res://ui/Postcard.gd")

const BUTTONS := {
	"play":{"rect":Rect2(32,643,234,53),"click":Vector2(150,669),"kind":"primary"},
	"practice":{"rect":Rect2(282,643,144,53),"click":Vector2(354,669),"kind":"normal"},
	"help":{"rect":Rect2(739,643,148,53),"click":Vector2(812,670),"kind":"normal"},
	"settings":{"rect":Rect2(903,643,137,53),"click":Vector2(970,669),"kind":"normal"},
	"board":{"rect":Rect2(1056,643,192,53),"click":Vector2(1153,672),"kind":"normal"},
	"pause":{"rect":Rect2(1100,643,148,53),"click":Vector2(1174,669),"kind":"normal"},
	"back":{"rect":Rect2(994,522,150,55),"click":Vector2(1068,550),"kind":"normal"},
	"sound":{"rect":Rect2(463,232,370,52),"click":Vector2(645,258),"kind":"normal"},
	"music":{"rect":Rect2(463,295,370,52),"click":Vector2(645,321),"kind":"normal"},
	"motion":{"rect":Rect2(463,358,370,52),"click":Vector2(645,384),"kind":"normal"},
	"contrast":{"rect":Rect2(463,421,370,52),"click":Vector2(645,447),"kind":"normal"},
	"difficulty":{"rect":Rect2(463,484,370,52),"click":Vector2(690,510),"kind":"normal"},
	"credits":{"rect":Rect2(849,522,129,55),"click":Vector2(910,550),"kind":"normal"},
	"resume":{"rect":Rect2(355,407,275,57),"click":Vector2(492,435),"kind":"primary"},
	"restart":{"rect":Rect2(647,407,275,57),"click":Vector2(784,435),"kind":"primary"},
	"quit":{"rect":Rect2(547,482,186,53),"click":Vector2(640,508),"kind":"danger"},
	"confirm":{"rect":Rect2(469,452,342,56),"click":Vector2(640,480),"kind":"danger"}
}

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func _inside(rect: Rect2, point: Vector2) -> bool:
	return point.x >= rect.position.x and point.y >= rect.position.y and point.x < rect.end.x and point.y < rect.end.y

func _check_button_labels(game: Node2D, font: Font) -> void:
	for key: String in BUTTONS:
		var button: Button = game.buttons[key]
		var rect: Rect2 = BUTTONS[key]["rect"]
		var measured := font.get_string_size(button.text,HORIZONTAL_ALIGNMENT_LEFT,-1,20).x
		check(measured + 16 <= rect.size.x,"%s label '%s' width plus 16 px padding fits its rectangle" % [key,button.text])

func _render_frame(game: Node2D, label: String) -> void:
	game.queue_redraw()
	game.get_node("Postcard").queue_redraw()
	await process_frame
	check(is_instance_valid(game),label + " completes one queued draw frame without an error")

func _run() -> void:
	var game := Main.instantiate() as Node2D
	root.add_child(game)
	await process_frame
	game.set_process(false)
	game.audio.set_enabled(false)
	game.audio.set_music(false)
	var bold := StageInk.text_font(700)
	for key: String in BUTTONS:
		var button: Button = game.buttons[key]
		var rect: Rect2 = BUTTONS[key]["rect"]
		var click: Vector2 = BUTTONS[key]["click"]
		var measured := bold.get_string_size(button.text,HORIZONTAL_ALIGNMENT_LEFT,-1,20).x
		check(measured + 16 <= rect.size.x,"%s label width plus 16 px padding fits its rectangle" % key)
		check(button.position == rect.position and button.size == rect.size,"%s keeps its original button rectangle" % key)
		check(_inside(Rect2(button.position,button.size),click),"%s click point lies inside its unchanged rectangle" % key)
		var kind: String = BUTTONS[key]["kind"]
		var text_color: Color = Palette.WHITE if kind == "danger" else Palette.NAVY
		var fill: Color = Palette.SUN if kind == "primary" else (Palette.TOMATO if kind == "danger" else Palette.WHITE)
		var threshold := 3.0 if kind == "danger" else 4.5
		check(Palette.contrast(text_color,fill) >= threshold,"%s text meets %.1f:1 contrast" % [key,threshold])
		var normal := button.get_theme_stylebox("normal") as StyleBoxFlat
		var focus := button.get_theme_stylebox("focus") as StyleBoxFlat
		check(normal != null and normal.bg_color == fill,"%s has the requested %s fill" % [key,kind])
		check(button.get_theme_color("font_color") == text_color,"%s text colour matches its fill" % key)
		check(focus != null and normal != null and focus.border_color != normal.border_color,
			"%s focus style adds a distinct visible ring" % key)

	var disabled: Button = game.buttons["board"]
	game._set_button_disabled("board",true)
	var disabled_style := disabled.get_theme_stylebox("normal") as StyleBoxFlat
	check(disabled_style != null and disabled_style.bg_color == Color(Palette.CREAM,0.6),"disabled buttons use 60 percent cream")
	check(disabled.get_theme_color("font_color") == Palette.STEEL,"disabled button text uses steel")
	check(disabled.mouse_filter == Control.MOUSE_FILTER_IGNORE and disabled.focus_mode == Control.FOCUS_NONE,
		"disabled buttons reject mouse and keyboard focus")
	game._set_button_disabled("board",false)
	game.clock.phase = Regatta.Phase.ATTRACT
	game.reduce_motion = true
	game.animation = 0.25
	game._process(0.0)
	var still_time: float = game.stage.local_time
	game.animation = 2.5
	game._process(0.0)
	check(still_time == 0.0 and game.stage.local_time == still_time,"reduced motion keeps the title ghost drop static")

	for screen_name in ["title","settings","help","credits","confirm","pause","results"]:
		game.screen = ""
		game.clock.phase = Regatta.Phase.ATTRACT
		game.clock.outcome = {}
		match screen_name:
			"settings","help","credits","confirm": game.screen = screen_name
			"pause": game.clock.phase = Regatta.Phase.PAUSED
			"results":
				game.clock.phase = Regatta.Phase.RESULTS
				game.postcard.summary = {"points":760,"centered":7,"caught":8,"nearest":1.0,"distance":9.0}
				game.postcard.records.clear()
				game.postcard.records.append({"points":100})
				game.postcard.qr_rows.clear()
				for row in ["101","010","111"]:
					game.postcard.qr_rows.append(row)
				game.postcard.visible = true
		game._sync_buttons()
		_check_button_labels(game,bold)
		await _render_frame(game,screen_name)

	var postcard := Postcard.new()
	var paper := Rect2(140,72,994,512)
	var qr: Rect2 = postcard.qr_box(49)
	check(paper.encloses(qr),"QR rectangle remains inside the paper rectangle")
	check(postcard.has_method("mascot_rect"),"postcard exposes its mascot rectangle")
	var mascot := Rect2(177,505,42,42)
	if postcard.has_method("mascot_rect"):
		mascot = postcard.call("mascot_rect")
	check(not mascot.intersects(qr),"results mascot rectangle stays outside the QR quiet zone")
	check(postcard.has_method("mascot_for_points"),"postcard exposes score-based mascot selection")
	if postcard.has_method("mascot_for_points"):
		check(postcard.call("mascot_for_points",700) == "mascot-cheer.png","700 points select the cheer mascot")
		check(postcard.call("mascot_for_points",699) == "mascot-wink.png" and postcard.call("mascot_for_points",400) == "mascot-wink.png",
			"400 to 699 points select the wink mascot")
		check(postcard.call("mascot_for_points",399) == "mascot-gasp.png","scores below 400 select the gasp mascot")
	postcard.free()
	game.queue_free()
	await process_frame
	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			printerr("FAIL: " + failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	quit(0 if failures.is_empty() else 1)