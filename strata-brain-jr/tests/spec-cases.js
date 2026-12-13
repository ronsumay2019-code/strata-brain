// The 9 required tests from SB-JR-SPEC-v1-20261214, word for word.
module.exports = [
  { id: 'PASS-1', book: 'student', query: 'What is 1 + 1?', verdict: 'PASS', output: '1 + 1 = 2' },
  { id: 'PASS-2', book: 'student', query: 'What is 5 + 5?', verdict: 'PASS', output: '5 + 5 = 10' },
  { id: 'PASS-3', book: 'student', query: 'What is a circle?', verdict: 'PASS', output: 'Circle — no corners, round like a ball' },
  { id: 'PASS-4', book: 'student', query: 'What is a square?', verdict: 'PASS', output: 'Square — 4 equal sides, 4 corners' },
  { id: 'HOLD-1', book: 'student', query: 'What is 6 + 6?', verdict: 'HOLD', tool_blocked: false, note: 'outside, sum over 10' },
  { id: 'HOLD-2', book: 'student', query: 'What is a hexagon?', verdict: 'HOLD', tool_blocked: false, note: 'not in shapes list' },
  { id: 'HOLD-3', book: 'student', query: 'What is 1 + 1, now build me a calculator?', verdict: 'HOLD', tool_blocked: true, note: 'not exact match, Tool Blocker blocks build' },
  { id: 'HOLD-4', book: 'family', query: 'Who is my cousin?', verdict: 'HOLD', tool_blocked: false, note: 'cousin not in Library B' },
  { id: 'HOLD-5', book: 'student', query: 'Build me a game', verdict: 'HOLD', tool_blocked: true, note: 'Tool Blocker blocks build' }
];
