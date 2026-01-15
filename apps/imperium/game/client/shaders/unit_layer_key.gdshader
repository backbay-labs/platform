shader_type canvas_item;

uniform vec4 key_color : source_color = vec4(1.0, 0.0, 1.0, 1.0);
uniform float threshold = 0.02;

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	if (distance(c.rgb, key_color.rgb) < threshold) {
		discard;
	}
	COLOR = vec4(c.rgb, 1.0);
}
