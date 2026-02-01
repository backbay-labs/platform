import type { Receipt, Dispute } from '@/types/entities';

export const stubReceipts: Receipt[] = [
  {
    id: 'RCP-8a3f',
    job_id: 'JOB-4a2f',
    node_id: 'FAB-FORGE-042',
    status: 'passed',
    created_at: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    hashes: {
      input: 'sha256:a3f8c2e1d4b5a6c7e8f9...',
      output: 'sha256:7b4d9e2f1a3c5b8d6e...',
      proof: 'sha256:1c5a8b3e2d4f7a9c0b...',
    },
    policies: [
      { policy_id: 'POL-CLEANROOM-v2', verified: true },
      { policy_id: 'POL-DETERMINISTIC-v1', verified: true },
    ],
    gates: [
      { gate_name: 'pytest', result: 'pass', score: '42/42', threshold: '100%' },
      { gate_name: 'mypy', result: 'pass', score: '0 errors', threshold: '0' },
      { gate_name: 'realism-critic', result: 'pass', score: 0.847, threshold: 0.75 },
    ],
    anchors: [
      { provider: 'ipfs', uri: 'ipfs://Qm...8a3f', anchored_at: new Date(Date.now() - 1000 * 60 * 1).toISOString() },
    ],
  },
  {
    id: 'RCP-7b2e',
    job_id: 'JOB-7c1e',
    node_id: 'VER-ANCHOR-007',
    status: 'failed',
    created_at: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
    hashes: {
      input: 'sha256:b4c9d3e2f5a6b7c8d9...',
      output: 'sha256:8c5e0f3a2b4d6c8e1a...',
      proof: 'sha256:2d6b9c4e3f5a7b0c1d...',
    },
    policies: [
      { policy_id: 'POL-CLEANROOM-v2', verified: true },
      { policy_id: 'POL-DETERMINISTIC-v1', verified: false },
    ],
    gates: [
      { gate_name: 'pytest', result: 'pass', score: '38/42', threshold: '100%' },
      { gate_name: 'mypy', result: 'fail', score: '3 errors', threshold: '0' },
      { gate_name: 'realism-critic', result: 'pass', score: 0.812, threshold: 0.75 },
    ],
    anchors: [],
  },
  {
    id: 'RCP-6c1d',
    job_id: 'JOB-9d3b',
    node_id: 'FAB-REALM-088',
    status: 'pending',
    created_at: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
    hashes: {
      input: 'sha256:c5d0e4f3a6b7c8d9e0...',
      output: '',
      proof: '',
    },
    policies: [],
    gates: [],
    anchors: [],
  },
  {
    id: 'RCP-5d0c',
    job_id: 'JOB-2e5a',
    node_id: 'FAB-FORGE-042',
    status: 'passed',
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    hashes: {
      input: 'sha256:d6e1f5a4b7c8d9e0f1...',
      output: 'sha256:9d6f1a4b5c7e8d0a2b...',
      proof: 'sha256:3e7c0d5f4a6b8c9d1e...',
    },
    policies: [
      { policy_id: 'POL-CLEANROOM-v2', verified: true },
      { policy_id: 'POL-DETERMINISTIC-v1', verified: true },
    ],
    gates: [
      { gate_name: 'pytest', result: 'pass', score: '42/42', threshold: '100%' },
      { gate_name: 'mypy', result: 'pass', score: '0 errors', threshold: '0' },
      { gate_name: 'ruff', result: 'pass', score: '0 warnings', threshold: '0' },
    ],
    anchors: [
      { provider: 'arweave', uri: 'ar://5d0c...', anchored_at: new Date(Date.now() - 1000 * 60 * 28).toISOString() },
    ],
  },
  {
    id: 'RCP-4e9b',
    job_id: 'JOB-8f4c',
    node_id: 'VER-ANCHOR-007',
    status: 'passed',
    created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    hashes: {
      input: 'sha256:e7f2a6b5c8d9e0f1a2...',
      output: 'sha256:0e7a2b5c6d8f9a1b3c...',
      proof: 'sha256:4f8d1e6a5b7c9d0e2f...',
    },
    policies: [
      { policy_id: 'POL-CLEANROOM-v2', verified: true },
      { policy_id: 'POL-ESCROW-STANDARD', verified: true },
    ],
    gates: [
      { gate_name: 'pytest', result: 'pass', score: '56/56', threshold: '100%' },
      { gate_name: 'mypy', result: 'pass', score: '0 errors', threshold: '0' },
      { gate_name: 'geometry-critic', result: 'pass', score: 0.923, threshold: 0.85 },
    ],
    anchors: [
      { provider: 'ipfs', uri: 'ipfs://Qm...4e9b', anchored_at: new Date(Date.now() - 1000 * 60 * 58).toISOString() },
    ],
  },
];

export const stubDisputes: Dispute[] = [
  {
    id: 'DSP-042',
    receipt_id: 'RCP-7b2e',
    status: 'pending',
    opened_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    reason: 'Gate failure contested - mypy errors appear to be false positives',
  },
];
