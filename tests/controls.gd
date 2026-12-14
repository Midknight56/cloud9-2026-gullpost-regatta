extends SceneTree

const Main = preload("res://ui/Main.tscn")
const Regatta = preload("res://sim/Regatta.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

func joy(button: JoyButton, pressed: bool = true) -> InputEventJoypadButton:
	var event := InputEventJoypadButton.new()
	event.button_index = button
	event.device = 2
	event.pressed = pressed
	return event

func key(code: Key, pressed: bool = true) -> InputEventKey:
	var event := InputEventKey.new()
	event.physical_keycode = code
	event.pressed = pressed
	return event

func advance_to_play(game) -> void:
	var now := Time.get_ticks_usec()
	game.clock.epoch_us = now - 2200000
	game.clock.last_frame_us = now - 2200000
	for advance in range(22):
		game.clock.frame(now - 2100000 + advance * 100000)

func start_input(source: String, pressed: bool, point := Vector2(600,300)) -> InputEvent:
	if source == "mouse":
		var mouse := InputEventMouseButton.new()
		mouse.position = point
		mouse.global_position = point
		mouse.button_index = MOUSE_BUTTON_LEFT
		mouse.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
		mouse.pressed = pressed
		return mouse
	if source == "touch":
		var touch := InputEventScreenTouch.new()
		touch.index = 3
		touch.position = point
		touch.pressed = pressed
		return touch
	var keyboard := key(KEY_ENTER,pressed)
	keyboard.keycode = KEY_ENTER
	return keyboard

func check_gui_starts(game) -> void:
	root.notify_mouse_entered()
	for entry in [
		["play",Regatta.Phase.ATTRACT], ["practice",Regatta.Phase.ATTRACT],
		["play",Regatta.Phase.RESULTS], ["practice",Regatta.Phase.RESULTS],
		["restart",Regatta.Phase.PAUSED], ["resume",Regatta.Phase.PAUSED]
	]:
		for source in ["mouse","touch","keyboard"]:
			game.clock.attract()
			if entry[1] == Regatta.Phase.RESULTS:
				game.clock.begin(0)
				for tick in range(1,421):
					game.clock.frame(tick * 100000)
			elif entry[1] == Regatta.Phase.PAUSED:
				game.clock.begin(Time.get_ticks_usec())
				game.clock.interrupt(Time.get_ticks_usec(),"Paused during cue")
			var button: Button = game.buttons[entry[0]]
			var label := "%s from %s via %s" % [button.text, Regatta.Phase.keys()[entry[1]], source]
			if source == "keyboard":
				button.grab_focus()
			root.push_input(start_input(source,true,button.get_global_rect().get_center()),true)
			var practice: bool = entry[0] in ["practice","resume"]
			check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice == practice,label + " starts the right turn")
			advance_to_play(game)
			root.push_input(key(KEY_SPACE),true)
			check(game.clock.phase == Regatta.Phase.PLAY and game.clock.queued == -1 and game.clock.accepted == 0,label + " blocks Space while held")
			# Release away from the now-hidden button, with Space still held.
			root.push_input(start_input(source,false),true)
			root.push_input(key(KEY_KP_ENTER),true)
			check(game.clock.queued == -1 and game.clock.accepted == 0,label + " waits for all inputs to lift")
			root.push_input(key(KEY_KP_ENTER,false),true)
			root.push_input(key(KEY_SPACE,false),true)
			root.push_input(key(KEY_SPACE),true)
			check(game.clock.queued > 0,label + " allows a fresh press after release")
			root.push_input(key(KEY_SPACE,false),true)
	game.clock.attract()

func check_harbor_starts(game) -> void:
	var center := Vector2(root.size) / 2.0
	for source in ["mouse","touch"]:
		# Let Godot generate the companion mouse event for touch.
		Input.parse_input_event(start_input(source,true,center))
		Input.flush_buffered_events()
		check(game.clock.phase == Regatta.Phase.CUE and game.held_sources.size() == 1,source + " starts one hold in the harbor")
		advance_to_play(game)
		root.push_input(key(KEY_ENTER),true)
		check(game.clock.queued == -1,source + " harbor press blocks Enter")
		root.push_input(key(KEY_ENTER,false),true)
		Input.parse_input_event(start_input(source,false,center))
		Input.parse_input_event(start_input(source,true,center))
		Input.parse_input_event(start_input(source,false,center))
		Input.flush_buffered_events()
		check(game.clock.queued > 0 and game.held_sources.is_empty(),source + " harbor press drops after release")
		game.clock.attract()

func check_web_starts(game) -> void:
	for command in ["practice","resume","restart"]:
		game.clock.attract()
		if command != "practice":
			game.clock.begin(Time.get_ticks_usec())
			game.clock.interrupt(Time.get_ticks_usec(),"Paused during cue")
		game._web_event([command+"-down"])
		check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice == (command != "restart"),command + " starts via portrait keyboard")
		advance_to_play(game)
		root.push_input(joy(JOY_BUTTON_A),true)
		root.push_input(joy(JOY_BUTTON_A,false),true)
		check(game.clock.phase == Regatta.Phase.PLAY and game.clock.queued == -1,command + " blocks controller while held")
		game._web_event(["up"])
		game._web_event(["down"])
		check(game.clock.queued > 0,command + " allows a fresh mobile tap")
		game._web_event(["up"])
	game.clock.attract()

func _run() -> void:
	var game = Main.instantiate()
	root.add_child(game)
	game.audio.set_enabled(false)
	await process_frame
	check_gui_starts(game)
	check_harbor_starts(game)
	check_web_starts(game)
	game._input(joy(JOY_BUTTON_DPAD_RIGHT))
	check(root.gui_get_focus_owner() == game.buttons["play"],"controller menu focus starts at Play")
	game._input(joy(JOY_BUTTON_DPAD_RIGHT))
	check(root.gui_get_focus_owner() == game.buttons["practice"],"controller can choose practice")
	game._input(joy(JOY_BUTTON_A))
	check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice,"controller selects practice")
	check(game.pad == 2,"starting controller is tracked")
	game._input(joy(JOY_BUTTON_A,false))
	game._pad_connection(2,false)
	check(game.clock.phase == Regatta.Phase.PAUSED and not game.clock.eligible,"disconnect interrupts and invalidates")
	game._input(joy(JOY_BUTTON_START))
	check(game.clock.phase == Regatta.Phase.CUE and game.clock.practice,"controller resumes inside practice")
	advance_to_play(game)
	game._input(joy(JOY_BUTTON_A))
	game._input(joy(JOY_BUTTON_A,false))
	check(game.clock.queued == -1,"held Start blocks the controller face button")
	game._web_event(["down"])
	game._web_event(["up"])
	check(game.clock.queued == -1,"releasing A keeps Start held against mobile taps")
	game._input(joy(JOY_BUTTON_START,false))
	game._input(joy(JOY_BUTTON_A))
	check(game.clock.queued > 0,"A drops after Start is released")
	game._input(joy(JOY_BUTTON_A,false))
	game.clock.attract()
	game._input(key(KEY_SPACE))
	check(game.clock.phase == Regatta.Phase.CUE,"primary keyboard starts a new run")
	advance_to_play(game)
	check(game.clock.phase == Regatta.Phase.PLAY,"cue advances through the normal game model")
	game._input(key(KEY_ENTER))
	check(game.clock.queued == -1,"a second key cannot drop while Start is held")
	game._input(key(KEY_ENTER,false))
	game._input(key(KEY_SPACE,false))
	game._input(key(KEY_ENTER))
	check(game.clock.queued > 0,"new key registration drops a bag")
	game._notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
	check(game.held_sources.is_empty(),"focus loss releases all input sources")
	check(game.clock.queued == -1 and not game.clock.eligible,"focus loss clears the queued stamp")
	check(game.clock.phase == Regatta.Phase.PAUSED,"focus loss opens pause")
	game._notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	game._input(joy(JOY_BUTTON_START))
	check(game.clock.phase == Regatta.Phase.PLAY and game.clock.practice,"practice resume uses the same delivery")
	game.clock.attract()
	game._action("help")
	check(game.screen == "help" and game.buttons["back"].visible,"help is usable from title")
	game._input(joy(JOY_BUTTON_B))
	check(game.screen.is_empty(),"controller back leaves the panel")

	game.clock.begin(1000000)
	game.held_sources["mouse"] = true
	game.pad = 2
	game.clock.frame(1251000)
	check(game.clock.phase == Regatta.Phase.PAUSED,"simulation stall opens the pause panel")
	check(game.held_sources.is_empty() and game.pad == -1,"simulation pause clears inputs and active controller")
	game._action("quit")
	check(game.screen == "confirm","discard can be canceled while paused")
	game.clock.frame(11251000)
	check(game.clock.phase == Regatta.Phase.ATTRACT and game.screen.is_empty(),"discard dialog expires with the paused turn")

	for panel in ["settings", "credits", "help"]:
		game.clock.begin(0)
		for tick in range(1,421):
			game.clock.frame(tick * 100000)
		if panel == "credits":
			game._action("settings")
		game._action(panel)
		check(game.screen == panel and not game.buttons["play"].visible,"results open " + panel)
		game.clock.frame(50000000)
		check(game.clock.phase == Regatta.Phase.ATTRACT and game.screen.is_empty() and game.buttons["play"].visible,"idle reset closes " + panel)
		game._input(key(KEY_SPACE))
		check(game.clock.phase == Regatta.Phase.CUE,"fresh start after " + panel)
		game._input(key(KEY_SPACE,false))
		game.clock.attract()

	game.clock.begin(0)
	for tick in range(1,420):
		game.clock.frame(tick*100000)
	game.held_sources["mouse"] = true
	game.pad = 2
	game.clock.frame(42000000)
	check(game.clock.phase == Regatta.Phase.RESULTS and game.held_sources.is_empty() and game.pad == -1,"results clear previous controls")
	game._input(key(KEY_ENTER))
	check(game.clock.phase == Regatta.Phase.CUE and game.held_sources.has("key-%d" % KEY_ENTER),"next guest starts with a fresh press")
	print("%d injected control checks, %d failures" % [checks,failures.size()])
	for detail in failures:
		printerr(detail)
	quit(0 if failures.is_empty() else 1)
