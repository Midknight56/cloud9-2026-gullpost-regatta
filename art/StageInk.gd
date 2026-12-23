extends Node2D
class_name StageInk

static var disc_texture: ImageTexture
static var plates := {}
static var font_cache: Dictionary = {}
var draw_offset := Vector2.ZERO

func _init() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS

static func display_font() -> Font:
	return _load_font("res://art/fonts/LilitaOne.ttf")

static func text_font(weight: int = 600) -> Font:
	match weight:
		500:
			return _load_font("res://art/fonts/Fredoka-500.ttf")
		600:
			return _load_font("res://art/fonts/Fredoka-600.ttf")
		700:
			return _load_font("res://art/fonts/Fredoka-700.ttf")
	return ThemeDB.fallback_font

static func _load_font(path: String) -> Font:
	if font_cache.has(path):
		return font_cache[path]
	var font := load(path) as FontFile if ResourceLoader.exists(path) else null
	var loaded: Font = font if font != null else ThemeDB.fallback_font
	font_cache[path] = loaded
	return loaded

# Optional art is replaceable as individual files. A missing or wrongly sized
# plate must leave the existing drawn scenery, cues and score geometry intact.
static func plate(path: String, expected: Vector2) -> Texture2D:
	if not plates.has(path):
		var texture := load(path) as Texture2D if ResourceLoader.exists(path) else null
		plates[path] = texture if texture and texture.get_size() == expected else null
	return plates[path]

static func landmarks() -> Texture2D:
	return plate("res://art/landmarks.svg", Vector2(2048,1024))

func landmark(index: int, bounds: Rect2, tint: Color) -> void:
	if landmarks():
		var cell := Rect2((index % 4)*512, floori(index/4.0)*512,512,512)
		draw_texture_rect_region(landmarks(),bounds,cell,tint)

func ink_transform(at: Vector2 = Vector2.ZERO, rotation: float = 0.0, scale: Vector2 = Vector2.ONE) -> void:
	draw_set_transform(at + draw_offset,rotation,scale)

# These pairs switch together. A failed import can never leave a bare bird or
# a floating deck. Each fallback uses the original geometry below.
static func gull_body() -> Texture2D:
	return plate("res://art/gull.svg",Vector2(1024,768))

static func envelope_wing() -> Texture2D:
	return plate("res://art/wing.svg",Vector2(608,384))

static func printed_gull() -> bool:
	return gull_body() != null and envelope_wing() != null

static func printed_quay() -> bool:
	return plate("res://art/quay.svg",Vector2(912,240)) != null and plate("res://art/piles.svg",Vector2(912,240)) != null

static func harbor_gull() -> Texture2D:
	return plate("res://art/gull-stand.png",Vector2(662,653))

func mail_gull(at: Vector2, size: float, mirror: bool, fold: float, seconds: float) -> void:
	if not printed_gull():
		plain_gull(at,size,mirror,fold,seconds)
		return
	const NAVY := Color("#142f49")
	var direction := -1.0 if mirror else 1.0
	var scale_xy := Vector2(direction*size,size)
	ink_transform(at,0,scale_xy)
	draw_texture_rect(gull_body(),Rect2(-31,-26,64,48),false)
	# The highlight stays on the sunward side even in the left-facing seal.
	var eye := Vector2(13.2,-13.3)
	if fmod(seconds,3.7) > 3.58:
		draw_line(eye-Vector2(2,0),eye+Vector2(2,0),NAVY,1.15,true)
	else:
		ink_disc(eye,1.65,NAVY)
		ink_disc(eye+Vector2(direction*0.47,-0.55),0.55,Color.WHITE)
	ink_transform(at,-direction*fold*0.24,scale_xy)
	draw_texture_rect(envelope_wing(),Rect2(-23,-12,38,24),false)
	clockwork(Vector2(-4.2,3),seconds)
	ink_transform()

func clockwork(pin: Vector2, seconds: float) -> void:
	const NAVY := Color("#142f49")
	ink_disc(pin,3.25,NAVY)
	ink_disc(pin,2.79,Color("#fab94a"))
	for index in range(6):
		var spoke := Vector2.from_angle(float(index)*TAU/6.0+seconds*0.28)
		draw_line(pin+spoke,pin+spoke*2.65,Color("#9a4d2c"),0.65,true)
		ink_disc(pin+spoke*3,0.49,NAVY)
	ink_disc(pin,1.36,NAVY)
	ink_disc(pin,0.7,Color("#fff0ac"))

func plain_gull(at: Vector2, size: float, mirror: bool, fold: float, seconds: float) -> void:
	const NAVY := Color("#162f44")
	const FEATHER := Color("#fff4d4")
	const BRASS := Color("#f5c072")
	const RUST := Color("#bc432d")
	var direction := -1.0 if mirror else 1.0
	ink_transform(at,0,Vector2(direction*size,size))
	for x in [-7,6]:
		ink_path(PackedVector2Array([Vector2(x,7),Vector2(x-1,14),Vector2(x+3,14)]),RUST,1.9)
	ink_polygon([Vector2(-27,-3),Vector2(-12,-6),Vector2(7,-10),Vector2(18,-6),Vector2(13,5),Vector2(5,10),Vector2(-8,10),Vector2(-16,6),Vector2(-26,6),Vector2(-22,2)], NAVY)
	ink_polygon([Vector2(-21,-1),Vector2(8,-8),Vector2(16,-6),Vector2(11,4),Vector2(5,8),Vector2(-8,8),Vector2(-16,4),Vector2(-21,4),Vector2(-18,2)], FEATHER)
	ink_disc(Vector2(11,-9),9.6,NAVY)
	ink_disc(Vector2(11,-9),7.9,FEATHER)
	ink_polygon([Vector2(7,-8),Vector2(17,-7),Vector2(12,1),Vector2(8,1)],FEATHER)
	ink_polygon([Vector2(17,-10),Vector2(29,-6),Vector2(17,-4)],NAVY)
	ink_polygon([Vector2(18,-9),Vector2(26,-6.4),Vector2(18,-5.3)],BRASS)
	ink_disc(Vector2(8,-5),1.8,Color("#f2ac75"))
	if fmod(seconds,3.7) > 3.58:
		draw_line(Vector2(11,-10),Vector2(15,-10),NAVY,1.3,true)
	else:
		ink_disc(Vector2(13,-10.5),2.0,NAVY)
		ink_disc(Vector2(13+direction*0.55,-11.1),0.7,Color.WHITE)
	ink_transform(at,-direction*fold*0.24,Vector2(direction*size,size))
	ink_polygon([Vector2(-19,-6),Vector2(6,-8),Vector2(7,4),Vector2(-13,6)],NAVY)
	ink_polygon([Vector2(-16,-4.5),Vector2(4.5,-6.4),Vector2(5.4,2.7),Vector2(-12,4.5)],Color("#9cd6c6"))
	ink_polygon([Vector2(-16,-4.5),Vector2(4.5,-6.4),Vector2(-5,1)],FEATHER)
	ink_path(PackedVector2Array([Vector2(-16,-4.5),Vector2(-5,1),Vector2(5,-6.4)]),NAVY,1.0)
	var pin := Vector2(-5,1)
	ink_disc(pin,3.3,NAVY)
	ink_disc(pin,2.4,BRASS)
	for index in range(6):
		var offset := Vector2.from_angle(float(index)*TAU/6.0 + seconds*0.28) * 3.9
		draw_line(pin,pin+offset,RUST,0.75,true)
	ink_disc(pin,1.1,NAVY)
	ink_transform()

func ink_polygon(coords: Array, color: Color) -> void:
	var points := PackedVector2Array()
	for point: Vector2 in coords:
		points.append(point)
	var indices := Geometry2D.triangulate_polygon(points)
	var tint := PackedColorArray([color])
	for vertex in range(0, indices.size(), 3):
		var triangle := PackedVector2Array([
			points[indices[vertex]], points[indices[vertex+1]], points[indices[vertex+2]]
		])
		draw_primitive(triangle, tint, PackedVector2Array())

func ink_path(points: PackedVector2Array, color: Color, width: float, antialiased: bool = true) -> void:
	for index in range(1,points.size()):
		draw_line(points[index-1],points[index],color,width,antialiased)

func ink_arc(at: Vector2, radius: float, start: float, end: float, count: int, color: Color, width: float, antialiased: bool = true) -> void:
	var prev := at + Vector2.from_angle(start) * radius
	for index in range(1,count+1):
		var next := at + Vector2.from_angle(lerpf(start,end,float(index)/count)) * radius
		draw_line(prev,next,color,width,antialiased)
		prev = next

func ink_disc(at: Vector2, radius: float, color: Color, filled: bool = true, width: float = 1.0, antialiased: bool = true) -> void:
	if not filled:
		ink_arc(at,radius,0,TAU,maxi(12,ceili(radius*1.6)),color,width,antialiased)
		return
	if disc_texture == null:
		disc_texture = _build_disc()
	var bounds := radius * (32.0 / 30.0)
	draw_texture_rect(disc_texture,Rect2(at-Vector2.ONE*bounds,Vector2.ONE*(bounds*2.0)),false,color)

static func _build_disc() -> ImageTexture:
	var image := Image.create_empty(64,64,false,Image.FORMAT_RGBA8)
	for y in range(64):
		for x in range(64):
			var radius := Vector2(x+0.5,y+0.5).distance_to(Vector2(32,32))
			image.set_pixel(x,y,Color(1,1,1,clampf(30.5-radius,0,1)))
	return ImageTexture.create_from_image(image)

static func harbor_plate() -> Texture2D:
	return plate("res://art/harbor-c.png",Vector2(1920,1080))

static func crane_plate() -> Texture2D:
	return plate("res://art/crane-pier-c.png",Vector2(789,634))

static func ferry_plate() -> Texture2D:
	return plate("res://art/ferry-c.png",Vector2(1188,509))

static func postal_marks() -> Texture2D:
	return plate("res://art/postal-marks.png",Vector2(1600,600))
