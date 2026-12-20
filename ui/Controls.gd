extends "res://art/Wayfinding.gd"

const Course = preload("res://sim/Course.gd")
const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")
const Regatta = preload("res://sim/Regatta.gd")
const HarborAudio = preload("res://audio/HarborAudio.gd")
const PREFS := "user://gullpost-settings.cfg"

@onready var stage = $Harbor
@onready var postcard = $Postcard

var clock := Regatta.new()
var audio := HarborAudio.new()
var bridge: Variant
var web_callback: JavaScriptObject
var buttons: Dictionary = {}
var switches: Dictionary = {}
var prefs := ConfigFile.new()
var screen := ""
var animation := 0.0
var reduce_motion := false
var contrast := false
var sound_enabled := true
var music_enabled := true
var difficulty := "booth"
var held_sources: Dictionary = {}
var pad := -1
var active_run := ""
var alias_text := ""
var booth_name := "Cloud9 x JetBrains booth"
var booth_accent: Color = GOLD
var score_to_beat := -1
var day := ""
var ranking := ""
var board_note := ""
var last_status := ""
var last_poll := 0
var foreground := true
var ghost_tick := 243
var ghost_flight: Flight
var ghost_hit: Dictionary

func _ready() -> void:
	super()
	Input.use_accumulated_input = false
	stage.show_behind_parent = true
	add_child(audio)
	_load_preferences()
	clock.phase_changed.connect(_changed)
	clock.new_slot.connect(_next_stop)
	clock.drop_committed.connect(_drop)
	clock.delivered.connect(_result)
	Input.joy_connection_changed.connect(_pad_connection)
	if OS.has_feature("web"):
		bridge = JavaScriptBridge.get_interface("Gullpost")
		if _bridge_has("register"):
			web_callback = JavaScriptBridge.create_callback(_web_event)
			bridge.register(web_callback)
	_read_booth_config()
	_build_buttons()
	ghost_tick = _center_tick(0)
	ghost_flight = Course.bag(0,ghost_tick*Course.STEP)
	ghost_hit = Course.contact(0,ghost_flight,0,1,false)
	_changed(Regatta.Phase.ATTRACT)

func _load_preferences() -> void:
	prefs.load(PREFS)
	reduce_motion = prefs.get_value("staff", "reduced_motion", false)
	contrast = prefs.get_value("staff", "contrast", false)
	sound_enabled = prefs.get_value("staff", "audio", true)
	music_enabled = prefs.get_value("staff", "music", true)
	var saved_difficulty = prefs.get_value("staff", "difficulty", "booth")
	difficulty = str(saved_difficulty) if saved_difficulty in ["pro","booth"] else "booth"
	audio.set_enabled(sound_enabled)
	audio.set_music(music_enabled)

func _settings(action: String) -> void:
	match action:
		"sound": sound_enabled = not sound_enabled
		"music": music_enabled = not music_enabled
		"motion": reduce_motion = not reduce_motion
		"contrast": contrast = not contrast
		"difficulty": difficulty = "pro" if difficulty == "booth" else "booth"
	audio.set_enabled(sound_enabled)
	audio.set_music(music_enabled)
	prefs.set_value("staff","reduced_motion",reduce_motion)
	prefs.set_value("staff","contrast",contrast)
	prefs.set_value("staff","audio",sound_enabled)
	prefs.set_value("staff","music",music_enabled)
	prefs.set_value("staff","difficulty",difficulty)
	prefs.save(PREFS)
	_sync_buttons()
	_web_update()

func _build_buttons() -> void:
	for detail in [
		["play", "Play", Rect2(32,643,234,53)],
		["practice", "Practice", Rect2(282,643,144,53)],
		["help", "How to play", Rect2(739,643,148,53)],
		["settings", "Settings", Rect2(903,643,137,53)],
		["board", "Scoreboard", Rect2(1056,643,192,53)],
		["pause", "Pause", Rect2(1100,643,148,53)],
		["back", "Back", Rect2(994,522,150,55)],
		["sound", "All sound", Rect2(463,232,370,52)],
		["music", "Music", Rect2(463,295,370,52)],
		["motion", "Motion", Rect2(463,358,370,52)],
		["contrast", "Contrast", Rect2(463,421,370,52)],
		["difficulty", "Difficulty", Rect2(463,484,370,52)],
		["credits", "Credits", Rect2(849,522,129,55)],
		["resume", "Resume in practice", Rect2(355,407,275,57)],
		["restart", "Fresh turn", Rect2(647,407,275,57)],
		["quit", "End turn", Rect2(547,482,186,53)],
		["confirm", "End this turn", Rect2(469,452,342,56)]
	]:
		var button := Button.new()
		button.action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS
		button.text = detail[1]
		var bounds: Rect2 = detail[2]
		button.position = bounds.position
		button.size = bounds.size
		button.set_meta("base_position",bounds.position)
		button.set_meta("hovered",false)
		button.set_meta("is_pressed",false)
		button.set_meta("visual_disabled",false)
		button.z_index = 4
		button.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		button.add_theme_font_size_override("font_size", 20)
		button.add_theme_font_override("font", StageInk.text_font(700))
		if detail[0] in ["sound","music","motion","contrast","difficulty"]:
			button.alignment = HORIZONTAL_ALIGNMENT_LEFT
			_add_switch(button,detail[0])
		if detail[0] in ["play","practice","restart","resume"]:
			button.gui_input.connect(_hold_start_input)
		button.pressed.connect(_action.bind(detail[0]))
		button.mouse_entered.connect(_button_hover.bind(detail[0]))
		button.mouse_exited.connect(_button_exit.bind(detail[0]))
		button.button_down.connect(_button_down.bind(detail[0]))
		button.button_up.connect(_button_up.bind(detail[0]))
		add_child(button)
		buttons[detail[0]] = button
	_sync_buttons()

func _add_switch(button: Button, key: String) -> void:
	var pill := Panel.new()
	pill.name = "SwitchPill"
	pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill.position = Vector2(150,12)
	pill.size = Vector2(64,28)
	var shell := StyleBoxFlat.new()
	shell.bg_color = Palette.CREAM
	shell.border_color = Palette.NAVY
	shell.set_border_width_all(3)
	shell.set_corner_radius_all(14)
	pill.add_theme_stylebox_override("panel",shell)
	var knob := Panel.new()
	knob.name = "Knob"
	knob.mouse_filter = Control.MOUSE_FILTER_IGNORE
	knob.position = Vector2(5,4)
	knob.size = Vector2(20,20)
	var knob_style := StyleBoxFlat.new()
	knob_style.bg_color = Palette.WHITE
	knob_style.set_corner_radius_all(10)
	knob.add_theme_stylebox_override("panel",knob_style)
	pill.add_child(knob)
	button.add_child(pill)
	switches[key] = {"pill":pill,"knob":knob}

func _switch_on(key: String) -> bool:
	match key:
		"sound": return sound_enabled
		"music": return music_enabled
		"motion": return not reduce_motion
		"contrast": return contrast
		"difficulty": return difficulty == "booth"
	return false

func _sync_switches() -> void:
	for key: String in switches:
		var parts: Dictionary = switches[key]
		var pill: Panel = parts["pill"]
		var knob: Panel = parts["knob"]
		var on := _switch_on(key)
		var style := pill.get_theme_stylebox("panel").duplicate() as StyleBoxFlat
		style.bg_color = Palette.MINT if on else Palette.CREAM
		pill.add_theme_stylebox_override("panel",style)
		knob.position.x = 39 if on else 5

func _button_hover(key: String) -> void:
	if buttons.has(key):
		buttons[key].set_meta("hovered",true)
		_update_button_position(key)

func _button_exit(key: String) -> void:
	if buttons.has(key):
		buttons[key].set_meta("hovered",false)
		buttons[key].set_meta("is_pressed",false)
		_update_button_position(key)

func _button_down(key: String) -> void:
	if buttons.has(key):
		buttons[key].set_meta("is_pressed",true)
		_update_button_position(key)

func _button_up(key: String) -> void:
	if buttons.has(key):
		buttons[key].set_meta("is_pressed",false)
		_update_button_position(key)

func _update_button_position(key: String) -> void:
	var button: Button = buttons[key]
	var offset := Vector2.ZERO
	if button.get_meta("is_pressed"):
		offset.y = 3.0
	elif button.get_meta("hovered") and not reduce_motion:
		offset.y = -2.0
	button.position = button.get_meta("base_position") + offset

func _set_button_disabled(key: String, disabled: bool) -> void:
	if not buttons.has(key):
		return
	var button: Button = buttons[key]
	button.set_meta("visual_disabled",disabled)
	button.mouse_filter = Control.MOUSE_FILTER_IGNORE if disabled else Control.MOUSE_FILTER_STOP
	button.focus_mode = Control.FOCUS_NONE if disabled else Control.FOCUS_ALL
	_sync_buttons()

func _sync_buttons() -> void:
	if buttons.is_empty():
		return
	for key: String in buttons:
		var button: Button = buttons[key]
		button.position = button.get_meta("base_position")
		var visually_disabled: bool = button.disabled or button.get_meta("visual_disabled",false)
		var primary := key == "play" or key == "restart" or key == "resume"
		var danger := key == "quit" or key == "confirm"
		var disabled_fill := Color(Palette.CREAM,0.6)
		var base: Color = disabled_fill if visually_disabled else (Palette.TOMATO if danger else (Palette.SUN if primary else Palette.WHITE))
		var text_color: Color = Palette.STEEL if visually_disabled else (Palette.WHITE if danger else Palette.NAVY)
		button.add_theme_color_override("font_color",text_color)
		button.add_theme_color_override("font_hover_color",text_color)
		button.add_theme_color_override("font_pressed_color",text_color)
		button.add_theme_color_override("font_focus_color",text_color)
		button.add_theme_color_override("font_disabled_color",Palette.STEEL)
		for state in ["normal","hover","pressed","focus","disabled"]:
			var style := StyleBoxFlat.new()
			style.set_corner_radius_all(22)
			style.bg_color = base
			style.border_color = Palette.NAVY
			style.set_border_width_all(4)
			style.shadow_color = Palette.NAVY
			style.shadow_size = 5
			style.shadow_offset = Vector2(0,5)
			style.content_margin_left = 8
			style.content_margin_right = 8
			style.content_margin_top = 8
			style.content_margin_bottom = 8
			if state == "hover":
				style.bg_color = base.lightened(0.08) if not visually_disabled else base
			elif state == "pressed":
				style.bg_color = base.darkened(0.04) if not visually_disabled else base
			elif state == "focus":
				style.draw_center = false
				style.bg_color = Color.TRANSPARENT
				style.border_color = Palette.SKY
				style.set_border_width_all(3)
				style.shadow_size = 0
				style.shadow_offset = Vector2.ZERO
				style.set_corner_radius_all(25)
				style.expand_margin_top = 3
				style.expand_margin_bottom = 3
				style.expand_margin_left = 3
				style.expand_margin_right = 3
			elif state == "disabled":
				style.bg_color = disabled_fill
			button.add_theme_stylebox_override(state,style)
		button.hide()
	if screen == "settings":
		buttons["sound"].text = "All sound"
		buttons["music"].text = "Music"
		buttons["motion"].text = "Motion"
		buttons["contrast"].text = "Contrast"
		buttons["difficulty"].text = "Difficulty"
		_show(["sound","music","motion","contrast","difficulty","credits","back"])
	elif screen != "":
		_show(["back","confirm"] if screen == "confirm" else ["back"])
	elif clock.phase == Regatta.Phase.ATTRACT:
		buttons["play"].text = "Tap to play"
		_show(["play","practice","help","settings","board"])
	elif clock.phase == Regatta.Phase.RESULTS:
		buttons["play"].text = "Next guest"
		_show(["play","practice","settings","board"])
	elif clock.phase == Regatta.Phase.PAUSED:
		_show(["resume","restart","quit"])
	else:
		_show(["pause"])
	_sync_switches()
	for key: String in buttons:
		_update_button_position(key)

func _show(keys: Array) -> void:
	for key in keys:
		buttons[key].show()

func _action(action: String) -> void:
	if buttons.has(action) and buttons[action].get_meta("visual_disabled",false):
		return
	match action:
		"play": _begin(false)
		"practice": _begin(true)
		"settings", "help", "credits":
			screen = action
		"pause": _interrupt("The turn was paused.")
		"resume":
			screen = ""
			clock.resume(Time.get_ticks_usec())
		"restart": _begin(false)
		"quit": screen = "confirm"
		"confirm":
			screen = ""
			clock.attract()
		"back":
			screen = "settings" if screen == "credits" else ""
		"sound", "music", "motion", "contrast", "difficulty": _settings(action)
		"board":
			if _bridge_has("board"):
				bridge.board()
				board_note = "Open the score board below."
			else:
				board_note = "Use the Web booth package."
	_sync_buttons()
	_web_update()

func _begin(practice_requested: bool) -> void:
	if not foreground:
		return
	_read_booth_config()
	postcard.qr_rows.clear()
	var info: Dictionary = {}
	if _bridge_has("start"):
		var parsed = JSON.parse_string(str(bridge.start(practice_requested)))
		if parsed is Dictionary:
			info = parsed
		if info.get("spectator",false):
			board_note = "Play in the first game tab."
			_web_update()
			return
	screen = ""
	var picked := ["Tern","Gull","Puffin","Skua","Sandpiper","Petrel"]
	alias_text = info.get("alias","%s %03d" % [picked[randi_range(0,picked.size()-1)],randi_range(1,999)])
	active_run = info.get("run","")
	day = info.get("day",Time.get_date_string_from_system())
	ranking = ""
	board_note = ""
	pad = -1
	audio.silence()
	clock.begin(Time.get_ticks_usec(),practice_requested,difficulty)

func _bridge_has(method_name: String) -> bool:
	if bridge == null:
		return false
	# A JavaScriptObject reports no methods through has_method, so trust the host page that ships with this build.
	if bridge is JavaScriptObject:
		return true
	return bridge.has_method(method_name)

func _read_booth_config() -> void:
	if not _bridge_has("config"):
		return
	var parsed = JSON.parse_string(str(bridge.config()))
	if not parsed is Dictionary:
		return
	var configured_name = parsed.get("name")
	if configured_name is String and not configured_name.strip_edges().is_empty():
		booth_name = configured_name.strip_edges()
	var configured_accent = parsed.get("accent")
	if configured_accent is String and configured_accent.length() == 7 and configured_accent.begins_with("#") and Color.html_is_valid(configured_accent):
		booth_accent = Color.from_string(configured_accent,booth_accent)
	if parsed.has("scoreToBeat"):
		var configured_score = parsed["scoreToBeat"]
		if configured_score == null:
			score_to_beat = -1
		elif typeof(configured_score) in [TYPE_INT,TYPE_FLOAT]:
			var score_value := float(configured_score)
			if is_finite(score_value) and score_value == floorf(score_value):
				score_to_beat = int(score_value)
	postcard.booth_name = booth_name
	postcard.booth_accent = booth_accent
	postcard.score_to_beat = score_to_beat

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		foreground = false
		if is_node_ready():
			_interrupt("The game window lost focus.")
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN:
		foreground = true

func _interrupt(explanation: String) -> void:
	held_sources.clear()
	pad = -1
	audio.silence(foreground)
	clock.interrupt(Time.get_ticks_usec(),explanation)

func _pad_connection(device: int, connected: bool) -> void:
	if not connected and pad == device:
		_interrupt("The active controller disconnected.")

func _source(event: InputEvent) -> String:
	# A touch and its emulated mouse event are one physical press.
	if event.device == InputEvent.DEVICE_ID_EMULATION:
		return ""
	if event is InputEventKey:
		const KEYS := [KEY_SPACE,KEY_ENTER,KEY_KP_ENTER]
		if event.physical_keycode in KEYS or event.keycode in KEYS:
			return "key-%d" % (event.physical_keycode if event.physical_keycode != 0 else event.keycode)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		return "mouse"
	elif event is InputEventScreenTouch:
		return "touch-%d" % event.index
	return ""

func _hold_start_input(event: InputEvent) -> void:
	# Starting hides the button. Its release still reaches _input, even off-button.
	if event is InputEventKey and not event.is_action_pressed("ui_accept",false,true):
		return
	var source := _source(event)
	if event.is_pressed() and not source.is_empty():
		held_sources[source] = true

func _input(event: InputEvent) -> void:
	if event is InputEventKey and (event.physical_keycode == KEY_ESCAPE or event.keycode == KEY_ESCAPE) and event.pressed and not event.echo:
		if screen != "":
			_action("back")
		else:
			_interrupt("The turn was paused.")
		get_viewport().set_input_as_handled()
		return
	if event is InputEventJoypadButton:
		_gamepad_input(event)
		return
	var source := _source(event)
	if source.is_empty() or event.is_echo():
		return
	if not event.is_pressed():
		held_sources.erase(source)
	if event is InputEventKey and get_viewport().gui_get_focus_owner() == null:
		if event.pressed:
			_press_source(source)
		get_viewport().set_input_as_handled()

func _gamepad_input(event: InputEventJoypadButton) -> void:
	var source := "pad-%d" % event.device
	if event.button_index == JOY_BUTTON_A:
		if not event.pressed:
			held_sources.erase(source)
		else:
			var selected := get_viewport().gui_get_focus_owner()
			if selected is Button and selected.visible:
				selected.pressed.emit()
				if clock.phase == Regatta.Phase.CUE or clock.phase == Regatta.Phase.PLAY:
					pad = event.device
					held_sources[source] = true
			elif _press_source(source):
				pad = event.device
		get_viewport().set_input_as_handled()
	elif event.pressed and [JOY_BUTTON_DPAD_LEFT,JOY_BUTTON_DPAD_UP,JOY_BUTTON_DPAD_RIGHT,JOY_BUTTON_DPAD_DOWN].has(event.button_index):
		var shown: Array[Button] = []
		for item: Button in buttons.values():
			if item.visible:
				shown.append(item)
		if not shown.is_empty():
			var before := shown.find(get_viewport().gui_get_focus_owner())
			var direction := -1 if [JOY_BUTTON_DPAD_LEFT,JOY_BUTTON_DPAD_UP].has(event.button_index) else 1
			shown[0 if before < 0 else posmod(before+direction,shown.size())].grab_focus()
			get_viewport().set_input_as_handled()
	elif event.button_index == JOY_BUTTON_START:
		var start_source := "pad-start-%d" % event.device
		if not event.pressed:
			held_sources.erase(start_source)
		elif clock.phase == Regatta.Phase.PAUSED and screen == "" and foreground:
			_action("resume")
			if clock.phase in [Regatta.Phase.CUE,Regatta.Phase.PLAY]:
				pad = event.device
				held_sources[start_source] = true
		else:
			_interrupt("The turn was paused.")
		get_viewport().set_input_as_handled()
	elif event.pressed and event.button_index == JOY_BUTTON_B and screen != "":
		_action("back")
		get_viewport().set_input_as_handled()

func _unhandled_input(event: InputEvent) -> void:
	if (event is InputEventMouseButton or event is InputEventScreenTouch) and event.pressed:
		var source := _source(event)
		if source.is_empty():
			return
		if event.position.y < 624:
			_press_source(source)
		get_viewport().set_input_as_handled()

func _press_source(source: String) -> bool:
	var was_released := held_sources.is_empty()
	held_sources[source] = true
	if not was_released or not foreground or screen != "":
		return false
	var now_us := Time.get_ticks_usec()
	clock.frame(now_us)
	match clock.phase:
		Regatta.Phase.ATTRACT, Regatta.Phase.RESULTS:
			_begin(false)
			if clock.phase == Regatta.Phase.CUE:
				held_sources[source] = true
				return true
		Regatta.Phase.PLAY:
			return clock.press(now_us)
	return false

func _web_event(arguments: Array) -> void:
	if arguments.is_empty():
		return
	match str(arguments[0]):
		"down": _press_source("web")
		"up": held_sources.erase("web")
		"blur":
			foreground = false
			_interrupt("The game window lost focus.")
		"focus": foreground = true
		"lease":
			_interrupt("Another window took the booth controls.")
		"practice", "resume", "restart", "practice-down", "resume-down", "restart-down":
			var command := str(arguments[0])
			var action := command.trim_suffix("-down")
			var allowed := clock.phase == Regatta.Phase.PAUSED
			if action == "practice":
				allowed = clock.phase in [Regatta.Phase.ATTRACT,Regatta.Phase.RESULTS]
			if allowed and foreground:
				_action(action)
				if command.ends_with("-down") and clock.phase in [Regatta.Phase.CUE,Regatta.Phase.PLAY]:
					held_sources["web"] = true
		"settings", "help":
			if clock.phase == Regatta.Phase.ATTRACT or clock.phase == Regatta.Phase.RESULTS:
				_action(str(arguments[0]))
		"credits":
			if screen == "settings":
				_action("credits")
		"pause": _action("pause")
		"back":
			if screen != "":
				_action("back")
		"sound", "music", "motion", "contrast", "difficulty":
			_action(str(arguments[0]))

func _changed(next: int) -> void:
	if [Regatta.Phase.ATTRACT,Regatta.Phase.RESULTS,Regatta.Phase.PAUSED].has(next):
		held_sources.clear()
		pad = -1
	postcard.visible = next == Regatta.Phase.RESULTS and screen == ""
	match next:
		Regatta.Phase.ATTRACT:
			screen = ""
			animation = 0.0
			board_note = ""
			active_run = ""
			audio.silence(true)
		Regatta.Phase.PAUSED: audio.silence(foreground)
		Regatta.Phase.CUE: audio.sound("bell")
		Regatta.Phase.RESULTS:
			audio.sound("last")
			var summary := clock.score()
			if clock.practice:
				ranking = "Practice  ·  no daily ranking"
			elif not summary["rankable"]:
				ranking = "No mail released  ·  no board entry"
			elif not _bridge_has("finish") or active_run == "":
				ranking = "Temporary score  ·  outside the booth board"
			else:
				ranking = "Saving daily score…"
				var stamp_values := PackedStringArray()
				for points in summary["stamps"]:
					stamp_values.append(str(points))
				bridge.finish(active_run,int(summary["points"]),int(summary["centered"]),int(summary["caught"]),
					int(summary["accepted"]),float(summary["distance"]),",".join(stamp_values))
			postcard.summary = summary
			postcard.records = clock.slots.duplicate()
			postcard.alias_text = alias_text
			postcard.day = day
			postcard.booth_name = booth_name
			postcard.booth_accent = booth_accent
			postcard.score_to_beat = score_to_beat
	_sync_buttons()
	_web_update()

func _next_stop(_index: int) -> void:
	audio.sound("bell")
	_web_update()

func _drop(_index: int, _tick: int) -> void:
	audio.sound("drop")
	_web_update()

func _result(hit: Dictionary) -> void:
	var points: int = hit["points"]
	var impact := "seal" if points == 100 else ("catch" if points == 60 else "miss")
	audio.sound("timeout" if hit.get("timeout",false) else impact)
	_web_update()

func _center_tick(index: int) -> int:
	var candidates: Array[int] = []
	for at in range(1,421):
		var flight := Course.bag(index, at * Course.STEP)
		var hit := Course.contact(index,flight,0,1,false)
		if hit.get("points") == 100:
			candidates.append(at)
	return candidates[candidates.size()/2] if not candidates.is_empty() else 160

func _process(delta: float) -> void:
	var now_us := Time.get_ticks_usec()
	clock.frame(now_us)
	animation += minf(delta,0.05)
	if bridge != null and now_us - last_poll > 250000:
		last_poll = now_us
		_poll_bridge()
	var slot := maxi(0,clock.slot)
	var time := clock.slot_tick * Course.STEP
	if clock.phase == Regatta.Phase.PLAY and foreground:
		audio.beat(slot,clock.slot_tick)
	var held_bag := clock.flight == null and clock.outcome.is_empty()
	var shown_bag := Vector2.ZERO
	var outcome := clock.outcome
	var is_still := not outcome.is_empty() and time - float(outcome["at"]) < 0.75
	if clock.flight != null and outcome.is_empty():
		shown_bag = clock.flight.point(time-clock.flight.release_time)
	if clock.phase == Regatta.Phase.ATTRACT or clock.phase == Regatta.Phase.CUE or clock.phase == Regatta.Phase.RESULTS:
		slot = 0
		time = fmod(animation,5.0) if clock.phase == Regatta.Phase.ATTRACT and not reduce_motion else 0.0
		outcome = {}
		is_still = false
		held_bag = true
		if clock.phase == Regatta.Phase.ATTRACT and time >= ghost_flight.release_time:
			held_bag = false
			if time < float(ghost_hit["at"]):
				shown_bag = ghost_flight.point(time-ghost_flight.release_time)
			elif time < float(ghost_hit["at"]) + 0.75:
				outcome = ghost_hit
				is_still = true
			else:
				held_bag = true
	stage.animation = animation
	stage.motion = not reduce_motion and clock.phase != Regatta.Phase.PAUSED
	stage.contrast = contrast
	stage.slot = slot
	stage.local_time = time
	stage.has_bag = held_bag
	stage.bag_position = shown_bag
	stage.outcome = outcome
	stage.still = is_still
	stage.practice = clock.practice and clock.phase == Regatta.Phase.PLAY
	stage.difficulty = difficulty
	stage.ghost = clock.phase == Regatta.Phase.ATTRACT
	var released := ghost_tick if stage.ghost else clock.release_tick
	var since := time-released*Course.STEP
	stage.wing_fold = sin(PI*since/0.16) if stage.motion and released >= 0 and since >= 0 and since < 0.16 else 0.0
	stage.paint()
	postcard.visible = clock.phase == Regatta.Phase.RESULTS and screen == ""
	if postcard.visible:
		postcard.reduced = reduce_motion
		postcard.ranking = ranking
		postcard.time_left = (Regatta.PLAY_END + Regatta.OUTRO_TICKS - clock.tick) * Course.STEP
		postcard.queue_redraw()
	queue_redraw()

func _poll_bridge() -> void:
	if clock.phase != Regatta.Phase.RESULTS or active_run == "":
		return
	if _bridge_has("result"):
		var status := str(bridge.result(active_run))
		if status != "" and status != ranking:
			ranking = status
			_web_update()
	if _bridge_has("alias"):
		var guest_alias := str(bridge.alias(active_run))
		if not guest_alias.is_empty():
			alias_text = guest_alias
			postcard.alias_text = guest_alias
			postcard.queue_redraw()
	if _bridge_has("qr") and postcard.qr_rows.is_empty():
		var qr_value := str(bridge.qr(active_run))
		var rows := _decode_qr_rows(qr_value)
		if not rows.is_empty():
			postcard.qr_rows = rows
			postcard.queue_redraw()

func _decode_qr_rows(qr_value: String) -> Array[String]:
	var rows: Array[String] = []
	if qr_value.is_empty():
		return rows
	var parsed_qr = JSON.parse_string(qr_value)
	if not parsed_qr is Dictionary or not parsed_qr.get("rows") is Array:
		return rows
	var valid := true
	for row_value in parsed_qr["rows"]:
		if not row_value is String:
			valid = false
			break
		var row: String = row_value
		if rows.size() > 0 and row.length() != rows[0].length():
			valid = false
			break
		for column in range(row.length()):
			if row.substr(column,1) not in ["0","1"]:
				valid = false
				break
		if not valid:
			break
		rows.append(row)
	if valid and not rows.is_empty() and rows.size() == rows[0].length():
		return rows
	return []

func _web_update() -> void:
	if not _bridge_has("update"):
		return
	var phase_name: String = ["attract","cue","play","results","paused"][clock.phase]
	var message := "Tap to play. Release, then tap to drop a bag."
	if clock.phase == Regatta.Phase.CUE:
		message = "First ferry approaching. Release the start control."
	elif clock.phase == Regatta.Phase.PLAY:
		var stop := maxi(0,clock.slot)
		var wind := _breeze(Course.STOPS[stop].z)
		message = "%s. %s. %s" % [Course.NAMES[stop],wind,_delivery_text()]
		if clock.outcome.has("error"):
			var error := float(clock.outcome["error"])
			var direction := "right" if error > 0.0 else "left"
			message += ". %.1f units %s of the hatch." % [absf(error),direction]
	elif clock.phase == Regatta.Phase.RESULTS:
		var stats := clock.score()
		message = "%d of 800 points. %d centered, %d caught. %s" % [stats["points"],stats["centered"],stats["caught"],ranking]
	elif clock.phase == Regatta.Phase.PAUSED:
		message = clock.reason + " Resume in practice or start a fresh turn."
	var payload := JSON.stringify({"phase":phase_name,"panel":screen,"label":message,"audio":sound_enabled,"music":music_enabled,"motion":reduce_motion,"contrast":contrast,"difficulty":difficulty})
	if last_status != payload:
		last_status = payload
		bridge.update(payload)

func _breeze(wind: float) -> String:
	if wind == 0.0:
		return "Still air"
	var force := "Light" if absf(wind) < 60.0 else ("Steady" if absf(wind) < 100.0 else "Strong")
	return "%s %s" % [force,"eastward" if wind > 0.0 else "westward"]

func _delivery_text() -> String:
	var hit := clock.outcome
	if hit.is_empty():
		return "Tap to drop" if clock.flight == null else "Mail in flight"
	if hit.get("timeout",false):
		return "Too late"
	var points: int = hit["points"]
	return "Hatch sealed" if points == 100 else ("Deck catch" if points == 60 else "Overboard")

func _draw() -> void:
	if heavy == null:
		return
	surface(Rect2(0,623,1280,97),Palette.CREAM,4,24,4)
	surface(Rect2(472,644,50,47),Palette.WHITE,3,18,4)
	centered("0.5.0",497,674,15,INK,true)
	surface(Rect2(528,644,205,47),Palette.SUN,3,22,4)
	centered("SPACE / ENTER / TAP / A",630,674,13,INK,true)
	if clock.phase == Regatta.Phase.ATTRACT:
		_draw_title()
	elif clock.phase == Regatta.Phase.CUE:
		surface(Rect2(420,308,440,153),Palette.WHITE)
		surface(Rect2(428,316,424,44),Palette.SUN,0,18,0)
		centered("First ferry approaching",640,347,22,INK,true,true)
		centered("Release the start control",640,394,23,INK,true)
		centered("Opening in %d" % maxi(1,ceili((Regatta.CUE_TICKS-clock.tick)*Course.STEP)),640,431,18,INK)
		label("AMBER HATCH  /  AIM FOR ITS CENTER",36,683)
	elif clock.phase == Regatta.Phase.PLAY or clock.phase == Regatta.Phase.PAUSED:
		_draw_run()
	if screen == "" and board_note != "" and [Regatta.Phase.ATTRACT,Regatta.Phase.RESULTS].has(clock.phase):
		surface(Rect2(444,571,392,41),Palette.WHITE,3,18,4)
		centered(_fit_title_line(board_note,360,15)["text"],640,597,15,INK,true)
	if screen != "" or clock.phase == Regatta.Phase.PAUSED:
		_draw_panel()

func _draw_title() -> void:
	surface(Rect2(36,77,388,342),Palette.WHITE)
	rule(Vector2(59,129),Vector2(399,129),GOLD,3)
	label("COASTAL MAIL SERVICE",61,114,INK)
	var title_font := StageInk.display_font()
	draw_string(title_font,Vector2(60,204),"Gullpost",HORIZONTAL_ALIGNMENT_LEFT,-1,64,GOLD)
	draw_string(title_font,Vector2(56,200),"Gullpost",HORIZONTAL_ALIGNMENT_LEFT,-1,64,INK)
	draw_string(title_font,Vector2(60,275),"Regatta",HORIZONTAL_ALIGNMENT_LEFT,-1,64,GOLD)
	draw_string(title_font,Vector2(56,271),"Regatta",HORIZONTAL_ALIGNMENT_LEFT,-1,64,INK)
	var rows := title_baselines(0)
	rule(Vector2(59,float(rows["rule"])),Vector2(399,float(rows["rule"])),GOLD,3)
	var copy := title_copy()
	var skill_lines := _wrap_panel_text(str(copy["skill"]),352,22)
	rows = title_baselines(skill_lines.size())
	for index in range(skill_lines.size()):
		say(skill_lines[index],56,float(rows["skill_first"])+index*24,22,INK,true)
	say(str(copy["lead"]),56,float(rows["lead"]),20,INK)
	var booth_fit := _fit_title_line(str(copy["booth"]),352,16)
	say(booth_fit["text"],56,float(rows["booth"]),int(booth_fit["size"]),INK)
	rule(Vector2(373,float(rows["booth"])+4),Vector2(399,float(rows["booth"])+4),booth_accent,3)
	label("SPACE / ENTER / TOUCH / A",56,float(rows["keys"]),INK)
	surface(Rect2(437,174,178,180),Palette.CREAM,4,26,7)
	var standing_gull := StageInk.harbor_gull()
	if standing_gull:
		draw_texture_rect(standing_gull,Rect2(440,177,172,170),false)
	else:
		mail_gull(Vector2(526,264),2.6,false,stage.wing_fold,stage.local_time)
	surface(Rect2(975,75,270,163),Palette.CREAM)
	label("DEPARTURES  /  " + Course.ID,998,108,INK)
	say("The mail run",997,152,29,INK,true,true)
	say("Watch one landing.",998,193,19,INK)
	say("100 for the hatch",998,218,15,INK)

# Baselines on the title panel (y 77 to 419). The skill line sits 12 px or more under the gold rule.
static func title_baselines(skill_line_count: int) -> Dictionary:
	var count := maxi(1,skill_line_count)
	var first := 308.0
	var last := first + float(count - 1) * 24.0
	return {"rule":278.0,"skill_first":first,"skill_last":last,"lead":last + 28.0,"booth":last + 49.0,"keys":401.0}

func title_copy() -> Dictionary:
	return {"skill":"Lead the target. The same timing as a skillshot.","lead":"Lead the moving hatch.","booth":booth_name}

func _wrap_panel_text(value: String, max_width: float, font_size: int) -> Array[String]:
	var lines: Array[String] = []
	var line := ""
	var font: Font = heavy if heavy != null else StageInk.text_font(700)
	for word in value.split(" "):
		var candidate := word if line.is_empty() else line + " " + word
		if not line.is_empty() and font.get_string_size(candidate,HORIZONTAL_ALIGNMENT_LEFT,-1,font_size).x > max_width:
			lines.append(line)
			line = word
		else:
			line = candidate
	if not line.is_empty():
		lines.append(line)
	return lines

func _fit_title_line(value: String, max_width: float, start_size: int) -> Dictionary:
	var text := value
	var size := start_size
	var font: Font = heavy if heavy != null else StageInk.text_font(700)
	while size > 1 and font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x > max_width:
		size -= 1
	while not text.is_empty() and font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x > max_width:
		text = text.left(text.length()-1)
	return {"text":text,"size":size}


static func unscored_stop_text_color() -> Color:
	return Palette.NAVY

func _draw_run() -> void:
	var index := maxi(0,clock.slot)
	var stats := clock.score()
	var left_card := Rect2(36,84,267,143)
	var right_card := Rect2(968,82,277,149)
	surface(left_card,Palette.WHITE)
	label("PRACTICE" if clock.practice else "TODAY'S MAIL RUN",53,111,INK)
	var badge := Rect2(51,124,56,56)
	surface(badge,Palette.SUN,4,28,4)
	centered("%02d" % (index+1),badge.get_center().x,badge.position.y+38,32,INK,true,true)
	say(Course.NAMES[index],119,150,22,INK,true)
	say("STOP %d OF 8" % (index+1),119,178,14,INK,true)
	surface(right_card,Palette.WHITE)
	label("POSTAGE EARNED",989,112,INK)
	say("%d" % stats["points"],989,165,48,INK,true,true)
	say("/ 800",1106,160,22,INK,true)
	say("%d centered  ·  %d caught" % [stats["centered"],stats["caught"]],989,203,18,INK,true)
	surface(Rect2(979,250,254,35),Palette.WHITE,4,17,5)
	var wind: float = Course.STOPS[index].z
	centered(_breeze(wind),1108 if wind == 0 else 1136,274,16,INK,true)
	if wind != 0.0:
		var vector := Vector2(signf(wind)*(10+absf(wind)*0.12),0)
		var tip := Vector2(1016,267)+vector
		var arrow_color: Color = Palette.MINT if wind > 0.0 else Palette.TOMATO
		rule(tip-vector*2,tip,arrow_color,3)
		rule(tip,tip+Vector2(-signf(wind)*8,-6),arrow_color,3)
		rule(tip,tip+Vector2(-signf(wind)*8,6),arrow_color,3)
	var hit := clock.outcome
	var body := "Rope swing + moving deck" if hit.is_empty() else ""
	var grade := INK
	if not hit.is_empty():
		if hit.get("timeout",false):
			body = "No bag released"
			grade = RED
		else:
			body = "%+.1f units from hatch" % hit["error"]
			grade = Palette.DEEP_MINT if hit["points"] == 60 else INK
	elif clock.flight != null:
		body = "Momentum carries the bag"
	surface(Rect2(36,300,300,121),Palette.WHITE)
	say(_delivery_text(),53,348,22,grade,true)
	if not hit.is_empty() and not hit.get("timeout",false):
		centered("+%d" % hit["points"] if hit["points"] > 0 else "0",290,348,20,grade,true)
	say(body,53,382,18,INK,true)
	if hit.is_empty() and clock.flight == null:
		var fraction := maxf(0,1.0-clock.slot_tick/420.0)
		var bar := Rect2(54,397,263,18)
		var outline := StyleBoxFlat.new()
		outline.bg_color = Palette.NAVY
		outline.set_corner_radius_all(9)
		draw_style_box(outline,bar)
		var fill := StyleBoxFlat.new()
		fill.bg_color = Palette.MINT if fraction > 0.66 else (Palette.SUN if fraction > 0.33 else Palette.TOMATO)
		fill.set_corner_radius_all(6)
		var fill_width := 257.0*fraction
		if fill_width > 0.0:
			draw_style_box(fill,Rect2(57,400,fill_width,12))
	var elapsed := float(clock.slot_tick)*Course.STEP-float(hit.get("at",0.0)) if not hit.is_empty() else -1.0
	if not hit.is_empty():
		_draw_confetti(hit,elapsed)
		_draw_mascot_bubble(hit,elapsed)
	for stamp in range(8):
		var scored := stamp < clock.slots.size()
		var points := int(clock.slots[stamp]["points"]) if scored else -1
		var tone: Color = Palette.MINT if points == 100 else (Palette.SUN if points == 60 else (Palette.TOMATO if scored else Palette.CREAM))
		_draw_stamp(Vector2(64+stamp*55,667),tone,points)
	if clock.practice:
		surface(Rect2(846,566,394,44),Palette.CREAM,4,22,4)
		say("Dots show the predicted flight.",862,595,17,INK,true)

func _draw_stamp(center: Vector2, fill: Color, points: int) -> void:
	var scallop := PackedVector2Array()
	for index in range(36):
		var angle := TAU*float(index)/36.0
		var radius := 19.0+1.5*cos(angle*12.0)
		scallop.append(center+Vector2.from_angle(angle)*radius)
	draw_colored_polygon(scallop,fill)
	if points < 0:
		for index in range(0,scallop.size(),2):
			draw_line(scallop[index],scallop[(index+1)%scallop.size()],Palette.NAVY,2.4,true)
	else:
		var outline := scallop.duplicate()
		outline.append(outline[0])
		draw_polyline(outline,Palette.NAVY,2.4,true)
		if points == 100 or points == 60:
			draw_line(center+Vector2(-7,1),center+Vector2(-2,6),Palette.NAVY,3.2,true)
			draw_line(center+Vector2(-2,6),center+Vector2(8,-6),Palette.NAVY,3.2,true)
		else:
			draw_line(center+Vector2(-6,-6),center+Vector2(6,6),Palette.NAVY,3.2,true)
			draw_line(center+Vector2(6,-6),center+Vector2(-6,6),Palette.NAVY,3.2,true)

func _draw_confetti(hit: Dictionary, elapsed: float) -> void:
	if int(hit.get("points",0)) != 100 or reduce_motion or elapsed < 0.0 or elapsed >= 1.0:
		return
	var colors: Array[Color] = [Palette.SUN,Palette.MINT,Palette.TOMATO,Palette.SKY]
	var progress := clampf(elapsed,0.0,1.0)
	var landing_x := clampf(float(hit.get("bag",640.0)),0.0,1280.0)
	for index in range(28):
		var angle := TAU*float(index)/28.0+progress*0.45
		var spread := 8.0+float(index%7)*3.2
		var x := landing_x+cos(angle)*spread
		var y := Flight.DECK_Y-16.0-float((index*11)%24)+progress*(42.0+float(index%5)*5.0)
		var size := 3.0+float(index%3)
		draw_rect(Rect2(x-size/2.0,y-size/2.0,size,size),colors[index%colors.size()],true)

func _draw_mascot_bubble(hit: Dictionary, elapsed: float) -> void:
	if elapsed < 0.0 or elapsed >= 1.4:
		return
	var bubble := Rect2(40,470,170,126)
	var tail := PackedVector2Array([Vector2(73,588),Vector2(91,588),Vector2(82,619)])
	var shadow_tail := PackedVector2Array()
	for point in tail:
		shadow_tail.append(point+Vector2(0,5))
	draw_colored_polygon(shadow_tail,Palette.NAVY)
	surface(bubble,Palette.WHITE,5,24,7)
	draw_colored_polygon(tail,Palette.WHITE)
	tail.append(tail[0])
	draw_polyline(tail,Palette.NAVY,4.0,true)
	var points := int(hit.get("points",0))
	var picture := "mascot-cheer.png" if points == 100 else ("mascot-wink.png" if points > 0 else "mascot-gasp.png")
	var mascot := StageInk.plate("res://art/"+picture,Vector2(300,300))
	if mascot:
		draw_texture_rect(mascot,Rect2(53,481,56,56),false)
	else:
		mail_gull(Vector2(81,525),0.72,false,0.0,0.0)
	var message := "HATCH SEALED" if points == 100 else ("DECK CATCH" if points > 0 else ("TOO LATE" if hit.get("timeout",false) else "OVERBOARD!"))
	centered(message,125,574,18,INK,true)

func _draw_panel() -> void:
	draw_rect(Rect2(0,0,1280,720),Color(Palette.NAVY,0.38))
	if screen == "settings":
		var panel := Rect2(115,123,1050,487)
		_panel_surface(panel,"Settings")
		say("Sound and music",153,270,21,INK,true)
		say("Use the music switch for the tune only.",153,292,16,Palette.STEEL)
		say("Motion",153,340,21,INK,true)
		say("Reduced motion keeps the screen still.",153,362,16,Palette.STEEL)
		say("Contrast",153,410,21,INK,true)
		say("Bright markings stay easy to follow.",153,432,16,Palette.STEEL)
		say("Difficulty",153,480,21,INK,true)
		say("Booth widens the last four ferries.",153,502,16,Palette.STEEL)
		say("Touch each pill to change its setting.",153,561,17,INK)
	elif screen == "help":
		var panel := Rect2(115,123,1050,487)
		_panel_surface(panel,"How to play")
		say("Lead the ferry",157,248,35,INK,true,true)
		var skill_help := "Lead the target. The same timing as a skillshot."
		if StageInk.text_font(600).get_string_size(skill_help,HORIZONTAL_ALIGNMENT_LEFT,-1,18).x <= 1018:
			say(skill_help,157,278,18,INK)
		say("1  Release the start key or lift your finger.",157,320,23,INK)
		say("2  Tap again while the bag swings toward the ferry.",157,370,23,INK)
		say("3  Aim for where the hatch will be when the bag lands.",157,420,23,INK)
		say("100  Hatch     60  Deck     0  Water",157,481,21,INK,true)
		say("Practice shows the path and gives you a wider deck.",157,548,19,INK)
	elif screen == "credits":
		var panel := Rect2(115,123,1050,487)
		_panel_surface(panel,"Credits")
		say("Original course, music and harbor cues. Built in Godot.",157,278,23,INK)
		say("Pictures made for this project. Fonts: Lilita One and Fredoka.",157,328,23,INK)
		say("See the booth guide for artwork, engine and font notices.",157,378,23,INK)
		say("Version 0.5.0  /  Course " + Course.ID,157,460,20,INK,true)
	elif screen == "confirm":
		var panel := Rect2(322,235,636,297)
		_panel_surface(panel,"End turn")
		centered("The current postcard will be discarded.",640,370,22,INK)
	else:
		var panel := Rect2(313,188,654,366)
		_panel_surface(panel,"Paused")
		centered(clock.reason,640,327,21,INK)
		centered("The route stays open for ten seconds.",640,366,19,INK)

func _panel_surface(rect: Rect2, heading: String) -> void:
	surface(rect,Palette.WHITE,8,28,10)
	surface(Rect2(rect.position+Vector2(8,8),Vector2(rect.size.x-16,68)),Palette.SUN,0,20,0)
	say(heading,rect.position.x+38,rect.position.y+55,34,INK,true,true)
