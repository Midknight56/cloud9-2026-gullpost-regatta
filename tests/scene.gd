extends SceneTree

const HarborScript = preload("res://art/Harbor.gd")
const Ink = preload("res://art/StageInk.gd")
const Swing = preload("res://sim/Swing.gd")
const Flight = preload("res://sim/Flight.gd")

const PICTURE_SIZES := {
	"res://art/harbor-c.png": Vector2i(1920,1080),
	"res://art/crane-pier-c.png": Vector2i(789,634),
	"res://art/ferry-c.png": Vector2i(1188,509),
	"res://art/mailbag-c.png": Vector2i(102,160),
	"res://art/wake-c.png": Vector2i(555,75),
	"res://art/gull-stand.png": Vector2i(662,653)
}

var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
	if DisplayServer.get_name() != "headless":
		DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS,true)
	call_deferred("_run")

func check(value: bool, detail: String) -> void:
	checks += 1
	if not value:
		failures.append(detail)

## The back pier is part of the harbour picture. Its water, rail and posts must read as one picture, with no cut.
func _check_back_pier(path: String) -> void:
	var picture := Image.load_from_file(ProjectSettings.globalize_path(path))
	var step := 0.0
	for x in range(0,640):
		step += absf(picture.get_pixel(x,724).get_luminance()-picture.get_pixel(x,723).get_luminance())/640.0
	var grid := 0.0
	for y in range(682,696):
		for x in range(99,103):
			grid += absf(picture.get_pixel(x+1,y).get_luminance()-2.0*picture.get_pixel(x,y).get_luminance()+picture.get_pixel(x-1,y).get_luminance())/56.0
	check(step < 0.03 and grid < 0.006,"%s: no hard line under the back pier and no fine grid between its posts (%.3f, %.4f)" % [path,step,grid])
	var water := Color(0.0,0.0,0.0)
	for y in range(640,650):
		for x in range(480,520):
			water += picture.get_pixel(x,y)/400.0
	check(water.b > water.r,"%s: water, not sand, behind the rail" % path)
	var line := 0.0
	for y in range(665,700):
		line += (picture.get_pixel(640,y).get_luminance()+picture.get_pixel(650,y).get_luminance())/70.0-picture.get_pixel(645,y).get_luminance()/35.0
	check(line < 0.08,"%s: no loose dark line beside the end post (%.3f)" % [path,line])

func _run() -> void:
	if DisplayServer.get_name() == "headless":
		print("pixel checks need a renderer: run tools/test_pixels.ps1")
	for path: String in PICTURE_SIZES:
		var texture := load(path) as Texture2D
		check(texture != null,"%s loads" % path)
		if texture:
			check(Vector2i(texture.get_width(),texture.get_height()) == PICTURE_SIZES[path],"%s has its exact source size" % path)

	# The -c pictures replaced these three. Nothing loads them, so they must not ship (1.8 MB).
	for retired: String in ["res://art/harbor.png","res://art/crane-pier.png","res://art/ferry.png"]:
		check(not FileAccess.file_exists(retired),"%s is retired and stays out of the export" % retired)

	_check_back_pier("res://art/harbor-c.png")
	_check_back_pier("res://booth/harbor-plate.jpg")
	var crane := Image.load_from_file(ProjectSettings.globalize_path("res://art/crane-pier-c.png"))
	var pink := 0
	for y in range(0,crane.get_height()):
		for x in range(0,crane.get_width()):
			var c := crane.get_pixel(x,y)
			if c.a > 0.16 and c.r-c.g > 0.1 and c.b > c.g*0.92:
				pink += 1
	var lilac := 0
	for gull: String in ["art/gull-stand","art/mascot-cheer","art/mascot-gasp","art/mascot-wink","art/reactions/mascot-cheer","art/reactions/mascot-gasp",
			"art/reactions/mascot-wink","booth/gull-stand","booth/mascot-cheer","booth/mascot-gasp","booth/mascot-wink"]:
		var bird := Image.load_from_file(ProjectSettings.globalize_path("res://"+gull+".png"))
		for y in range(0,bird.get_height()):
			for x in range(0,bird.get_width()):
				var c := bird.get_pixel(x,y)
				if c.a > 0.16 and minf(c.r,c.b)-c.g > 0.047:
					lilac += 1
	check(pink < 500 and lilac < 300,"no pink rim from a cut-out on the crane, the pier and its ropes (%d points) or on a gull (%d points)" % [pink,lilac])
	var leg: Array[int] = []
	for y in range(350,484):
		for x in range(470,520):
			var c := crane.get_pixel(x,y)
			if c.a > 0.5 and c.r > 0.45 and c.r-c.b > 0.2:
				leg.append(x)
				break
	var bend := 0.0
	for i in range(0,leg.size()):
		bend = maxf(bend,absf(leg[i]-lerpf(leg[0],leg[-1],float(i)/(leg.size()-1))))
	check(leg.size() == 134 and bend < 2.5,"the leg of the crane runs straight down to its foot (%.1f px off the line)" % bend)
	var boat := Image.load_from_file(ProjectSettings.globalize_path("res://art/ferry-c.png"))
	var seam := 0.0
	for x in range(300,705):
		seam += absf(boat.get_pixel(x,343).get_luminance()-boat.get_pixel(x,342).get_luminance())/405.0
	var side := 0.0
	for y in range(344,391):
		side += absf(boat.get_pixel(298,y).get_luminance()-boat.get_pixel(297,y).get_luminance())/47.0
	check(seam < 0.05 and side < 0.05,"the lids of the boat are one picture with no pasted block (%.3f, %.3f)" % [seam,side])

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

	for ferry_x in [455.0,640.0,825.0]:
		for rail_width in [210.0,269.4,270.0]:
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
	
	var gull_script_holder = HarborScript.new()
	var harbor_constants: Dictionary = gull_script_holder.get_script().get_script_constant_map()
	gull_script_holder.free()
	var gull_scale := float(harbor_constants.get("GULL_SCALE",0.0))
	var gull_center: Vector2 = harbor_constants.get("GULL_FEET",Vector2.ZERO)
	var gull_size := Vector2(662,653)*gull_scale
	var gull_bounds := Rect2(gull_center-Vector2(gull_size.x/2.0,gull_size.y),gull_size)
	check(is_equal_approx(gull_scale,0.12),"standing gull uses the reduced scale")
	check(gull_bounds.position.x >= 0.0 and gull_bounds.position.y >= 0.0 and gull_bounds.end.x <= 1280.0 and gull_bounds.end.y <= 720.0,
		"standing gull draw rectangle stays inside the canvas: %s" % gull_bounds)
	check(not gull_bounds.intersects(Rect2(34,29,374,121)) and not gull_bounds.intersects(Rect2(917,26,329,204)),
		"standing gull draw rectangle avoids both HUD cards: %s" % gull_bounds)

	var boom := Ink.crane_plate().get_image()
	var tip := Vector2i(crane_tip)
	check(boom.get_pixelv(tip).a > 0.8,"jib is painted at the real pivot")
	var foot := Vector2i((gull_center-crane_pos)/crane_scale)
	check(boom.get_pixelv(foot).a > 0.5,"gull feet meet the beam")
	var failure_cases := [
		{"name":"new harbour","path":"res://art/harbor-c.png"},
		{"name":"new crane","path":"res://art/crane-pier-c.png"},
		{"name":"new ferry","path":"res://art/ferry-c.png"},
		{"name":"mailbag","path":"res://art/mailbag-c.png"},
		{"name":"standing gull","path":"res://art/gull-stand.png"}
	]
	for item: Dictionary in failure_cases:
		Ink.plates.clear()
		var source_size: Vector2i = PICTURE_SIZES[item["path"]]
		check(Ink.plate(item["path"],Vector2(source_size)+Vector2.ONE) == null,
			"single %s wrong-size picture selects its fallback" % item["name"])
	Ink.plates.clear()
	check(Ink.plate("res://art/missing-picture-test.png",Vector2.ONE) == null,
		"missing optional picture selects its fallback")
	if failures.is_empty():
		print("%d checks, 0 failures" % checks)
	else:
		for failure in failures:
			push_error(failure)
		print("%d checks, %d failures" % [checks,failures.size()])
	quit(0 if failures.is_empty() else 1)