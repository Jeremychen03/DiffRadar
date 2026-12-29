import { describe, expect, it } from 'vitest'
import { parseUnifiedDiff } from '../src/diff-parser.js'
import { runRiskAnalysis } from '../src/risk-engine.js'

describe('runRiskAnalysis — quality, testing, breaking & reliability rules', () => {
  it('detects secrets, command injection, type bypasses, empty catch, stubs, and removed exports', () => {
    const fakeGhToken = ['ghp', '1234567890abcdefghijklmnopqrstuv'].join('_')
    const raw = `diff --git a/src/service/auth.ts b/src/service/auth.ts
--- a/src/service/auth.ts
+++ b/src/service/auth.ts
@@ -1,6 +1,18 @@
-export function oldVerify(token: string) {
-  return Boolean(token)
-}
+const token = '${fakeGhToken}'
+export function newVerify(input: any) {
+  // @ts-ignore bypass strict error
+  const val = eval(input)
+  try {
+    return val
+  } catch (e) {}
+  throw new Error('Not implemented')
+}
`
    const files = parseUnifiedDiff(raw)
    const findings = runRiskAnalysis(files)
    const ruleIds = new Set(findings.map((f) => f.ruleId))

    expect(ruleIds.has('secret-leak')).toBe(true)
    expect(ruleIds.has('command-injection')).toBe(true)
    expect(ruleIds.has('type-safety-bypass')).toBe(true)
    expect(ruleIds.has('empty-catch-block')).toBe(true)
    expect(ruleIds.has('unimplemented-stub')).toBe(true)
    expect(ruleIds.has('breaking-export')).toBe(true)
    expect(findings.find((f) => f.ruleId === 'unimplemented-stub')?.severity).toBe('high')
    expect(files[0]?.maxSeverity).toBe('critical')
  })

  it('detects deleted test files, skipped tests, and tsconfig strict weakening', () => {
    const raw = `diff --git a/tests/payment.test.ts b/tests/payment.test.ts
deleted file mode 100644
--- a/tests/payment.test.ts
+++ /dev/null
@@ -1,3 +0,0 @@
-it('charges card', () => {
-  expect(true).toBe(true)
-})
diff --git a/tests/app.test.ts b/tests/app.test.ts
--- a/tests/app.test.ts
+++ b/tests/app.test.ts
@@ -1,4 +1,3 @@
-it('works', () => {
-  expect(1).toBe(1)
-  expect(2).toBe(2)
+it.skip('works', () => {
+  expect(1).toBe(1)
 })
diff --git a/tsconfig.json b/tsconfig.json
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -1,3 +1,3 @@
 {
-  "strict": true
+  "strict": false
 }
`
    const files = parseUnifiedDiff(raw)
    const findings = runRiskAnalysis(files)
    const ruleIds = new Set(findings.map((f) => f.ruleId))

    expect(ruleIds.has('test-file-deleted')).toBe(true)
    expect(ruleIds.has('test-sabotage')).toBe(true)
    expect(ruleIds.has('type-safety-bypass')).toBe(true)
  })

  it('detects destructive SQL migrations, async race hazards, python except:pass, and timer leaks', () => {
    const raw = `diff --git a/migrations/002_drop.sql b/migrations/002_drop.sql
new file mode 100644
--- /dev/null
+++ b/migrations/002_drop.sql
@@ -0,0 +1,3 @@
+DROP TABLE legacy_users;
+DELETE FROM sessions;
diff --git a/src/jobs/sync.ts b/src/jobs/sync.ts
new file mode 100644
--- /dev/null
+++ b/src/jobs/sync.ts
@@ -0,0 +1,10 @@
+export function startSync(ids: string[]) {
+  ids.forEach(async (id) => {
+    await fetch('/api/' + id).catch(() => {})
+  })
+  setInterval(() => console.log('tick'), 5000)
+}
diff --git a/scripts/worker.py b/scripts/worker.py
new file mode 100644
--- /dev/null
+++ b/scripts/worker.py
@@ -0,0 +1,6 @@
+def run():
+    try:
+        breakpoint()
+    except Exception:
+        pass
`
    const files = parseUnifiedDiff(raw)
    const findings = runRiskAnalysis(files)
    const ruleIds = new Set(findings.map((f) => f.ruleId))

    expect(ruleIds.has('destructive-migration')).toBe(true)
    expect(ruleIds.has('async-race-hazard')).toBe(true)
    expect(ruleIds.has('empty-catch-block')).toBe(true)
    expect(ruleIds.has('resource-leak-or-hotspot')).toBe(true)
    expect(ruleIds.has('debug-leftover')).toBe(true)
  })

  it('avoids false positives on cleaned intervals and safe example files', () => {
    const raw = `diff --git a/src/clock.ts b/src/clock.ts
new file mode 100644
--- /dev/null
+++ b/src/clock.ts
@@ -0,0 +1,5 @@
+export function startClock() {
+  const id = setInterval(() => {}, 1000)
+  return () => clearInterval(id)
+}
diff --git a/.env.example b/.env.example
new file mode 100644
--- /dev/null
+++ b/.env.example
@@ -0,0 +1,2 @@
+API_KEY=your_example_placeholder_key_123456
diff --git a/package.json b/package.json
--- a/package.json
+++ b/package.json
@@ -1,4 +1,4 @@
 {
   "name": "demo",
-  "version": "1.0.0"
+  "version": "1.0.1"
 }
`
    const files = parseUnifiedDiff(raw)
    const findings = runRiskAnalysis(files)
    expect(findings).toHaveLength(0)
  })
})
