import { describe, expect, it } from 'vitest';
import { toAgentRun, type CreatorRun } from '../runs';

describe('runsApi toAgentRun', () => {
  it('maps telemetry and timestamps', () => {
    const run: CreatorRun = {
      id: 'run-1',
      project_id: 'proj-1',
      toolchain: 'canon-draft',
      status: 'completed',
      agent_id: 'canon-draft-v1',
      agent_name: 'Canon Draft Agent',
      prompt: 'Draft opening scene',
      parameters: { token_count: 512 },
      access_scope: 'project',
      cost_usd: 0.42,
      receipt_hash: null,
      bundle_uri: null,
      verdict: null,
      input_artifact_ids: [],
      output_artifact_ids: [],
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:05Z',
    };

    const mapped = toAgentRun(run);

    expect(mapped.latency_ms).toBe(5000);
    expect(mapped.token_count).toBe(512);
    expect(mapped.completed_at).toBe('2024-01-01T00:00:05Z');
  });
});
