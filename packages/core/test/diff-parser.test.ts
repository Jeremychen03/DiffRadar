import { describe, expect, it } from 'vitest'
import { classifyFileCategory, detectLanguage, parseUnifiedDiff } from '../src/diff-parser.js'

describe('parseUnifiedDiff', () => {
  it('parses additions, deletions, line numbers, and categories accurately', () => {
    const raw = `diff --git a/src/utils/math.ts b/src/utils/math.ts
index 111..222 100644
--- a/src/utils/math.ts
+++ b/src/utils/math.ts
@@ -1,4 +1,5 @@ export function sum
 export function sum(a: number, b: number) {
-  return a + b
+  const total = a + b
+  return total
 }
`
    const files = parseUnifiedDiff(raw)
    expect(files).toHaveLength(1)

    const file = files[0]!
    expect(file.path).toBe('src/utils/math.ts')
    expect(file.status).toBe('modified')
    expect(file.language).toBe('typescript')
    expect(file.category).toBe('core')
    expect(file.additions).toBe(2)
    expect(file.deletions).toBe(1)
    expect(file.hunks).toHaveLength(1)
    expect(file.hunks[0]?.sectionHeading).toBe('export function sum')

    const addedLines = file.hunks[0]!.lines.filter((l) => l.type === 'add')
    expect(addedLines.map((l) => l.newLine)).toEqual([2, 3])
  })

  it('handles added, deleted, renamed, and binary files', () => {
    const raw = `diff --git a/old/name.vue b/src/components/NewName.vue
similarity index 90%
rename from old/name.vue
rename to src/components/NewName.vue
--- a/old/name.vue
+++ b/src/components/NewName.vue
@@ -1,2 +1,2 @@
-<template><div /></template>
+<template><section /></template>
diff --git a/assets/logo.png b/assets/logo.png
new file mode 100644
Binary files /dev/null and b/assets/logo.png differ
diff --git a/legacy.js b/legacy.js
deleted file mode 100644
--- a/legacy.js
+++ /dev/null
@@ -1 +0,0 @@
-export const legacy = true
`
    const files = parseUnifiedDiff(raw)
    expect(files).toHaveLength(3)
    expect(files[0]?.status).toBe('renamed')
    expect(files[0]?.oldPath).toBe('old/name.vue')
    expect(files[0]?.path).toBe('src/components/NewName.vue')
    expect(files[0]?.category).toBe('ui')
    expect(files[1]?.isBinary).toBe(true)
    expect(files[1]?.status).toBe('added')
    expect(files[2]?.status).toBe('deleted')
  })

  it('classifies languages and categories across common stacks', () => {
    expect(detectLanguage('Dockerfile.prod')).toBe('dockerfile')
    expect(detectLanguage('src/App.vue')).toBe('vue')
    expect(classifyFileCategory('tests/auth.spec.ts')).toBe('test')
    expect(classifyFileCategory('src/api/users.ts')).toBe('api')
    expect(classifyFileCategory('src/api/changelog.ts')).toBe('api')
    expect(classifyFileCategory('src/views/ChangelogView.vue')).toBe('ui')
    expect(classifyFileCategory('.github/workflows/ci.yml')).toBe('config')
    expect(classifyFileCategory('README.md')).toBe('docs')
    expect(classifyFileCategory('CHANGELOG.md')).toBe('docs')
  })
})
