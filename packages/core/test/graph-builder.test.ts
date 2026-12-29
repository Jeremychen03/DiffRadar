import { describe, expect, it } from 'vitest'
import { parseUnifiedDiff } from '../src/diff-parser.js'
import { buildImpactGraph } from '../src/graph-builder.js'

describe('buildImpactGraph', () => {
  it('links relative imports, test coverage edges, and barrel index modules', () => {
    const raw = `diff --git a/src/auth/token.ts b/src/auth/token.ts
--- a/src/auth/token.ts
+++ b/src/auth/token.ts
@@ -1 +1,2 @@
+import { formatUser } from './session'
 export const verify = () => formatUser()
diff --git a/src/auth/session.ts b/src/auth/session.ts
--- a/src/auth/session.ts
+++ b/src/auth/session.ts
@@ -1 +1,2 @@
+export const formatUser = () => 'ok'
diff --git a/tests/auth/token.test.ts b/tests/auth/token.test.ts
--- a/tests/auth/token.test.ts
+++ b/tests/auth/token.test.ts
@@ -1 +1,2 @@
+import { verify } from '../../src/auth/token'
`
    const files = parseUnifiedDiff(raw)
    const graph = buildImpactGraph(files)

    expect(graph.nodes).toHaveLength(3)
    expect(graph.edges.some((e) => e.source === 'src/auth/token.ts' && e.target === 'src/auth/session.ts')).toBe(true)
    expect(
      graph.edges.some(
        (e) => e.source === 'tests/auth/token.test.ts' && e.target === 'src/auth/token.ts' && e.kind === 'test-covers',
      ),
    ).toBe(true)

    const tokenNode = graph.nodes.find((n) => n.path === 'src/auth/token.ts')
    expect(tokenNode?.inDegree).toBe(1)
    expect(tokenNode?.outDegree).toBe(1)
  })
})
