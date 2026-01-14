shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

// Terrain data uniforms
group_uniforms terrain_data;
uniform sampler2D heightmap : filter_linear_mipmap, repeat_disable;
uniform sampler2D splatmap : filter_linear_mipmap, repeat_disable;  // RGBA = layers 0-3
uniform sampler2D splatmap_ext : filter_linear_mipmap, repeat_disable;  // RGBA = layers 4-7
uniform vec2 terrain_size = vec2(256.0, 256.0);
uniform float height_scale = 64.0;

// Texture layers (up to 8)
group_uniforms layer_textures;
uniform sampler2D albedo_0 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_1 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_2 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_3 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_4 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_5 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_6 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_7 : source_color, filter_linear_mipmap_anisotropic, repeat_enable;

group_uniforms layer_normals;
uniform sampler2D normal_0 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_1 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_2 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_3 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_4 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_5 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_6 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_7 : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;

// Texture scaling per layer
uniform float texture_scales[8];

// Coverage masks
group_uniforms coverage;
uniform sampler2D wetness_map : filter_linear_mipmap, repeat_disable;
uniform sampler2D snow_map : filter_linear_mipmap, repeat_disable;
uniform float wetness_intensity : hint_range(0.0, 1.0) = 1.0;
uniform float snow_intensity : hint_range(0.0, 1.0) = 1.0;
uniform vec3 snow_color : source_color = vec3(0.95, 0.97, 1.0);
uniform float snow_roughness : hint_range(0.0, 1.0) = 0.8;

// Triplanar settings
group_uniforms triplanar;
uniform float triplanar_sharpness : hint_range(1.0, 32.0) = 8.0;
uniform float slope_threshold : hint_range(0.0, 1.0) = 0.7;  // Normal.y below this uses triplanar

// Material properties
group_uniforms material;
uniform float base_roughness : hint_range(0.0, 1.0) = 0.8;
uniform float base_metallic : hint_range(0.0, 1.0) = 0.0;
uniform float normal_strength : hint_range(0.0, 2.0) = 1.0;

// Distance fade for detail
group_uniforms distance_fade;
uniform float detail_fade_start : hint_range(10.0, 500.0) = 50.0;
uniform float detail_fade_end : hint_range(50.0, 1000.0) = 200.0;
uniform vec3 macro_color : source_color = vec3(0.4, 0.35, 0.3);
uniform float macro_blend : hint_range(0.0, 1.0) = 0.3;

// Varyings
varying vec3 world_pos;
varying vec3 world_normal;
varying float vertex_distance;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vertex_distance = length(world_pos - CAMERA_POSITION_WORLD);
}

// Triplanar texture sampling
vec4 sample_triplanar(sampler2D tex, vec3 pos, vec3 normal, float scale) {
	vec3 blend = pow(abs(normal), vec3(triplanar_sharpness));
	blend /= dot(blend, vec3(1.0));

	vec4 x_proj = texture(tex, pos.zy * scale);
	vec4 y_proj = texture(tex, pos.xz * scale);
	vec4 z_proj = texture(tex, pos.xy * scale);

	return x_proj * blend.x + y_proj * blend.y + z_proj * blend.z;
}

// Sample a texture layer with optional triplanar
vec4 sample_layer_albedo(int layer, vec2 uv, vec3 wpos, vec3 wnorm, float scale, bool use_triplanar) {
	if (use_triplanar) {
		if (layer == 0) return sample_triplanar(albedo_0, wpos, wnorm, scale);
		if (layer == 1) return sample_triplanar(albedo_1, wpos, wnorm, scale);
		if (layer == 2) return sample_triplanar(albedo_2, wpos, wnorm, scale);
		if (layer == 3) return sample_triplanar(albedo_3, wpos, wnorm, scale);
		if (layer == 4) return sample_triplanar(albedo_4, wpos, wnorm, scale);
		if (layer == 5) return sample_triplanar(albedo_5, wpos, wnorm, scale);
		if (layer == 6) return sample_triplanar(albedo_6, wpos, wnorm, scale);
		if (layer == 7) return sample_triplanar(albedo_7, wpos, wnorm, scale);
	} else {
		vec2 scaled_uv = uv * scale;
		if (layer == 0) return texture(albedo_0, scaled_uv);
		if (layer == 1) return texture(albedo_1, scaled_uv);
		if (layer == 2) return texture(albedo_2, scaled_uv);
		if (layer == 3) return texture(albedo_3, scaled_uv);
		if (layer == 4) return texture(albedo_4, scaled_uv);
		if (layer == 5) return texture(albedo_5, scaled_uv);
		if (layer == 6) return texture(albedo_6, scaled_uv);
		if (layer == 7) return texture(albedo_7, scaled_uv);
	}
	return vec4(0.5);
}

vec3 sample_layer_normal(int layer, vec2 uv, vec3 wpos, vec3 wnorm, float scale, bool use_triplanar) {
	vec4 n;
	if (use_triplanar) {
		if (layer == 0) n = sample_triplanar(normal_0, wpos, wnorm, scale);
		else if (layer == 1) n = sample_triplanar(normal_1, wpos, wnorm, scale);
		else if (layer == 2) n = sample_triplanar(normal_2, wpos, wnorm, scale);
		else if (layer == 3) n = sample_triplanar(normal_3, wpos, wnorm, scale);
		else if (layer == 4) n = sample_triplanar(normal_4, wpos, wnorm, scale);
		else if (layer == 5) n = sample_triplanar(normal_5, wpos, wnorm, scale);
		else if (layer == 6) n = sample_triplanar(normal_6, wpos, wnorm, scale);
		else if (layer == 7) n = sample_triplanar(normal_7, wpos, wnorm, scale);
		else n = vec4(0.5, 0.5, 1.0, 1.0);
	} else {
		vec2 scaled_uv = uv * scale;
		if (layer == 0) n = texture(normal_0, scaled_uv);
		else if (layer == 1) n = texture(normal_1, scaled_uv);
		else if (layer == 2) n = texture(normal_2, scaled_uv);
		else if (layer == 3) n = texture(normal_3, scaled_uv);
		else if (layer == 4) n = texture(normal_4, scaled_uv);
		else if (layer == 5) n = texture(normal_5, scaled_uv);
		else if (layer == 6) n = texture(normal_6, scaled_uv);
		else if (layer == 7) n = texture(normal_7, scaled_uv);
		else n = vec4(0.5, 0.5, 1.0, 1.0);
	}
	return n.rgb * 2.0 - 1.0;
}

void fragment() {
	// Calculate terrain UV from world position
	vec2 terrain_uv = (world_pos.xz - vec2(0.0)) / terrain_size;

	// Sample splatmaps
	vec4 splat0 = texture(splatmap, terrain_uv);
	vec4 splat1 = texture(splatmap_ext, terrain_uv);

	// Normalize weights
	float total_weight = splat0.r + splat0.g + splat0.b + splat0.a +
	                     splat1.r + splat1.g + splat1.b + splat1.a;
	total_weight = max(total_weight, 0.001);

	float weights[8];
	weights[0] = splat0.r / total_weight;
	weights[1] = splat0.g / total_weight;
	weights[2] = splat0.b / total_weight;
	weights[3] = splat0.a / total_weight;
	weights[4] = splat1.r / total_weight;
	weights[5] = splat1.g / total_weight;
	weights[6] = splat1.b / total_weight;
	weights[7] = splat1.a / total_weight;

	// Determine if we should use triplanar mapping (steep slopes)
	bool use_triplanar = abs(world_normal.y) < slope_threshold;

	// Detail UV based on world position
	vec2 detail_uv = world_pos.xz;

	// Blend all texture layers
	vec3 final_albedo = vec3(0.0);
	vec3 final_normal = vec3(0.0, 0.0, 1.0);

	for (int i = 0; i < 8; i++) {
		if (weights[i] > 0.001) {
			float scale = texture_scales[i];
			vec4 albedo = sample_layer_albedo(i, detail_uv, world_pos, world_normal, scale, use_triplanar);
			vec3 normal = sample_layer_normal(i, detail_uv, world_pos, world_normal, scale, use_triplanar);

			final_albedo += albedo.rgb * weights[i];
			final_normal += normal * weights[i];
		}
	}

	final_normal = normalize(final_normal);

	// Distance-based detail fade
	float distance_fade = smoothstep(detail_fade_start, detail_fade_end, vertex_distance);

	// Blend to macro color at distance
	final_albedo = mix(final_albedo, mix(final_albedo, macro_color, macro_blend), distance_fade);

	// Fade normal detail at distance
	final_normal = mix(final_normal, vec3(0.0, 0.0, 1.0), distance_fade * 0.7);

	// Apply wetness
	float wetness = texture(wetness_map, terrain_uv).r * wetness_intensity;
	if (wetness > 0.01) {
		// Darken and increase glossiness when wet
		final_albedo *= mix(1.0, 0.7, wetness);
	}

	// Apply snow coverage
	float snow = texture(snow_map, terrain_uv).r * snow_intensity;
	// Snow accumulates more on upward-facing surfaces
	float snow_factor = snow * smoothstep(0.3, 0.8, world_normal.y);
	if (snow_factor > 0.01) {
		final_albedo = mix(final_albedo, snow_color, snow_factor);
	}

	// Output
	ALBEDO = final_albedo;

	// Normal mapping
	NORMAL_MAP = final_normal * 0.5 + 0.5;
	NORMAL_MAP_DEPTH = normal_strength * (1.0 - distance_fade * 0.5);

	// Material properties
	float roughness = base_roughness;
	roughness = mix(roughness, 0.1, wetness);  // Wet = shiny
	roughness = mix(roughness, snow_roughness, snow_factor);  // Snow roughness
	ROUGHNESS = roughness;

	METALLIC = base_metallic;
}
