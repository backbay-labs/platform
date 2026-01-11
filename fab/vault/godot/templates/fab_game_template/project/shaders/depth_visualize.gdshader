shader_type canvas_item;

// Depth Visualization/Capture Shader (Canvas Item)
// Reads from depth buffer and outputs linear depth encoded as 24-bit RGB.
// Requires Forward+ renderer for depth buffer access.

uniform sampler2D DEPTH_TEXTURE : hint_depth_texture, filter_linear_mipmap;
uniform float near_clip : hint_range(0.01, 10.0) = 0.05;
uniform float far_clip : hint_range(1.0, 1000.0) = 100.0;

void fragment() {
    float depth = texture(DEPTH_TEXTURE, SCREEN_UV).r;

    // Linearize depth (Godot 4 reverse-Z)
    float linear_depth = near_clip * far_clip / (far_clip - depth * (far_clip - near_clip));
    float normalized = clamp(linear_depth / far_clip, 0.0, 1.0);

    // Encode as 24-bit RGB for precision
    float scaled = normalized * 16777215.0;
    float r = floor(scaled / 65536.0) / 255.0;
    float g = floor(mod(scaled, 65536.0) / 256.0) / 255.0;
    float b = mod(scaled, 256.0) / 255.0;

    COLOR = vec4(r, g, b, 1.0);
}
