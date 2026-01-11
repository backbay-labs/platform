from __future__ import annotations


from cyntra.fab.world_runner import WorldRunner


def test_world_runner_applies_temporal_lighting_preset() -> None:
    runner = WorldRunner.__new__(WorldRunner)

    params = {
        "render_temporal": {
            "lighting": {
                "preset": "material_preview",
            }
        }
    }

    updated, errors = runner._apply_temporal_lighting_preset("render_temporal", params)
    assert errors == []

    lighting = updated["render_temporal"]["lighting"]
    assert lighting["preset"] == "material_preview"
    assert isinstance(lighting.get("preset_data"), dict)
    assert lighting["preset_data"].get("preset_id") == "material_preview"

