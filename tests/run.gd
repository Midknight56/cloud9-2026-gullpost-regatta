extends SceneTree

const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")
const Course = preload("res://sim/Course.gd")
const Regatta = preload("res://sim/Regatta.gd")

var checks := 0
var failures: Array[String] = []
var best_ticks: Array[int] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, description: String) -> void:
	checks += 1
	if not value:
		failures.append(description)

func independent(slot: int, tick: int) -> Dictionary:
	var time := tick / 120.0
	var p: Vector3 = Course.STOPS[slot]
	var theta := 0.55 * sin(1.65 * time + p.x)
	var x := 640 + 215.0 * sin(theta)
	var y := 66 + 215.0 * cos(theta)
	var speed := 215 * 0.55 * 1.65 * cos(1.65 * time + p.x)
	var vx := speed * cos(theta)
	var vy := -speed * sin(theta)
	# Bisection on the vertical path keeps the reference distinct from the engine's quadratic root.
	var lower := 0.0
	var upper := 1.0
	for pass_index in range(42):
		var middle := (lower + upper) * 0.5
		if y + vy * middle + 525.0 * middle * middle + 15 < 545.0:
			lower = middle
		else:
			upper = middle
	var contact_time := (lower + upper) * 0.5
	var ferry_x := 640.0 + 185.0 * sin(1.15 * (time + contact_time) + p.y)
	var bag_x := x + vx * contact_time + p.z * contact_time * contact_time * 0.5
	var error := bag_x - ferry_x
	var gap := roundi(absf(error) * 1000)
	var grade := 100 if gap <= 30000 else (60 if gap <= 90000 else 0)
	return {"y":y,"x":x,"ferry_start":640.0 + 185.0 * sin(1.15 * time + p.y),
		"bag":bag_x,"elapsed":contact_time,"points":grade,"error":error}

func route() -> void:
	var catch_table: Array[int] = []
	var center_table: Array[int] = []
	var per_tick := PackedInt32Array()
	per_tick.resize(420)
	var max_flight := 0.0
	var greatest_naive_miss := 0.0
	var frame_disagreements := 0
	var sample_cases: Array[Array] = []
	for slot in range(8):
		var run_catches := 0
		var run_center := 0
		var longest_catch := 0
		var longest_center := 0
		var closest := INF
		var closest_tick := 0
		var closest_above := INF
		var above_landing := 0.0
		for tick in range(1,421):
			var t := tick * Course.STEP
			var bag := Course.bag(slot,t)
			var truth := independent(slot,tick)
			var actual: Dictionary = {}
			for n in range(1,121):
				actual = Course.contact(slot,bag,(n-1)*Course.STEP,n*Course.STEP,false)
				if not actual.is_empty():
					var sampled_t := n * Course.STEP
					var sampled_x := bag.point(sampled_t).x
					var sampled_ferry := Course.ferry(t+sampled_t,Course.STOPS[slot].y)
					var sampled_error := sampled_x-sampled_ferry
					var sampled_points := Flight.score(sampled_error,90.0)
					if sampled_points != actual["points"]:
						frame_disagreements += 1
						if sample_cases.size() < 3:
							sample_cases.append([slot+1,tick,actual["error"],sampled_error,actual["points"],sampled_points])
					break
			check(not actual.is_empty(),"slot %s tick %s crosses" % [slot,tick])
			if actual.is_empty():
				continue
			check(absf(float(actual["elapsed"])-float(truth["elapsed"])) < 0.000001,"intersection time")
			check(absf(float(actual["bag"])-float(truth["bag"])) < 0.0002,"intersection x")
			check(actual["points"] == truth["points"],"independent score")
			check(bag.origin.y + Flight.BAG_RADIUS < Flight.DECK_Y,"strictly clear on release")
			check(float(actual["elapsed"]) <= 1.0,"crossing at most one second")
			check(float(actual["at"]) <= 4.5,"half-second feedback budget")
			var end: float = actual["elapsed"]
			var probes: Array[float] = [0.0,end]
			if absf(bag.wind) > 0.01:
				probes.append(clampf(-bag.velocity.x/bag.wind,0,end))
			for probe in probes:
				var point := bag.point(probe)
				check(point.x >= Flight.BAG_RADIUS and point.x <= Course.STAGE_WIDTH-Flight.BAG_RADIUS,"bag visible")
			check(float(actual["ferry"]) - Course.DECK_HALF >= 0.0 and float(actual["ferry"]) + Course.DECK_HALF <= Course.STAGE_WIDTH,"deck visible")
			max_flight = maxf(max_flight,float(actual["elapsed"]))
			var error := absf(actual["error"])
			if error < closest:
				closest = error
				closest_tick = tick
			if absf(truth["x"]-truth["ferry_start"]) < closest_above:
				closest_above = absf(truth["x"]-truth["ferry_start"])
				above_landing = error
			if actual["points"] > 0:
				run_catches += 1
				per_tick[tick-1] += 1
			else:
				run_catches = 0
			run_center = run_center+1 if actual["points"] == 100 else 0
			longest_catch = maxi(run_catches,longest_catch)
			longest_center = maxi(run_center,longest_center)
		check(longest_catch >= 30,"continuous 0.25 seconds of catches")
		check(longest_center >= 12,"continuous 0.10 seconds centered")
		best_ticks.append(closest_tick)
		catch_table.append(longest_catch)
		center_table.append(longest_center)
		if closest_above < 30:
			greatest_naive_miss = maxf(greatest_naive_miss,above_landing)
		if slot == 3:
			print("East Lock: %.3f u apart at release, %.3f u apart at contact" % [closest_above,above_landing])
	check(Array(per_tick).max() == 6,"no fixed release catches more than six")
	check(greatest_naive_miss > 200.0,"currently aligned hatch can miss")
	check(catch_table == [378,364,206,196,64,54,47,45],"worked catch windows")
	check(center_table == [134,147,139,33,21,22,15,15],"worked center windows")
	print("Course %s | best %s | catch %s | center %s | max flight %.6f s | aligned miss %.3f u | frame-sampled grade differences %d" %
		[Course.ID,best_ticks,catch_table,center_table,max_flight,greatest_naive_miss,frame_disagreements])
	for sample in sample_cases:
		print("Bag %d, release tick %d: swept %.3f u for %d points, sampled %.3f u for %d." %
			[sample[0],sample[1],sample[2],sample[4],sample[3],sample[5]])

func thresholds() -> void:
	for width in [Course.DECK_HALF, Course.PRACTICE_HALF]:
		var tolerance: float = width - Flight.BAG_RADIUS
		for sign in [-1.0,1.0]:
			for edge in [tolerance/3.0, tolerance]:
				var inner := 100 if edge < tolerance else 60
				var outer := 60 if edge < tolerance else 0
				for delta in [-0.0006, 0.0, 0.0004, 0.0006]:
					var points := Flight.score(sign * (edge + delta), tolerance)
					check(points == (inner if delta < 0.0005 else outer), "rounded boundary at %s + %s, width %s" % [edge,delta,width])
	for pair in [[0,100],[30,100],[30.0004,100],[30.0006,60],[31,60],[90,60],[90.0004,60],[90.0006,0],[91,0]]:
		check(Flight.score(pair[0],90) == pair[1],"scoring tie %s" % pair[0])
		check(Flight.score(-pair[0],90) == pair[1],"signed tie %s" % pair[0])
	var right := Flight.new(0,Vector2(640,260),Vector2.ZERO,105)
	var left := Flight.new(0,Vector2(640,260),Vector2.ZERO,-105)
	check(right.point(0.4).x > 640 and left.point(0.4).x < 640,"wind sign")
	check(Swing.velocity(0,0).x > 0 and Swing.velocity(0,PI).x < 0,"tangent reversal")

func clock_checks() -> void:
	for timing in [[0,true,1],[1,true,1],[8333,true,1],[8334,true,2],[3499999,true,420],[3500000,false,-1]]:
		var game := Regatta.new()
		game.begin(0)
		feed_until(game,2000000,10000)
		feed_until(game,2000000+timing[0],10000)
		check(game.press(2000000+timing[0]) == timing[1],"input bin at %s microseconds" % timing[0])
		check(not game.press(2000000+timing[0]),"double press rejected")
		feed_until(game,5700000,10000)
		check(game.release_tick == timing[2],"accepted boundary at %s microseconds" % timing[0])
		if timing[1]:
			check(game.accepted == 1 and not game.outcome.get("timeout",false),"last release cannot become timeout")
		else:
			check(game.outcome.get("timeout",false),"cutoff gives timeout")
	# One picture moves the run by a quarter second at most. A longer stall holds the run. Over one second it pauses.
	for interval: int in [67000,250000,1000000,1000001]:
		var game := Regatta.new()
		game.begin(0)
		game.frame(interval)
		if interval <= 1000000:
			check(game.phase == Regatta.Phase.CUE,"valid frame %s" % interval)
			check(game.tick == floori(mini(interval,250000) * 120.0 / 1000000.0),"catch-up frame %s" % interval)
		else:
			check(game.phase == Regatta.Phase.PAUSED and not game.eligible,"a stall over one second invalidates")
			game.resume(interval+1000000)
			check(game.phase == Regatta.Phase.CUE and game.practice,"resume in practice")
			game.interrupt(interval+1000000,"lost focus")
			game.frame(interval+11000000)
			check(game.phase == Regatta.Phase.ATTRACT,"expired pause")
	for slept: int in [9999999,10000000,11000000]:
		var stalled := Regatta.new()
		stalled.begin(4000000)
		stalled.frame(4000000 + slept)
		var expected := Regatta.Phase.PAUSED if slept < Regatta.INTERRUPT_US else Regatta.Phase.ATTRACT
		check(stalled.phase == expected and not stalled.eligible,"unfocused timer after sleep %s" % slept)
		stalled.resume(14000000)
		check(stalled.phase == Regatta.Phase.ATTRACT,"a ten-second stall ends this guest's turn")
	var game := Regatta.new()
	game.begin(0)
	feed_until(game,2500000,20000)
	check(game.press(2500000),"queue before interruption")
	game.interrupt(2500001,"focus")
	check(game.queued < 0 and not game.eligible,"focus clears drop queue and ranking")
	game.resume(2600000)
	feed_until(game,3000000,20000)
	check(game.accepted == 0,"queued bag cannot survive interruption")

func feed_until(game: Regatta, end: int, frame_us: int) -> void:
	var cursor := game.last_frame_us
	while cursor < end:
		cursor = mini(cursor+frame_us,end)
		game.frame(cursor)

func turns() -> void:
	var signatures: Array = []
	for frame: int in [33333,16667,8333]:
		var game := Regatta.new()
		game.begin(0)
		for slot in range(8):
			var desired := 2000000 + slot * 5000000 + floori((best_ticks[slot]-0.5)*Course.STEP*1000000.0)
			feed_until(game,desired,frame)
			check(game.press(desired),"scripted drop slot %d" % slot)
		feed_until(game,42000000,frame)
		check(game.phase == Regatta.Phase.RESULTS,"42-second results")
		check(game.score()["points"] == 800 and game.score()["rankable"],"eight perfect stamps")
		var signature: Array[Vector2i] = []
		for record in game.slots:
			signature.append(Vector2i(record["tick"],record["points"]))
		signatures.append(signature)
		feed_until(game,56900000,frame)
		check(game.phase == Regatta.Phase.RESULTS,"the postcard stays for 15 seconds")
		feed_until(game,57000000,frame)
		check(game.phase == Regatta.Phase.ATTRACT,"57-second unattended reset")
		game.begin(57000100)
		check(game.score()["accepted"] == 0 and game.slots.is_empty(),"next guest starts fresh")
	check(signatures[0] == signatures[1] and signatures[1] == signatures[2],"30 / 60 / 120 fps result parity")
	var idle := Regatta.new()
	idle.begin(0)
	feed_until(idle,42000000,50000)
	check(idle.score()["points"] == 0 and not idle.score()["rankable"],"no-input game excluded")
	check(idle.slots.size() == 8,"all eight timeout stamps")
	feed_until(idle,57000000,50000)
	check(idle.phase == Regatta.Phase.ATTRACT,"no-input turn resets")
	var zero := Regatta.new()
	zero.begin(0)
	for tick in range(1,421):
		if independent(0,tick)["points"] != 0:
			continue
		var exact := 2000000 + floori((tick-0.5)*Course.STEP*1000000.0)
		feed_until(zero,exact,20000)
		check(zero.press(exact),"one accepted miss")
		break
	feed_until(zero,42000000,50000)
	check(zero.score()["points"] == 0 and zero.score()["rankable"],"accepted miss ranks as zero")

func replay_all_releases() -> void:
	# One eight-stop turn per tick, with input sampled at the middle of its bin.
	# The input timestamp splits the surrounding render frames, as in Controls.
	var comparisons := 0
	for release in range(1, Course.RELEASE_TICKS + 1):
		var expected: Array[int] = []
		for stop in range(Course.STOPS.size()):
			expected.append(independent(stop, release)["points"])
		for fps in [30, 60, 120]:
			var game := Regatta.new()
			game.begin(0)
			var frame := 1
			for stop in range(Course.STOPS.size()):
				var tap := 2000000 + stop * 5000000 + floori((release - 0.5) * 1000000 / Course.RATE)
				while frame * 1000000 <= tap * fps:
					game.frame(floori(frame * 1000000.0 / fps))
					frame += 1
				game.frame(tap)
				check(game.press(tap), "replay rejected tick %d at %d fps" % [release, fps])
			while frame <= 42 * fps:
				game.frame(floori(frame * 1000000.0 / fps))
				frame += 1
			check(game.phase == Regatta.Phase.RESULTS and game.slots.size() == 8, "incomplete parity turn")
			for stop in range(game.slots.size()):
				var hit := game.slots[stop]
				check(hit["tick"] == release and hit["points"] == expected[stop], "stop %d tick %d at %d fps" % [stop+1,release,fps])
				comparisons += 1
	check(comparisons == 10080, "full release matrix")
	print("Parity: %d crossed bags at 30, 60 and 120 fps" % comparisons)

func _run() -> void:
	route()
	thresholds()
	clock_checks()
	turns()
	replay_all_releases()
	print("%d checks, %d failures" % [checks,failures.size()])
	for message in failures.slice(0,30):
		printerr(message)
	quit(0 if failures.is_empty() else 1)
