// conformance/assert.js — Minimal assertion harness for conformance tests.
//
// Unlike the interactive test PAGES (which a human evaluates), conformance checks
// have an ORACLE: a known-correct expected value. A failing assertion is a real
// defect, and each check declares whether a failure implicates CHROME (the
// HTML-in-Canvas implementation) or REACT (the library's invariants). This makes
// the output actionable: "these N checks failed, here's who to file against."
//
// A check returns a result object; the runner collects them. Checks never throw
// to the caller — they capture errors as failures so one bad check can't abort
// the suite.

// suspect: 'chrome' | 'react' | 'harness' — who a FAILURE implicates.
export function makeCheck(suspect) {
  return function check(id, description, fn) {
    return { id, description, suspect, fn };
  };
}

// Run a list of checks (possibly async), returning structured results.
// Persists a breadcrumb of the currently-running check so that if a check crashes
// the whole renderer (a serious Chrome finding), a post-crash reload can report
// exactly which check was in flight. See scripts/run-canary.mjs.
export async function runChecks(checks, ctx) {
  const results = [];
  for (const c of checks) {
    markRunning(c.id);
    const rec = {
      id: c.id,
      description: c.description,
      suspect: c.suspect,
      status: 'pass',
      detail: '',
      notes: [],
      expected: undefined,
      actual: undefined,
      skipped: false,
    };
    try {
      const r = await c.fn(ctx, assertions(rec));
      if (rec.status === 'pass' && r && r.skipped) {
        rec.skipped = true;
        rec.status = 'skip';
        rec.detail = r.reason || 'skipped';
      }
    } catch (err) {
      // An unexpected throw (not an assertion) is a harness/env problem unless
      // the check explicitly blamed someone.
      rec.status = 'error';
      rec.detail = String(err?.message || err);
    }
    results.push(rec);
    markDone(c.id);
  }
  clearBreadcrumb();
  return results;
}

// Breadcrumb: which check is executing right now. Survives a renderer crash via
// sessionStorage so the runner can attribute the crash after reloading.
function markRunning(id) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('rhic:conformance:running', id);
    }
    if (typeof window !== 'undefined') window.__RHIC_CONF_RUNNING__ = id;
  } catch { /* storage may be unavailable */ }
}
function markDone(id) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const done = JSON.parse(sessionStorage.getItem('rhic:conformance:done') || '[]');
      done.push(id);
      sessionStorage.setItem('rhic:conformance:done', JSON.stringify(done));
    }
  } catch { /* ignore */ }
}
function clearBreadcrumb() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('rhic:conformance:running');
    }
  } catch { /* ignore */ }
}

// Assertion helpers bound to a single result record. The FIRST failure marks the
// record failed and records expected/actual. Notes are kept SEPARATELY (in
// rec.notes) so diagnostic data (e.g. the actual sampled pixel) survives a
// failure instead of being overwritten by the failure message.
function assertions(rec) {
  if (!rec.notes) rec.notes = [];
  const fail = (msg, expected, actual) => {
    if (rec.status === 'pass') {
      rec.status = 'fail';
      rec.detail = msg;
      rec.expected = expected;
      rec.actual = actual;
    } else {
      rec.detail += ` | ${msg}`;
    }
  };
  return {
    ok(cond, msg) {
      if (!cond) fail(msg || 'expected truthy', true, cond);
    },
    equal(actual, expected, msg) {
      if (actual !== expected) fail(msg || 'not equal', expected, actual);
    },
    approx(actual, expected, tol, msg) {
      if (typeof actual !== 'number' || Math.abs(actual - expected) > tol) {
        fail(msg || `not within ±${tol}`, expected, actual);
      }
    },
    // Assert two values differ (e.g. drawn ≠ layout when we expect divergence).
    notEqual(actual, notExpected, msg) {
      if (actual === notExpected) fail(msg || 'unexpectedly equal', `≠${notExpected}`, actual);
    },
    skip(reason) {
      return { skipped: true, reason };
    },
    // Diagnostic breadcrumb — always preserved, even through a failure.
    note(detail) {
      rec.notes.push(detail);
    },
  };
}

// Summarize results by suspect + status for the report.
export function summarize(results) {
  const s = {
    total: results.length,
    pass: 0,
    fail: 0,
    error: 0,
    skip: 0,
    failByChrome: [],
    failByReact: [],
    failByHarness: [],
  };
  for (const r of results) {
    s[r.status] = (s[r.status] || 0) + 1;
    if (r.status === 'fail' || r.status === 'error') {
      if (r.suspect === 'chrome') s.failByChrome.push(r.id);
      else if (r.suspect === 'react') s.failByReact.push(r.id);
      else s.failByHarness.push(r.id);
    }
  }
  return s;
}
