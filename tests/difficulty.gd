extends SceneTree

const Course = preload("res://sim/Course.gd")
const Regatta = preload("res://sim/Regatta.gd")

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func check(value: bool, description: String) -> void:
	checks += 1
	if not value:
		failures.append(description)

func contact(slot: int, tick: int, difficulty: String, practice := false) -> Dictionary:
	var flight := Course.bag(slot,tick*Course.STEP)
	for frame in range(1,121):
		var result := Course.contact(slot,flight,(frame-1)*Course.STEP,frame*Course.STEP,practice,difficulty)
		if not result.is_empty():
			return result
	return {}

func feed_until(game: Regatta, target_us: int, frame_us := 200000) -> void:
	var cursor := game.last_frame_us
	while cursor < target_us:
		cursor = mini(cursor+frame_us,target_us)
		game.frame(cursor)

func verify_release_ticks() -> void:
	for slot in range(4):
		for tick in range(1,Course.RELEASE_TICKS+1):
			var pro := contact(slot,tick,"pro")
			var booth := contact(slot,tick,"booth")
			check(pro.get("points",-1) == booth.get("points",-1) and pro.get("error",NAN) == booth.get("error",NAN),
				"first four ferries stay identical at slot %d tick %d" % [slot,tick])
	for slot in range(Course.BOOTH_FIRST_SLOT,Course.STOPS.size()):
		var pro_catches := 0
		var booth_catches := 0
		var pro_centered := 0
		var booth_centered := 0
		for tick in range(1,Course.RELEASE_TICKS+1):
			var pro := contact(slot,tick,"pro")
			var booth := contact(slot,tick,"booth")
			var pro_points := int(pro.get("points",0))
			var booth_points := int(booth.get("points",0))
			if pro_points > 0:
				pro_catches += 1
			check(booth_points >= pro_points,"booth never lowers score at slot %d tick %d" % [slot,tick])
			if booth_points > 0:
				booth_catches += 1
			if pro_points == 100:
				pro_centered += 1
			if booth_points == 100:
				booth_centered += 1
		var catch_ratio := float(booth_catches)/pro_catches if pro_catches > 0 else 0.0
		var centered_ratio := float(booth_centered)/pro_centered if pro_centered > 0 else 0.0
		check(catch_ratio >= 1.2 and catch_ratio <= 1.6,"catch count ratio at slot %d: %d / %d = %.3f" % [slot,booth_catches,pro_catches,catch_ratio])
		check(centered_ratio >= 1.2 and centered_ratio <= 1.6,"centered count ratio at slot %d: %d / %d = %.3f" % [slot,booth_centered,pro_centered,centered_ratio])

func verify_tolerances() -> void:
	check(is_equal_approx(Course.tolerance(4,false,"booth"),119.7),"slot 4 booth tolerance is 119.7")
	check(is_equal_approx(Course.tolerance(3,false,"booth"),90.0),"slot 3 booth tolerance is 90")
	check(is_equal_approx(Course.tolerance(7,false,"pro"),90.0),"pro tolerance is unchanged")
	for slot in range(Course.STOPS.size()):
		check(Course.tolerance(slot,true,"pro") >= Course.tolerance(slot,false,"booth"),
			"practice is at least as wide as booth at slot %d" % slot)

func verify_regatta() -> void:
	var release_ticks: Array[int] = [101,143,187,229,271,313,357,401]
	var game := Regatta.new()
	game.begin(0,false,"booth")
	for slot in range(release_ticks.size()):
		var tap_us := 2000000 + slot*5000000 + floori((release_ticks[slot]-0.5)*1000000.0/Course.RATE)
		feed_until(game,tap_us)
		check(game.press(tap_us),"booth Regatta accepts fixed release for slot %d" % slot)
	feed_until(game,42000000)
	check(game.phase == Regatta.Phase.RESULTS and game.slots.size() == Course.STOPS.size(),"booth Regatta completes all ferries")
	var manual_total := 0
	for slot in range(release_ticks.size()):
		var expected := contact(slot,release_ticks[slot],"booth")
		var expected_points := int(expected.get("points",0))
		manual_total += expected_points
		check(game.slots[slot]["points"] == expected_points,"Regatta matches manual Course.contact at slot %d" % slot)
	check(game.score()["points"] == manual_total,"booth Regatta total matches manual Course.contact")

func _run() -> void:
	verify_release_ticks()
	verify_tolerances()
	verify_regatta()
	print("%d checks, %d failures" % [checks,failures.size()])
	for message in failures.slice(0,30):
		printerr(message)
	quit(0 if failures.is_empty() else 1)