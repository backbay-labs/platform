BB DOOM Aegis Drill
===================

This mod reads a file-backed command queue and writes observation buffers:

- runtime/<sessionId>/commands.jsonl
- runtime/<sessionId>/observations.json
- runtime/<sessionId>/events.json

A future GZDoom EventHandler should poll commands.jsonl, execute actions, and
write observations.json/events.json with player + objective telemetry.

CVARS
  bb_session_id      Session id directory under runtime/
  bb_runtime_root    Root directory for runtime files
  bb_scenario_id     Scenario identifier (default aegis_drill)
  bb_move_units_per_sec  Movement units per second (default 24)
  bb_fire_ms_per_shot    Milliseconds per simulated shot (default 120)
  bb_fire_max_shots      Cap on shots per fire command (default 20)
