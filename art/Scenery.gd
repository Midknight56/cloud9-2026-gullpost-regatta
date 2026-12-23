extends "res://art/StageInk.gd"

const INK: Color = Palette.NAVY
const STREET = Color("#b27860")

func poly(coords: Array, color: Color) -> void:
	var pixels := PackedVector2Array()
	for point: Vector2 in coords:
		pixels.append(point)
	draw_colored_polygon(pixels, color)

func _draw() -> void:
	var harbor := harbor_plate()
	if harbor:
		_draw_harbor_plate(harbor)
		water_glints()
		return
	var bay := plate("res://art/bay.svg",Vector2(1920,648))
	if bay:
		draw_texture_rect(bay,Rect2(0,0,1280,432),false)
	if not bay:
		var sky := Gradient.new()
		sky.offsets = PackedFloat32Array([0.0, 0.54, 1.0])
		sky.colors = PackedColorArray([Color("#73bfd7"), Color("#bce5df"), Color("#f5d3a0")])
		for y in range(0,466,3):
			draw_rect(Rect2(0,y,1280,3),sky.sample(y/465.0))
		cloud(525,157,1.08)
		cloud(838,97,0.88)
		cloud(50,259,1.0)
		cloud(991,195,1.15)
	draw_circle(Vector2(1067, 261), 105, Color("#fbbb5840") if bay else Color("#ffe9b04d"), true, -1.0, true)
	draw_circle(Vector2(1067, 261), 74, Color("#ffdc8e") if bay else Color("#ffebbc"), true, -1.0, true)
	draw_circle(Vector2(1067, 261), 65, Color("#fff0c3"), true, -1.0, true)
	if not bay:
		var clouds := RandomNumberGenerator.new()
		clouds.seed = 32748
		for index in range(24):
			var x := clouds.randf_range(-30, 1250)
			var y := clouds.randf_range(58, 276)
			var width := clouds.randf_range(18, 126)
			var tone := Color("#fff6d350") if index % 3 else Color("#e9f2d86b")
			draw_line(Vector2(x, y), Vector2(x + width, y + 2), tone, clouds.randf_range(1, 4), true)
			draw_line(Vector2(x + width * 0.27, y - 4), Vector2(x + width * 0.83, y - 4), tone, 2, true)
		poly([Vector2(0,390),Vector2(70,331),Vector2(120,338),Vector2(177,300),Vector2(259,320),Vector2(313,348),Vector2(365,337),Vector2(450,375),Vector2(531,381),Vector2(609,414),Vector2(745,408),Vector2(827,377),Vector2(911,363),Vector2(962,337),Vector2(1050,344),Vector2(1141,297),Vector2(1215,327),Vector2(1280,309),Vector2(1280,456),Vector2(0,456)], Color("#9cb1a6"))
		poly([Vector2(0,378),Vector2(80,361),Vector2(120,375),Vector2(201,350),Vector2(247,366),Vector2(300,360),Vector2(389,401),Vector2(505,384),Vector2(607,415),Vector2(712,414),Vector2(788,404),Vector2(860,385),Vector2(932,391),Vector2(1000,363),Vector2(1100,373),Vector2(1166,345),Vector2(1280,367),Vector2(1280,440),Vector2(0,440)], Color("#789a91"))
		ridgeline()
	var sea := Gradient.new()
	sea.offsets = PackedFloat32Array([0.0,0.15,0.47,1.0])
	sea.colors = PackedColorArray([Color("#a9c3b6"),Color("#73a9a5"),Color("#529391"),Color("#316776")])
	for y in range(431,721,3):
		draw_rect(Rect2(0,y,1280,3),sea.sample((y-431)/290.0))
	draw_line(Vector2(0, 433), Vector2(1280, 433), Color("#d8ddd3"), 2, true)
	if not bay:
		for index in range(7):
			var x := float(index * 60) - 24.0
			house(x, 440, 47, 49 + float(posmod(index * 13, 34)), index)
		for index in range(2 if landmarks() else 0,6):
			var x := 957.0 + float(index * 58)
			house(x, 440, 44, 35 + float(posmod(index * 17, 38)), index + 2)
	draw_rect(Rect2(0, 440, 427, 14), Color("#6a7565"))
	draw_rect(Rect2(946, 440, 334, 13), Color("#6a7565"))
	for x in range(16, 426, 31):
		draw_line(Vector2(x, 452), Vector2(x - 1, 464), Color("#4b6d6b"), 4, true)
	for x in range(961, 1270, 29):
		draw_line(Vector2(x, 451), Vector2(x - 1, 461), Color("#4b6d6b"), 4, true)
	lighthouse(1150, 354)
	var crane_picture := crane_plate()
	if not crane_picture and not printed_quay():
		wharf()

func _draw_harbor_plate(harbor: Texture2D) -> void:
	draw_texture_rect(harbor,Rect2(0,0,1280,720),false)
	# Extend the plate's border pixels eight stage pixels past every edge so shake never exposes a gap.
	draw_texture_rect_region(harbor,Rect2(-8,-8,1296,8),Rect2(0,0,1920,1),Color.WHITE)
	draw_texture_rect_region(harbor,Rect2(-8,720,1296,8),Rect2(0,1079,1920,1),Color.WHITE)
	draw_texture_rect_region(harbor,Rect2(-8,0,8,720),Rect2(0,0,1,1080),Color.WHITE)
	draw_texture_rect_region(harbor,Rect2(1280,0,8,720),Rect2(1919,0,1,1080),Color.WHITE)

static func glint_row(index: int) -> float:
	# One row passes above the key hint and one below, so no wave reads as a mark after its last letter.
	return 457.0+index*38.0

func water_glints() -> void:
	var parent := get_parent()
	var elapsed := float(parent.get("animation")) if parent else 0.0
	var moving := bool(parent.get("motion")) if parent else false
	for index in range(7):
		var y := glint_row(index)
		var x := fposmod(index*191.0+elapsed*(17.0+index*1.7) if moving else index*191.0,1290.0)-5.0
		var length := 12.0+float(index % 3)*5.0
		draw_line(Vector2(x,y),Vector2(x+length,y),Color(1,1,1,0.3),1.4,true)

func cloud(x: float, y: float, scale_by: float) -> void:
	draw_set_transform(Vector2(x,y),0,Vector2.ONE*scale_by)
	var cream := Color("#fdf2d878")
	poly([Vector2(0,7),Vector2(18,1),Vector2(46,-2),Vector2(63,-9),Vector2(81,-11),Vector2(97,-21),Vector2(122,-19),Vector2(133,-11),Vector2(160,-9),Vector2(177,0),Vector2(219,8),Vector2(178,11),Vector2(65,13)],cream)
	draw_line(Vector2(47,8),Vector2(184,8),Color("#f6ddaf70"),3,true)
	draw_line(Vector2(66,16),Vector2(156,16),Color("#fff5e383"),2,true)
	draw_line(Vector2(100,-16),Vector2(122,-14),Color("#fff8e6ac"),2,true)
	draw_set_transform(Vector2.ZERO)

func ridgeline() -> void:
	var foliage := RandomNumberGenerator.new()
	foliage.seed = 12034
	for index in range(89):
		var x := foliage.randf_range(0,1280)
		var y := foliage.randf_range(396,428)
		var size := foliage.randf_range(2.0,10.0)
		var blend := Color("#74978a70") if index % 2 else Color("#abc0a470")
		draw_circle(Vector2(x,y),size,blend,true,-1,true)
	for row in range(3):
		var y := 403.0 + row*8
		for index in range(19):
			var x := index*72.0 + sin(index*3.9+row)*17
			draw_line(Vector2(x,y+sin(index)*4),Vector2(x+32,y+sin(index)*4),Color("#d2d4ae3d"),1.6,true)

func house(x: float, base: float, width: float, height: float, index: int) -> void:
	var y := base - height
	var tones := [Color("#c8b689"), Color("#f2d59c"), Color("#e6b18c"), Color("#aae0d2"), Color("#bd9f83")]
	var roof := Color("#a26256") if index % 2 else Color("#4f736f")
	draw_rect(Rect2(x, y, width, height), tones[index % tones.size()])
	draw_rect(Rect2(x + width - 8, y, 8, height), Color("#4a5d5633"))
	poly([Vector2(x-6,y+4),Vector2(x+width*0.46,y-19),Vector2(x+width+5,y+4)], roof)
	draw_line(Vector2(x-5,y+4),Vector2(x+width+4,y+4),Color("#765f5b"),2,true)
	if index % 3 == 0:
		draw_rect(Rect2(x + width - 13, y - 18, 9, 17), roof.darkened(0.16))
	for floor_index in range(2):
		for opening in range(2):
			var w := Rect2(x + 9 + opening * 16, y + 12 + floor_index * 14, 8, 8)
			draw_rect(w, Color("#62776b"))
			draw_line(w.position + Vector2(4,0),w.position + Vector2(4,8),Color("#ead8af"),1)
	draw_rect(Rect2(x + width * 0.43, base - 14, 10, 14), Color("#8d7160"))

func lighthouse(x: float, y: float) -> void:
	poly([Vector2(x-12,y+83),Vector2(x-8,y+12),Vector2(x+8,y+12),Vector2(x+12,y+83)],Color("#f0cc9b"))
	poly([Vector2(x-10,y+40),Vector2(x-9,y+27),Vector2(x+9,y+27),Vector2(x+10,y+40)],Color("#ab6552"))
	poly([Vector2(x-11,y+67),Vector2(x-11,y+54),Vector2(x+11,y+54),Vector2(x+11,y+67)],Color("#ab6552"))
	draw_rect(Rect2(x-12,y-2,24,13),Color("#f7d598"))
	draw_rect(Rect2(x-14,y+10,28,4),Color("#4b6766"))
	draw_line(Vector2(x,y-2),Vector2(x,y+10),Color("#7d765f"),2)
	poly([Vector2(x-15,y-2),Vector2(x,y-12),Vector2(x+15,y-2)],Color("#6b7465"))

func wharf() -> void:
	poly([Vector2(0,519),Vector2(98,507),Vector2(124,530),Vector2(407,539),Vector2(446,565),Vector2(364,597),Vector2(0,591)],Color("#8c6d57"))
	poly([Vector2(0,514),Vector2(97,500),Vector2(136,522),Vector2(420,533),Vector2(447,552),Vector2(366,574),Vector2(0,563)],Color("#c39667"))
	for x in range(9, 423, 39):
		draw_line(Vector2(x, 523 + sin(x*0.02)*9), Vector2(x-12, 565), Color("#9b7457"), 2, true)
		draw_line(Vector2(x-2, 533), Vector2(x+14, 536), Color("#e7b27c"), 1, true)
	for x in [33, 106, 345, 382, 425]:
		draw_line(Vector2(x, 542), Vector2(x-1, 608), Color("#4f4e47"), 10, true)
		draw_line(Vector2(x-4, 542), Vector2(x-4, 594), Color("#876b50"), 2, true)
