use std::fs;
use std::path::PathBuf;

use serde::Deserialize;
use tempfile::tempdir;

use cyntra_core::config::KernelConfig;
use cyntra_core::kernel::Scheduler;
use cyntra_core::state::BeadsGraph;

#[derive(Debug, Deserialize)]
struct FixtureConfig {
    max_concurrent_workcells: usize,
    max_concurrent_tokens: usize,
    speculation_enabled: bool,
}

#[derive(Debug, Deserialize, serde::Serialize)]
struct FixtureIssue {
    id: String,
    title: String,
    status: String,
    dk_size: Option<String>,
    dk_estimated_tokens: Option<usize>,
    dk_risk: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FixtureExpected {
    ready_ids: Vec<String>,
    scheduled_ids: Vec<String>,
    speculate_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct SchedulerFixture {
    config: FixtureConfig,
    issues: Vec<FixtureIssue>,
    expected: FixtureExpected,
}

fn fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join("kernel/tests/fixtures/scheduler_parity.json")
}

#[test]
fn scheduler_matches_parity_fixture() {
    let fixture: SchedulerFixture = serde_json::from_str(
        &fs::read_to_string(fixture_path()).expect("fixture to be readable"),
    )
    .expect("fixture to be valid JSON");

    let temp = tempdir().expect("tempdir");
    let beads_dir = temp.path().join(".beads");
    fs::create_dir_all(&beads_dir).expect("beads dir");

    let issues_path = beads_dir.join("issues.jsonl");
    let mut issue_lines = String::new();
    for issue in fixture.issues {
        let line = serde_json::to_string(&issue).expect("issue to serialize");
        issue_lines.push_str(&line);
        issue_lines.push('\n');
    }
    fs::write(&issues_path, issue_lines).expect("write issues");

    let deps_path = beads_dir.join("deps.jsonl");
    fs::write(&deps_path, "").expect("write deps");

    let graph = BeadsGraph::load(temp.path()).expect("graph to load");

    let mut config = KernelConfig::default();
    config.max_parallel = fixture.config.max_concurrent_workcells;
    config.max_tokens_per_cycle = fixture.config.max_concurrent_tokens;
    config.speculation.enabled = fixture.config.speculation_enabled;

    let scheduler = Scheduler::new(config);
    let result = scheduler.schedule(&graph);

    let mut ready_ids = result.ready_issues.clone();
    ready_ids.sort();
    let mut scheduled_ids = result.scheduled.clone();
    scheduled_ids.sort();
    let mut speculate_ids = result.speculate.clone();
    speculate_ids.sort();

    let mut expected_ready = fixture.expected.ready_ids.clone();
    expected_ready.sort();
    let mut expected_scheduled = fixture.expected.scheduled_ids.clone();
    expected_scheduled.sort();
    let mut expected_speculate = fixture.expected.speculate_ids.clone();
    expected_speculate.sort();

    assert_eq!(ready_ids, expected_ready);
    assert_eq!(scheduled_ids, expected_scheduled);
    assert_eq!(speculate_ids, expected_speculate);
}
