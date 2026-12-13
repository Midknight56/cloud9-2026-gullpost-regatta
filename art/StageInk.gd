extends Node2D

static var disc_texture: ImageTexture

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
