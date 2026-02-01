import type { Intercept } from './types';

// INTERCEPTS Content Registry
// ~28 vibe drops, ~12 hook drops
// Tone: grounded leaks, memos, transcript fragments - no cringe

export const intercepts: Intercept[] = [
  // ============================================================================
  // VIBE DROPS (~70%) - Atmosphere only, click opens Brief
  // ============================================================================
  {
    id: 'INT-0001',
    type: 'vibe',
    headline: 'THE CAMERAS WERE OFF FOR 9 MINUTES.',
    meta: { channel: 'internal capture', confidence: 0.92 },
    tag: 'NOTE',
    briefContent: `Timestamp gap detected in corridor B-7 footage.
Duration: 9 minutes 14 seconds.
No personnel logged in or out during window.

Badge readers remained active. Motion sensors nominal.
Maintenance log shows no scheduled work.

Marked for review. Incident classification pending.`,
  },
  {
    id: 'INT-0002',
    type: 'vibe',
    headline: 'THE CONTRACT HAS A SECOND PAGE.',
    meta: { channel: 'field relay' },
    briefContent: `Standard employment agreement, section 7.

Page 2 contents never digitized.
Physical copy location: Archive Room 4, Cabinet E.
Last accessed: [REDACTED]

Note: Original signatories no longer on staff.`,
  },
  {
    id: 'INT-0003',
    type: 'vibe',
    headline: 'MEETING MOVED TO FLOOR 14.',
    subline: 'Building has 13 floors.',
    meta: { channel: 'directory update' },
    briefContent: `Calendar entry updated 03:47 local time.
Attendees: 4 (names withheld)

Building schematic confirms 13 floors.
Elevator panel shows 13 buttons.

No amendment to original invite.`,
  },
  {
    id: 'INT-0004',
    type: 'vibe',
    headline: 'THE INDEX WAS UPDATED WHILE THE SERVER WAS DOWN.',
    meta: { channel: 'system log', confidence: 0.88 },
    tag: 'UPDATE',
    briefContent: `Server maintenance window: 02:00-04:30
Index modification timestamp: 03:17

No remote access during window.
Physical console access log: empty.

Hash verification: MISMATCH`,
  },
  {
    id: 'INT-0005',
    type: 'vibe',
    headline: 'THEY ASKED ABOUT THE BASEMENT TWICE.',
    meta: { channel: 'interview transcript' },
    briefContent: `Candidate interview, position: Junior Analyst
Duration: 47 minutes

First mention at 12:04 - candidate initiated
Second mention at 38:22 - candidate initiated

Interviewer notes: "Declined to elaborate on prior experience."`,
  },
  {
    id: 'INT-0006',
    type: 'vibe',
    headline: 'THE INVITE LIST WAS LONGER YESTERDAY.',
    meta: { channel: 'event coordination' },
    tag: 'NOTE',
    briefContent: `Annual review preparation meeting
Original invitees: 12
Current invitees: 9

Removed names not logged.
No notification sent to removed parties.`,
  },
  {
    id: 'INT-0007',
    type: 'vibe',
    headline: 'SOMEONE LEFT A KEY IN THE THIRD DRAWER.',
    meta: { channel: 'facilities report' },
    briefContent: `Desk assignment: currently unoccupied
Key type: standard interior
Key number: [FILED SEPARATELY]

Previous occupant departed 8 months prior.
Drawer last opened: yesterday.`,
  },
  {
    id: 'INT-0008',
    type: 'vibe',
    headline: 'THE TIMESTAMP PRECEDES THE PROJECT.',
    meta: { channel: 'archive query', confidence: 0.95 },
    tag: 'ALERT',
    briefContent: `Document: Project Inception Report
Creation date: 2019-03-14
Project official start: 2019-06-01

Gap: 79 days

Author field: blank
Modification history: unavailable`,
  },
  {
    id: 'INT-0009',
    type: 'vibe',
    headline: 'ACCESS LOG SHOWS ENTRY BUT NO EXIT.',
    meta: { channel: 'security review' },
    briefContent: `Badge: ████████
Entry time: 19:42
Location: Research Wing C

No corresponding exit scan.
Physical sweep at 22:00: wing empty.

Badge status: active`,
  },
  {
    id: 'INT-0010',
    type: 'vibe',
    headline: 'THE RESPONSE CAME BEFORE THE MESSAGE.',
    meta: { channel: 'email server', confidence: 0.91 },
    briefContent: `Thread ID: MSG-7829-QR
Reply timestamp: 14:32:07
Original message timestamp: 14:32:19

Time server sync verified.
No evidence of tampering.

Flagged for IT review.`,
  },
  {
    id: 'INT-0011',
    type: 'vibe',
    headline: 'THREE PEOPLE REMEMBER IT DIFFERENTLY.',
    meta: { channel: 'incident report' },
    briefContent: `Witness statements collected separately.
Subject: Conference room incident, 11/07

Account A: Door was open
Account B: Door was locked
Account C: "There is no door"

Room 7B: confirmed to have door.`,
  },
  {
    id: 'INT-0012',
    type: 'vibe',
    headline: 'THE DRAFT FOLDER IS EMPTY BUT THE COUNT SHOWS 4.',
    meta: { channel: 'email audit' },
    tag: 'NOTE',
    briefContent: `User: ████████@internal
Draft folder items: 0 visible
System count: 4

Storage quota: unaffected
Last draft save: unknown

Administrator escalation pending.`,
  },
  {
    id: 'INT-0013',
    type: 'vibe',
    headline: 'SOMEONE ACCESSED THE ARCHIVE AT 3 AM.',
    meta: { channel: 'access log' },
    briefContent: `Physical archive, sublevel 2
Access time: 03:12
Duration: 22 minutes

No items checked out.
No items returned.
Personnel on site at time: 0 (scheduled)`,
  },
  {
    id: 'INT-0014',
    type: 'vibe',
    headline: 'THE MEMO REFERENCES A MEETING THAT NEVER HAPPENED.',
    meta: { channel: 'records' },
    briefContent: `Memo dated: 2024-09-15
Subject: Follow-up items from 9/12 meeting

Calendar for 9/12: no meetings scheduled
Conference room logs: empty
Attendee confirmation: none available`,
  },
  {
    id: 'INT-0015',
    type: 'vibe',
    headline: 'THE COPY MACHINE LOGGED 847 PAGES. TRAY WAS EMPTY.',
    meta: { channel: 'facilities', confidence: 0.87 },
    briefContent: `Device: Copier 3, Floor 2
Job log: 847 pages, single job
Paper tray: empty at time of report

No paper jam recorded.
No error state.
Output tray: empty`,
  },
  {
    id: 'INT-0016',
    type: 'vibe',
    headline: 'THE SIGNATURE PREDATES THE EMPLOYEE.',
    meta: { channel: 'HR audit' },
    tag: 'UPDATE',
    briefContent: `Document: Equipment allocation form
Signature date: 2018-11-03
Employee start date: 2019-02-15

Gap: 104 days

Signature verified as authentic match.`,
  },
  {
    id: 'INT-0017',
    type: 'vibe',
    headline: 'ENDPOINT 7 NEVER EXISTED.',
    subline: 'The routing table disagrees.',
    meta: { channel: 'network ops' },
    briefContent: `Network documentation: 6 endpoints
Routing table entries: 7 endpoints

Endpoint 7 traffic: 0 packets
Endpoint 7 status: active
Endpoint 7 location: ████████`,
  },
  {
    id: 'INT-0018',
    type: 'vibe',
    headline: 'THE VISITOR BADGE WAS NEVER RETURNED.',
    meta: { channel: 'security' },
    briefContent: `Badge number: V-4412
Issue date: 2024-06-08
Expected return: 2024-06-08

Visitor name: [SEE ATTACHED]
Attachment: missing

Badge status: active`,
  },
  {
    id: 'INT-0019',
    type: 'vibe',
    headline: 'PAGE 47 IS BLANK IN EVERY COPY.',
    meta: { channel: 'document management' },
    briefContent: `Manual: Operations Handbook v3.2
Total pages: 312
Page 47: consistently blank across all copies

Table of contents lists content for page 47.
Content not found elsewhere in document.`,
  },
  {
    id: 'INT-0020',
    type: 'vibe',
    headline: 'THE INTERVIEW WAS SCHEDULED FOR A CLOSED POSITION.',
    meta: { channel: 'HR' },
    briefContent: `Position: Senior Systems Architect
Status: Filled 2024-03-01
Interview scheduled: 2024-04-15

Candidate: proceeded through full interview loop
Offer extended: no
Feedback: ████████`,
  },
  {
    id: 'INT-0021',
    type: 'vibe',
    headline: 'THE BACKUP CONTAINS FILES THAT WERE NEVER CREATED.',
    meta: { channel: 'IT ops', confidence: 0.89 },
    tag: 'ALERT',
    briefContent: `Backup date: 2024-08-01
File count: 14,847
Files not in source system: 23

File creation dates: future
File authors: [NOT AVAILABLE]
Checksum: valid`,
  },
  {
    id: 'INT-0022',
    type: 'vibe',
    headline: 'THE INVOICE WAS PAID BEFORE IT WAS SENT.',
    meta: { channel: 'accounting' },
    briefContent: `Invoice: INV-2024-4471
Send date: 2024-07-15 09:30
Payment received: 2024-07-15 08:45

Payment method: wire transfer
Payer reference: matches exactly

AP investigation: ongoing`,
  },
  {
    id: 'INT-0023',
    type: 'vibe',
    headline: 'THE PHONE RANG. THE LINE WAS DISCONNECTED IN 2019.',
    meta: { channel: 'facilities' },
    briefContent: `Extension: 4407
Status: decommissioned 2019-11-01
Physical handset: removed

Incident report: phone heard ringing
Witness count: 2
Duration: approximately 15 seconds`,
  },
  {
    id: 'INT-0024',
    type: 'vibe',
    headline: 'THE EMAIL WAS RECALLED SUCCESSFULLY.',
    subline: 'All recipients confirm receipt.',
    meta: { channel: 'email server' },
    briefContent: `Message ID: MSG-2024-8871
Recall status: successful
Recall time: 2 minutes after send

Recipient survey: 100% confirm reading message
Recipient count: 14

Content of message: no longer available`,
  },
  {
    id: 'INT-0025',
    type: 'vibe',
    headline: 'SOMEONE MOVED THE FILING CABINET. IT WAS BOLTED DOWN.',
    meta: { channel: 'facilities' },
    tag: 'NOTE',
    briefContent: `Location: Records Room 2B
Cabinet: 4-drawer steel, gray
Anchoring: 4x floor bolts, industrial

Previous position: NE corner
Current position: center of room

Bolts: intact, in original holes`,
  },
  {
    id: 'INT-0026',
    type: 'vibe',
    headline: 'THE PROJECT WAS COMPLETED AHEAD OF SCHEDULE.',
    subline: 'The project was never started.',
    meta: { channel: 'PMO' },
    briefContent: `Project code: ALPHA-7
Kickoff date: not scheduled
Completion date: 2024-05-30

Deliverables: all marked complete
Team allocation: 0 FTE
Budget spent: $0`,
  },
  {
    id: 'INT-0027',
    type: 'vibe',
    headline: 'THE SCAN FOUND NOTHING. THE FILE SIZE INCREASED.',
    meta: { channel: 'security scan', confidence: 0.93 },
    briefContent: `Target: /archive/legacy/2018/
Scan result: clean
Duration: 47 minutes

Pre-scan size: 2.4 GB
Post-scan size: 2.6 GB

Additional content: not identifiable`,
  },
  {
    id: 'INT-0028',
    type: 'vibe',
    headline: 'THE KEYCARD WORKS FOR A DOOR THAT DOES NOT EXIST.',
    meta: { channel: 'access control' },
    briefContent: `Badge: EMP-7741
Access granted to: Room 4F-12
Floor 4F rooms: 4F-01 through 4F-11

Badge programming date: original issue
Programmer: system (automated)

Room 4F-12 location: ████████`,
  },

  // ============================================================================
  // HOOK DROPS (~30%) - Contains subtle action path
  // ============================================================================
  {
    id: 'INT-0029',
    type: 'hook',
    headline: 'TRACE COMPLETE. SOURCE: INTERNAL.',
    meta: { channel: 'network trace', confidence: 0.97 },
    tag: 'UPDATE',
    hook: {
      kind: 'terminal_hint',
      hint: 'trace INT-0029',
      payload: { command: 'trace', prefill: 'trace INT-0029' },
      rewardKey: 'UNLOCK_CMD_TRACE',
    },
    briefContent: `Network anomaly traced to internal endpoint.
Origin: unknown workstation
Traffic pattern: irregular

Full trace data available.
Command: trace INT-0029`,
  },
  {
    id: 'INT-0030',
    type: 'hook',
    headline: 'NEW ENTRIES DETECTED IN ████████.',
    meta: { channel: 'system monitor' },
    hook: {
      kind: 'reveal',
      hint: 'decode',
      payload: { revealText: 'NEW ENTRIES DETECTED IN ORIGIN INDEX.' },
    },
    briefContent: `Automated scan complete.
Target directory: classified

Entry count: 3 new items
Entry type: dossier fragments
Access level: ████████

[DECODE TO REVEAL FULL PATH]`,
  },
  {
    id: 'INT-0031',
    type: 'hook',
    headline: 'DOSSIER FRAGMENT LOCATED.',
    subline: 'Origin section: partial.',
    meta: { channel: 'archive scan' },
    tag: 'ALERT',
    hook: {
      kind: 'dossier_key',
      hint: 'open origin',
      payload: { dossierId: 'origin', anchor: 'access' },
    },
    briefContent: `Fragment type: briefing document
Associated project: Origin
Section: Access protocols

Document may contain additional context.
Recommend: open origin dossier`,
  },
  {
    id: 'INT-0032',
    type: 'hook',
    headline: 'CLEARANCE REVIEW INITIATED.',
    meta: { channel: 'HR security', confidence: 0.95 },
    hook: {
      kind: 'unlock_trigger',
      hint: 'acknowledge',
      payload: { unlockKey: 'CLEARANCE_IV' },
      rewardKey: 'CLEARANCE_IV',
    },
    briefContent: `Operator status: under review
Current level: III
Pending level: IV

Acknowledgment required to proceed.
Review initiated by: system (automated)

[ACKNOWLEDGE TO COMPLETE REVIEW]`,
  },
  {
    id: 'INT-0033',
    type: 'hook',
    headline: 'SIGNAL DETECTED: 7749.',
    meta: { channel: 'field signal' },
    hook: {
      kind: 'baia_seed',
      hint: 'use in baia',
      payload: { seed: 7749 },
    },
    briefContent: `Signal origin: external
Frequency: non-standard
Pattern: repeating sequence

Seed value: 7749
Compatible with: Baia interface

May reveal additional patterns.`,
  },
  {
    id: 'INT-0034',
    type: 'hook',
    headline: 'COMMAND REGISTRY UPDATED.',
    meta: { channel: 'system' },
    tag: 'UPDATE',
    hook: {
      kind: 'terminal_hint',
      hint: 'intercepts',
      payload: { command: 'intercepts' },
      rewardKey: 'UNLOCK_CMD_INTERCEPTS',
    },
    briefContent: `New command available: intercepts
Function: list recent intercepts
Access: terminal

Type 'intercepts' to view recent drops.`,
  },
  {
    id: 'INT-0035',
    type: 'hook',
    headline: 'WALLPAPER LAYER DETECTED.',
    subline: 'Blueprint intensity can be adjusted.',
    meta: { channel: 'display config' },
    hook: {
      kind: 'unlock_trigger',
      hint: 'activate',
      payload: { unlockKey: 'WALLPAPER_LAYER_2' },
      rewardKey: 'WALLPAPER_LAYER_2',
    },
    briefContent: `Display configuration: custom layer available
Layer type: blueprint enhancement
Effect: increased detail visibility

Activation will modify wallpaper rendering.

[ACTIVATE TO ENABLE LAYER]`,
  },
  {
    id: 'INT-0036',
    type: 'hook',
    headline: 'COD3X ENTRY FLAGGED FOR REVIEW.',
    meta: { channel: 'archive' },
    hook: {
      kind: 'dossier_key',
      hint: 'open cod3x',
      payload: { dossierId: 'cod3x' },
    },
    briefContent: `Flagged entry: Cod3x project dossier
Reason: recent updates detected
Priority: standard

Additional context may be available.
Recommend: review dossier contents`,
  },
  {
    id: 'INT-0037',
    type: 'hook',
    headline: 'HIDDEN ████████ FOUND IN MANIFEST.',
    meta: { channel: 'file scan', confidence: 0.88 },
    hook: {
      kind: 'reveal',
      hint: 'decode',
      payload: { revealText: 'HIDDEN ENDPOINT FOUND IN MANIFEST.' },
    },
    briefContent: `Manifest scan complete.
Anomalies detected: 1

Type: concealed entry
Location: network configuration
Purpose: ████████

[DECODE TO REVEAL DETAILS]`,
  },
  {
    id: 'INT-0038',
    type: 'hook',
    headline: 'SEED FRAGMENT: 2847.',
    meta: { channel: 'signal intercept' },
    hook: {
      kind: 'baia_seed',
      hint: 'use in baia',
      payload: { seed: 2847 },
    },
    briefContent: `Fragment source: encrypted channel
Partial decode successful

Numeric value: 2847
Application: Baia seed input

Fragment may unlock additional patterns.`,
  },
  {
    id: 'INT-0039',
    type: 'hook',
    headline: 'GLIA NETWORK STATUS UPDATED.',
    meta: { channel: 'network' },
    tag: 'UPDATE',
    hook: {
      kind: 'dossier_key',
      hint: 'open glia',
      payload: { dossierId: 'glia' },
    },
    briefContent: `Network: Glia
Status change: active nodes increased
Change type: organic

Dossier may contain additional context.
Recommend: review glia entry`,
  },
  {
    id: 'INT-0040',
    type: 'hook',
    headline: 'MEDICA REFERENCE DETECTED.',
    subline: 'Cross-reference available.',
    meta: { channel: 'archive' },
    hook: {
      kind: 'dossier_key',
      hint: 'open medica',
      payload: { dossierId: 'medica' },
    },
    briefContent: `Cross-reference detected in:
- Network logs
- Access records
- Project timeline

Source: Medica project
Details available in dossier.`,
  },

  // ============================================================================
  // MARKET FEED (~Realm Economy integration)
  // ============================================================================
  {
    id: 'MKT-0001',
    type: 'vibe',
    headline: 'NEW LISTING VERIFIED.',
    subline: 'Asset proof anchored to chain.',
    meta: { channel: 'exchange', confidence: 0.98 },
    tag: 'UPDATE',
    briefContent: `Listing verification complete.
Asset type: Fabricated Geometry
Trust tier: Silver
Proof bundle: 3 gates passed

Seller venue: LOCAL DESK
Price: 240 credits
Collateral locked: 48 credits`,
  },
  {
    id: 'MKT-0002',
    type: 'vibe',
    headline: 'LEASE CONTRACT ANCHORED.',
    meta: { channel: 'exchange' },
    briefContent: `Contract type: Agent Capacity Lease
Duration: 7 cycles
Rate: 12 credits/cycle

Lessor trust: Gold
Lessee trust: Silver
Collateral: 84 credits locked`,
  },
  {
    id: 'MKT-0003',
    type: 'vibe',
    headline: 'POOL DEPTH INCREASED.',
    subline: 'Liquidity threshold reached.',
    meta: { channel: 'exchange', confidence: 0.94 },
    briefContent: `Pool: FAB-CREDIT
Previous depth: 1,200 credits
New depth: 1,847 credits
Change: +54%

Participants: 12 venues
Average trust tier: Silver`,
  },
  {
    id: 'MKT-0004',
    type: 'vibe',
    headline: 'GATE PASS RATE +3.2%.',
    meta: { channel: 'quality metrics' },
    tag: 'UPDATE',
    briefContent: `Weekly gate metrics summary:
Pass rate: 87.3% → 90.5%
Average gates per asset: 4.2
Most common failure: geometry_realism

Top performing venue: SILVER FORGE
Improvement driven by: material fidelity`,
  },
  {
    id: 'MKT-0005',
    type: 'vibe',
    headline: 'VENUE REPUTATION UPGRADED.',
    meta: { channel: 'trust registry' },
    tag: 'NOTE',
    briefContent: `Venue: OBSIDIAN WORKS
Previous tier: Bronze
New tier: Silver

Qualification metrics:
- 50+ successful trades
- <2% dispute rate
- 30-day uptime: 99.4%`,
  },
  {
    id: 'MKT-0006',
    type: 'vibe',
    headline: 'COLLATERAL COOLDOWN COMPLETE.',
    meta: { channel: 'vault' },
    briefContent: `Operator vault update:
Released: 120 credits
Cooldown period: 48 hours (completed)

Available balance: 340 credits
Locked in active trades: 85 credits
Total vault: 425 credits`,
  },
];

export function getInterceptById(id: string): Intercept | undefined {
  return intercepts.find((i) => i.id === id);
}
