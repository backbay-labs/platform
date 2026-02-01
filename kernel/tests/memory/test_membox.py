import json
import tempfile
from pathlib import Path

import pytest


def test_membox_store_roundtrip():
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig
    from cyntra.cognition.memory.membox.models import Membox, MemboxMessage

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "mem.db"
        store = MemboxStore(config=MemboxStoreConfig(db_path=db_path))

        membox = Membox(
            id="mb_1",
            topic="godot playtest bridge",
            keywords=["godot", "playtest", "bridge"],
            events=["started bridge", "ran headless"],
            messages=[
                MemboxMessage(role="user", content="run playability gate"),
                MemboxMessage(role="assistant", content="wired gamevla bridge"),
            ],
        )

        store.upsert_membox(membox)
        loaded = store.get_membox("mb_1")

        assert loaded is not None
        assert loaded.id == membox.id
        assert loaded.topic == membox.topic
        assert loaded.keywords == membox.keywords
        assert loaded.events == membox.events
        assert [m.role for m in loaded.messages] == ["user", "assistant"]

        store.close()


def test_membox_retrieval_ranks_by_overlap_and_respects_token_budget(tmp_path: Path) -> None:
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig
    from cyntra.cognition.memory.membox.models import Membox, MemboxMessage
    from cyntra.cognition.memory.membox.retrieval import MemboxRetrieval, RetrievalConfig, render_membox_context_section

    db_path = tmp_path / "mem.db"
    store = MemboxStore(config=MemboxStoreConfig(db_path=db_path))
    try:
        store.upsert_membox(
            Membox(
                id="mb_1",
                topic="playability gate",
                keywords=["playability", "gate", "episode"],
                events=["episode trace emitted"],
                messages=[MemboxMessage(role="note", content="ok", source="workcell:wc_1")],
            )
        )
        store.upsert_membox(
            Membox(
                id="mb_2",
                topic=("playability gate " + ("noise " * 40)).strip(),
                keywords=["playability", "gate"],
                events=["too long to fit budget"],
                messages=[MemboxMessage(role="note", content="ok")],
            )
        )

        retriever = MemboxRetrieval(
            store,
            config=RetrievalConfig(
                max_results=2,
                max_candidates=10,
                min_score=0.1,
                max_events_per_item=2,
                max_tokens=10,
            ),
        )
        ctx = retriever.build_context(query="playability gate episode trace")
    finally:
        store.close()

    assert isinstance(ctx, dict)
    selected = ctx.get("selected")
    assert isinstance(selected, list)
    assert len(selected) == 1
    assert selected[0].get("id") == "mb_1"

    budget = (ctx.get("stats") or {}).get("token_budget") if isinstance(ctx.get("stats"), dict) else {}
    assert int(budget.get("used_tokens") or 0) <= 10

    rendered = render_membox_context_section(ctx)
    assert rendered and rendered[0] == "## Membox Context"


@pytest.mark.asyncio
async def test_topic_loom_seals_on_discontinuity_and_flushes_tail():
    from cyntra.cognition.memory.membox.models import MemboxMessage
    from cyntra.cognition.memory.membox.topic_loom import TopicLoom, TopicLoomConfig

    loom = TopicLoom(config=TopicLoomConfig(heuristic_overlap_min=1, min_box_size=2))

    m1 = MemboxMessage(role="user", content="Fix the playability gate in Godot")
    m2 = MemboxMessage(role="assistant", content="Update the playability gate to run Godot headless")
    m3 = MemboxMessage(role="user", content="Now implement membox topic loom")

    assert await loom.process_message(m1) is None
    assert await loom.process_message(m2) is None

    sealed = await loom.process_message(m3)
    assert sealed is not None
    assert len(sealed.messages) == 2

    tail = await loom.flush()
    assert tail is not None
    assert len(tail.messages) == 1


@pytest.mark.asyncio
async def test_trace_weaver_appends_to_best_overlap_trace():
    from cyntra.cognition.memory.membox.models import EventTrace, Membox
    from cyntra.cognition.memory.membox.trace_weaver import TraceWeaver, TraceWeaverConfig

    weaver = TraceWeaver(config=TraceWeaverConfig(similarity_threshold=0.3))
    weaver.set_traces(
        [
            EventTrace(
                id="t1",
                summary="godot playtest",
                events=["started bridge"],
                membox_ids=["mb_old"],
            )
        ]
    )

    membox = Membox(
        id="mb_new",
        topic="godot playtest bridge",
        keywords=["godot", "playtest", "bridge"],
        events=["ran headless playtest"],
        messages=[],
    )

    links, traces = await weaver.link_membox(membox)
    assert len(links) == 1
    assert links[0].link_type == "append"
    assert links[0].trace_id == "t1"

    updated = [t for t in traces if t.id == "t1"][0]
    assert "ran headless playtest" in updated.events
    assert "mb_new" in updated.membox_ids


@pytest.mark.asyncio
async def test_membox_kernel_bridge_ingests_episode_events(tmp_path: Path):
    from cyntra.cognition.memory.membox.integration import MemboxKernelBridge
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig

    episode_dir = tmp_path / "episodes" / "ep_1"
    episode_dir.mkdir(parents=True)
    (episode_dir / "events.jsonl").write_text(
        "\n".join(
            [
                json.dumps({"event_type": "jump", "description": "Player jumped"}),
                json.dumps({"event_type": "interact", "description": "Interacted with door"}),
            ]
        )
        + "\n"
    )

    store = MemboxStore(config=MemboxStoreConfig(db_path=tmp_path / "mem.db"))
    bridge = MemboxKernelBridge(store=store)

    res = await bridge.ingest_episode_dir(episode_dir)
    assert res["success"] is True

    memboxes = store.list_recent_memboxes(limit=10)
    assert memboxes  # at least one membox recorded


def test_memory_coherence_gate_fails_when_no_workcell_membox_entries(tmp_path: Path) -> None:
    from cyntra.cognition.memory.database import MemoryDB
    from cyntra.cognition.memory.membox.gates import evaluate_memory_coherence_v001

    db_path = tmp_path / "mem.db"
    memdb = MemoryDB(db_path)
    try:
        memdb.create_session(session_id="sess_1", workcell_id="wc_1")
        memdb.end_session("sess_1", status="completed")
    finally:
        memdb.close()

    res = evaluate_memory_coherence_v001(workcell_id="wc_1", manifest={}, db_path=db_path)
    assert res["passed"] is False
    assert res["fail_codes"] == ["MEMBOX_NO_ENTRIES"]


def test_memory_coherence_gate_flags_empty_retrieval_for_nontrivial_run(tmp_path: Path) -> None:
    from cyntra.cognition.memory.database import MemoryDB
    from cyntra.cognition.memory.membox.gates import evaluate_memory_coherence_v001
    from cyntra.cognition.memory.membox.membox_store import MemboxStore, MemboxStoreConfig
    from cyntra.cognition.memory.membox.models import Membox, MemboxMessage

    db_path = tmp_path / "mem.db"

    store = MemboxStore(config=MemboxStoreConfig(db_path=db_path))
    try:
        store.upsert_membox(
            Membox(
                id="mb_workcell",
                topic="some workcell output",
                keywords=["playability", "gate"],
                events=["did something"],
                messages=[MemboxMessage(role="workcell_summary", content="done", source="workcell:wc_1")],
            )
        )
    finally:
        store.close()

    memdb = MemoryDB(db_path)
    try:
        memdb.create_session(session_id="sess_1", workcell_id="wc_1")
        for i in range(10):
            memdb.add_observation(
                observation_id=f"obs_{i}",
                session_id="sess_1",
                obs_type="tool_use",
                content="did a thing",
                token_count=1,
            )
        memdb.end_session("sess_1", status="completed")
    finally:
        memdb.close()

    manifest = {
        "memory_context": {
            "membox": {
                "selected": [],
                "stats": {"db_totals": {"memboxes": 1, "traces": 0}},
            }
        }
    }
    res = evaluate_memory_coherence_v001(workcell_id="wc_1", manifest=manifest, db_path=db_path)
    assert res["passed"] is False
    assert "MEMBOX_RETRIEVAL_EMPTY" in res["fail_codes"]
    assert "MEMBOX_NO_ENTRIES" not in res["fail_codes"]
