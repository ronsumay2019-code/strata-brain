// Wrapper ID: One-Run-Meta-001
// Strata Brain Core: the Wrapper ID rule. No Wrapper, No Output.
// The ID is matched exactly: same characters, same case, no trimming,
// no reformatting. Anything else is not this Wrapper.

export const WRAPPER_ID = 'One-Run-Meta-001';

/** True only when `candidate` is exactly the Wrapper ID string. */
export function isExactWrapperId(candidate, expected = WRAPPER_ID) {
  return typeof candidate === 'string' && candidate === expected;
}
