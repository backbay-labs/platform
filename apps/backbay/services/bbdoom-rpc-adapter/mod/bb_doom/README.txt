BB DOOM Aegis Drill
===================

This mod reads a file-backed command queue and writes observation buffers:

- runtime/<sessionId>/commands.jsonl
- runtime/<sessionId>/observations.json
- runtime/<sessionId>/events.json
- runtime/<sessionId>/state.json

This EventHandler expects the BB DOOM native shim (BBFile) to be present in
the GZDoom build so it can read/write files from ZScript.

STATE
  state.json includes a ready flag plus command acknowledgements:
  - last_command_line
  - last_command_id
  - pending_move_ticks

CVARS
  bb_session_id      Session id directory under runtime/
  bb_runtime_root    Root directory for runtime files
  bb_scenario_id     Scenario identifier (default aegis_drill)
  bb_move_units_per_sec  Movement units per second (default 24)
  bb_fire_ms_per_shot    Milliseconds per simulated shot (default 120)
  bb_fire_max_shots      Cap on shots per fire command (default 20)
