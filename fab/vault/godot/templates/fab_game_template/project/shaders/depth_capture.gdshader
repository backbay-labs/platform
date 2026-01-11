shader_type spatial;
render_mode unshaded, cull_disabled, depth_test_disabled, depth_draw_never;

// Depth capture shader for camera-attached fullscreen quad
// Positioned in front of camera, samples scene depth and encodes as 24-bit RGB
// Requires Forward+ renderer

uniform sampler2D depth_tex : hint_depth_texture, filter_linear_mipmap;
uniform float near_clip = 0.05;
uniform float far_clip = 4000.0;

void fragment() {
    // Sample depth from scene's depth buffer
    float depth = texture(depth_tex, SCREEN_UV).r;

    // DEBUG: Visualize raw depth as grayscale
    // Reverse-Z: near objects have depth~1 (white), far objects have depth~0 (black)
    // But for visualization, invert so near=black, far=white (more intuitive)
    //
    // Expected values:
    //   Cube at 2.4m: depth = near/z = 0.05/2.4 = 0.0208 → shows as light gray
    //   Floor close: depth = 0.05/0.5 = 0.1 → shows as darker gray
    //   Sky/far: depth ≈ 0 → shows as white (inverted)

    // Scale up small depth values for visibility
    // depth=0 (far) → vis=1 (white)
    // depth=0.02 (cube at 2.4m) → vis=0.98 (light gray)
    // depth=0.1 (close) → vis=0.9 (gray)
    float vis = 1.0 - depth;

    // Alternate visualization: enhance near-range variation
    // Use sqrt to spread out the near values (0-0.1 range)
    float enhanced = sqrt(depth * 50.0);  // 0.02 becomes sqrt(1) = 1
    enhanced = clamp(enhanced, 0.0, 1.0);

    // Output: R = raw inverted, G = enhanced, B = raw depth
    ALBEDO = vec3(vis, enhanced, depth);
}
