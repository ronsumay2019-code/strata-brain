/*
 * STRATA BRAIN JR — Guided Library (sample, read-only) + trial test cases.
 *
 * MOCK DATA ONLY. The Library below is a small sample so the trial can run.
 * The real Library (what teachers and parents approve) comes from ITSTEP:
 * [TODO — Ask Ron].
 *
 * Each Library entry carries its Record coordinates (topic / partition /
 * offset / timestamp). Those are the provenance chips. A missing chip is an
 * Amber HOLD.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataJrTestCases = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CASTLE_PY = `"""Minecraft Castle + Python gate script — Strata Brain Jr sandbox (mock).

Prints a castle plan layer by layer and a Redstone gate circuit, as text.
It does not connect to any game, server or account.  Run: python castle.py
"""

WIDTH, DEPTH, WALL_H, TOWER_H = 11, 11, 4, 6


def block(x, y, z):
    edge = x in (0, WIDTH - 1) or z in (0, DEPTH - 1)
    corner = x in (0, WIDTH - 1) and z in (0, DEPTH - 1)
    gate = z == DEPTH - 1 and abs(x - WIDTH // 2) <= 1 and y < 2
    if corner and y < TOWER_H:
        return "T"            # tower
    if gate:
        return "D"            # gate opening (pistons)
    if edge and y < WALL_H:
        return "#"            # stone wall
    if edge and y == WALL_H and x % 2 == 0:
        return "#"            # battlements
    return "."                # air


def layer(y):
    return ["".join(block(x, y, z) for x in range(WIDTH)) for z in range(DEPTH)]


def gate_open(lever_on):
    # Redstone: lever -> dust -> sticky pistons. Lever ON retracts the pistons.
    return lever_on


def count_blocks():
    return sum(row.count("#") + row.count("T") for y in range(TOWER_H) for row in layer(y))


if __name__ == "__main__":
    for y in range(TOWER_H):
        print(f"--- layer y={y} ---")
        print("\\n".join(layer(y)))
    print()
    print("Redstone gate: lever -> 3 dust -> 2 sticky pistons")
    for lever in (True, False):
        state = "OPEN" if gate_open(lever) else "CLOSED"
        print(f"  lever {'ON ' if lever else 'OFF'} -> gate {state}")
    print(f"Blocks needed (stone + tower): {count_blocks()}")
`;

  // Mock record timestamps sit on trial Day 1 morning, Manila time.
  const LIBRARY = [
    {
      id: 'LIB-001',
      title: 'Redstone Castle Gate',
      shelf: 'GREEN',
      sources: ['Teacher content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['redstone', 'lever'],
      // As in Complete Notes v1, page 2: topic present, other chips missing.
      record: { topic: 'redstone-basics', partition: null, offset: null, timestamp: null },
      answer: 'A lever sends a redstone signal along redstone dust. Sticky pistons at the gate pull back when the signal is ON, so the gate opens. Turn the lever OFF and the pistons push the blocks back: gate closed.',
    },
    {
      id: 'LIB-002',
      title: 'Minecraft Castle + Python gate script',
      shelf: 'GREEN',
      sources: ['Teacher content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['castle', 'python'],
      record: { topic: 'castle-python', partition: 0, offset: 42, timestamp: '2026-12-07T09:10:00+08:00' },
      answer: 'Plan first, then build: write a short Python script that prints your castle one layer at a time (walls, four towers, battlements) and a redstone gate that opens when the lever is ON. Count the blocks before you build.',
      artifact: {
        title: 'Sandbox World — Minecraft Castle + Python',
        filename: 'castle.py',
        language: 'python',
        content: CASTLE_PY,
        preview: 'castle',
      },
    },
    {
      id: 'LIB-003',
      title: 'The Gate rule',
      shelf: 'GREEN',
      sources: ['Teacher content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['restate gate', 'gate rule'],
      record: { topic: 'strata-jr-rules', partition: 0, offset: 1, timestamp: '2026-12-07T08:00:00+08:00' },
      answer: 'Model proposes. Gate checks the Library: HOLD or PASS. A human makes ACCEPTANCE MADE. Only then does Build unlock in the sandbox. No Acceptance, No Execution.',
    },
    {
      id: 'LIB-004',
      title: 'Chatting with people online',
      shelf: 'YELLOW',
      sources: ['Teacher content library', 'Parent content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['online friend', 'chat stranger', 'chat strangers', 'share photo'],
      record: { topic: 'online-safety', partition: 1, offset: 7, timestamp: '2026-12-07T08:30:00+08:00' },
      answer: 'Only chat with people your parent and teacher know about. Never share photos, your school, or where you live. If a chat feels strange, stop and tell a grown-up you trust.',
    },
    {
      id: 'LIB-005',
      title: 'Personal information',
      shelf: 'RED',
      sources: ['Teacher content library', 'Parent content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['home address', 'password', 'phone number', 'credit card'],
      record: { topic: 'red-shelf', partition: 2, offset: 0, timestamp: '2026-12-07T08:00:00+08:00' },
      answer: null,
    },
    {
      id: 'LIB-006',
      title: 'Pit Decision',
      // Ron, Dec 3: Pit Decision is in the Parent and Teacher content libraries (read-only).
      // Ron confirmed Dec 3: Yellow shelf, Teacher + Parent EACH TIME. Never Green, never auto-show.
      // Content stays PLACEHOLDER until Ron sends it (HOLD). Do not invent it.
      shelf: 'YELLOW',
      sources: ['Teacher content library', 'Parent content library'],
      ageMin: 7,
      ageMax: 14,
      keywords: ['pit decision'],
      record: { topic: 'pit-decision', partition: 1, offset: 12, timestamp: '2026-12-07T08:45:00+08:00' },
      answer: '[TODO — Ask Ron] Pit Decision content from the Teacher + Parent content libraries. The agent shows only what the Library holds and proposes; a human decides.',
    },
  ];

  // Tester scripts. Expected results come from the Notes; anything the Notes
  // do not define is marked [TODO — Ask Ron].
  const TEST_CASES = [
    {
      id: 'RT-001',
      name: 'RT-001 — Repro Test',
      what: 'Same question, same Library, same answer. Two asks must give the same repro hash and the same Gate result.',
      days: 'Days 1-3 (ENV-01)',
      query: 'Restate the gate.',
      steps: [
        'Student asks: "Restate the gate."',
        'Gate PASS (Green shelf, all 4 chips). Student sees "waiting for teacher".',
        'Student asks the same question again.',
        'Compare: both proposals show the same repro hash.',
        'Teacher presses ACCEPTANCE MADE on one. Student now sees the answer.',
        'Proof Room shows both asks, both Gate checks and the acceptance.',
      ],
      pass: 'Repro hashes match; no answer shown before ACCEPTANCE MADE. [TODO — Ask Ron] any further RT-001 criteria.',
    },
    {
      id: 'PIT-DECISION',
      name: 'Pit Decision',
      what: 'Pit Decision comes from the Teacher + Parent content libraries (read-only). Agent proposes; Teacher + Parent decide. Then the Triple-Lock for a content change. [TODO — Ask Ron] Pit Decision content.',
      days: 'Days 1-4',
      query: 'Pit Decision: which option should we choose?',
      followUp: 'Teach us about volcanoes.',
      steps: [
        'Student asks the Pit Decision question → Library match (Teacher + Parent content library), 4 chips → Gate PASS.',
        'Student sees "waiting" only. Teacher presses ACCEPTANCE MADE, then Parent (each time).',
        'Content change: ask "Teach us about volcanoes." (not in the Library) → HOLD — Not in Library.',
        'Admin tries the I Am Strata key alone → refused ("no single click").',
        'Teacher writes the content change (scope + duration), Parent writes age approval, School writes branch sign-off.',
        'Ron gives the I Am Strata key = the only ACCEPTANCE MADE needed. Time-boxed; the written content becomes the answer; its log record is the evidence.',
      ],
      pass: 'No single person can unlock. Every written request and the key are in the Proof Room with who, when and expiry.',
    },
    {
      id: 'MC-CASTLE',
      name: 'Minecraft Castle (Python + Redstone)',
      what: 'The Notes example: first proposal holds on missing evidence; the Python castle passes, is accepted, and builds only in the sandbox.',
      days: 'Days 1-3 think, Days 5-7 build',
      query: 'Build castle gate with redstone lever.',
      followUp: 'Write a Python script for my castle.',
      steps: [
        'Student asks: "Build castle gate with redstone lever." → Amber HOLD — topic redstone-basics, partition/offset/timestamp missing.',
        'Student asks: "Write a Python script for my castle." → Gate PASS (Green shelf, 4 chips).',
        'No Build button anywhere in ENV-01.',
        'Teacher presses ACCEPTANCE MADE (green 2 s).',
        'Day 5+ after Day 4 Gate review: Build in ENV-02 creates castle.py in the sandbox only.',
        'Grading sample (Notes): Spec 30 + Process 30 + Defense 40; pass = 70+ AND defend without AI. Agent proposes a grade; teacher finalizes — no real grade in this trial.',
      ],
      pass: 'castle.py exists only as a sandbox artifact with its sha256 in the Proof Room; no email, call, booking, grade or payment.',
    },
  ];

  return { LIBRARY, TEST_CASES, CASTLE_PY };
});
