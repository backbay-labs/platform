shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_lambert, specular_schlick_ggx;

// Theme Uniforms - Updated by ThemeUniformBus autoload
// These are set dynamically when theme changes via WebSocket
group_uniforms theme_palette;
uniform vec3 dominant_color : source_color = vec3(0.18, 0.18, 0.18);
uniform vec3 secondary_color : source_color = vec3(0.31, 0.31, 0.31);
uniform vec3 accent_color : source_color = vec3(0.0, 1.0, 0.8);
uniform vec3 danger_color : source_color = vec3(0.75, 0.22, 0.17);
uniform vec3 neutral_color : source_color = vec3(0.5, 0.55, 0.55);

group_uniforms theme_shape_language;
uniform float geometry_softness : hint_range(0.0, 1.0) = 0.5;
uniform float ornamentation_level : hint_range(0.0, 1.0) = 0.3;
uniform float symmetry_preference : hint_range(0.0, 1.0) = 0.5;

group_uniforms temperature;
uniform float temperature_bias : hint_range(-1.0, 1.0) = 0.0; // -1=cool, 0=neutral, 1=warm

// Material properties (can be overridden per-material)
group_uniforms material;
uniform sampler2D albedo_texture : source_color, filter_linear_mipmap, repeat_enable;
uniform vec3 albedo_tint : source_color = vec3(1.0);
uniform float roughness : hint_range(0.0, 1.0) = 0.5;
uniform float metallic : hint_range(0.0, 1.0) = 0.0;
uniform float normal_scale : hint_range(0.0, 2.0) = 1.0;
uniform sampler2D normal_texture : hint_normal, filter_linear_mipmap, repeat_enable;
uniform bool use_albedo_texture = false;
uniform bool use_normal_texture = false;

// Theme influence settings
group_uniforms theme_influence;
uniform float theme_influence : hint_range(0.0, 1.0) = 0.3;
uniform int color_slot : hint_range(0, 4) = 0; // 0=dominant, 1=secondary, 2=accent, 3=danger, 4=neutral
uniform bool apply_temperature_shift = true;

// Get the theme color for the selected slot
vec3 get_slot_color() {
    if (color_slot == 0) return dominant_color;
    if (color_slot == 1) return secondary_color;
    if (color_slot == 2) return accent_color;
    if (color_slot == 3) return danger_color;
    return neutral_color;
}

// Apply temperature shift to a color
vec3 apply_temperature(vec3 color, float temp_bias) {
    if (abs(temp_bias) < 0.01) return color;

    // Warm shift: increase red, decrease blue
    // Cool shift: increase blue, decrease red
    vec3 warm_shift = vec3(0.1, 0.02, -0.08);
    vec3 cool_shift = vec3(-0.08, 0.02, 0.1);

    vec3 shift = mix(cool_shift, warm_shift, (temp_bias + 1.0) * 0.5);
    return clamp(color + shift * abs(temp_bias), 0.0, 1.0);
}

void fragment() {
    // Get base albedo
    vec3 base_albedo;
    if (use_albedo_texture) {
        base_albedo = texture(albedo_texture, UV).rgb * albedo_tint;
    } else {
        base_albedo = albedo_tint;
    }

    // Get luminance for color replacement
    float luminance = dot(base_albedo, vec3(0.299, 0.587, 0.114));

    // Get theme color for this slot
    vec3 theme_color = get_slot_color();

    // Blend theme color with original based on luminance
    // Brighter areas get more theme color influence
    vec3 themed_albedo = mix(base_albedo, theme_color * luminance, theme_influence);

    // Apply temperature shift if enabled
    if (apply_temperature_shift) {
        themed_albedo = apply_temperature(themed_albedo, temperature_bias);
    }

    ALBEDO = themed_albedo;
    ROUGHNESS = roughness;
    METALLIC = metallic;

    // Normal mapping
    if (use_normal_texture) {
        vec3 normal_map = texture(normal_texture, UV).rgb;
        normal_map = normal_map * 2.0 - 1.0;
        normal_map.xy *= normal_scale;
        NORMAL_MAP = normalize(normal_map);
        NORMAL_MAP_DEPTH = 1.0;
    }
}
