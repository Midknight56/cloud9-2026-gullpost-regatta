extends Button

func _has_point(point: Vector2) -> bool:
	return point.distance_to(size/2) <= size.x/2

func _draw() -> void:
	for x in [25,41]:
		draw_line(Vector2(x,24),Vector2(x,42),Palette.NAVY,8,true)
		for y in [24,42]:
			draw_circle(Vector2(x,y),4,Palette.NAVY,true,-1,true)
