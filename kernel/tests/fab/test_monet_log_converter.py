import json
from pathlib import Path

from cyntra.eval.playtest.monet_log_converter import convert_monet_log_file


def test_convert_monet_log_emits_episode_trace(tmp_path: Path) -> None:
    log_path = tmp_path / "session.jsonl"
    entries = [
        {
            "timestamp_ms": 1000,
            "frame_id": 1,
            "plan": {
                "intent": "Explore corridor",
                "confidence": 0.8,
                "constraints": [{"type": "DO", "action": "MOVE_FORWARD"}],
            },
            "gated_action": {
                "axes": {"left_x": 12000, "left_y": 8000, "right_x": 0, "right_y": 0},
                "buttons": {"SOUTH": True},
                "triggers": {"left": 0, "right": 10},
                "suppressed": {"SHOOT": True},
                "constraint_source": "safety_clamp",
            },
        },
        {
            "timestamp_ms": 1500,
            "frame_id": 2,
            "plan": {
                "intent": "Explore corridor",
                "confidence": 0.8,
                "constraints": [{"type": "DO", "action": "MOVE_FORWARD"}],
            },
            "gated_action": {
                "axes": {"left_x": 5000, "left_y": 4000, "right_x": 0, "right_y": 0},
                "buttons": {},
                "triggers": {"left": 0, "right": 0},
                "suppressed": {},
                "constraint_source": None,
            },
        },
    ]
    log_path.write_text("\n".join(json.dumps(e) for e in entries) + "\n")

    output_root = tmp_path / "episodes"
    result = convert_monet_log_file(log_path, output_root, goal="Test log conversion")

    episode_dir = result.episode_dir
    assert (episode_dir / "episode.json").exists()
    assert (episode_dir / "events.jsonl").exists()
    assert (episode_dir / "playtest_results.json").exists()

    events = (episode_dir / "events.jsonl").read_text().strip().splitlines()
    assert events
