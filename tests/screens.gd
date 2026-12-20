extends SceneTree

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")
const Palette = preload("res://art/Palette.gd")
const StageInk = preload("res://art/StageInk.gd")
const Postcard = preload("res://ui/Postcard.gd")

const BUTTONS := {
	"play":{"rect":Rect2(78,638,234,56),"click":Vector2(195,666),"kind":"primary"},
	"practice":{"rect":Rect2(336,638,164,56),"click":Vector2(418,666),"kind":"normal"},
	"help":{"rect":Rect2(524,638,192,56),"click":Vector2(620,666),"kind":"normal"},
	"settings":{"rect":Rect2(740,638,184,56),"click":Vector2(832,666),"kind":"normal"},
	"board":{"rect":Rect2(948,638,254,56),"click":Vector2(1075,666),"kind":"normal"},
	"pause":{"rect":Rect2(1178,630,66,66),"click":Vector2(1211,663),"kind":"normal"},
	"back":{"rect":Rect2(938,540,184,48),"click":Vector2(1030,564),"kind":"normal"},
	"sound":{"rect":Rect2(650,214,476,44),"click":Vector2(1022,236),"kind":"normal"},
	"music":{"rect":Rect2(650,278,476,44),"click":Vector2(1022,300),"kind":"normal"},
	"motion":{"rect":Rect2(650,342,476,44),"click":Vector2(1022,364),"kind":"normal"},
	"contrast":{"rect":Rect2(650,406,476,44),"click":Vector2(1022,428),"kind":"normal"},
	"difficulty":{"rect":Rect2(650,470,476,44),"click":Vector2(1022,492),"kind":"normal"},
	"credits":{"rect":Rect2(748,540,166,48),"click":Vector2(831,564),"kind":"normal"},
	"resume":{"rect":Rect2(334,395,286,56),"click":Vector2(477,423),"kind":"primary"},
	"restart":{"rect":Rect2(660,395,286,56),"click":Vector2(803,423),"kind":"primary"},
	"quit":{"rect":Rect2(528,478,224,52),"click":Vector2(640,504),"kind":"danger"},
	"confirm":{"rect":Rect2(588,540,326,48),"click":Vector2(751,564),"kind":"danger"}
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

func clear_pair(a: Rect2, b: Rect2) -> bool:
	return not a.grow(12).intersects(b)

func _check_button_labels(game: Node2D, font: Font) -> void:
	for key: String in BUTTONS:
		var button: Button = game.buttons[key]
		var rect: Rect2 = BUTTONS[key]["rect"]
		if not button.visible:
			continue
		var glyphs := font.get_string_size(button.text,HORIZONTAL_ALIGNMENT_LEFT,-1,20)
		var measured := glyphs.x
		check(glyphs.y+16 <= rect.size.y,key+" vertical text padding")
		check(rect == button.get_rect(),key+" actual size")
		for other: Button in game.buttons.values():
			if other != button and other.visible:
				check(clear_pair(rect.grow_individual(0,2,0,3),other.get_rect().grow_individual(0,2,0,3)),key+" moving gap")
		check(Rect2(16,16,1248,688).encloses(rect.grow_individual(3,5,3,6)),key+" edge inset")
		if game.switches.has(key):
			var pill: Panel = game.switches[key].pill
			check(pill.get_rect() == Rect2(340,8,64,28) and measured+30 < pill.position.x,"switch label clears knob")
		check(measured + 16 <= rect.size.x,"%s label '%s' width plus 16 px padding fits its rectangle" % [key,button.text])

func _render_frame(game: Node2D, label: String) -> void:
	game.queue_redraw()
	game.get_node("Postcard").queue_redraw()
	await process_frame
	check(is_instance_valid(game),label + " completes one queued draw frame without an error")

func _run() -> void:
	check(not clear_pair(Rect2(20,20,44,44),Rect2(75,20,44,44)),"eleven pixel gap rejected")
	check(StageInk.text_font(700).get_string_size("Too long",HORIZONTAL_ALIGNMENT_LEFT,-1,20).x+16 > 44,"clipped label detected")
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
		check(button.position == rect.position and button.size == rect.size,"%s keeps its floating button rectangle" % key)
		check(_inside(Rect2(button.position,button.size),click),"%s click point lies inside its expected rectangle" % key)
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

	for screen_name in ["title","play","settings","help","credits","confirm","pause","results"]:
		game.screen = ""
		game.clock.phase = Regatta.Phase.ATTRACT
		game.clock.outcome = {}
		match screen_name:
			"settings","help","credits","confirm": game.screen = screen_name
			"play": game.clock.phase = Regatta.Phase.PLAY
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