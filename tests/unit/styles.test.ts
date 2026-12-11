import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Preact 11 nie dopisuje „px” do liczb w stylach inline: `fontSize: 28` przeglądarka odrzuca.
const DIM = /\b(width|height|minHeight|maxHeight|minWidth|maxWidth|margin\w*|padding\w*|fontSize|gap|borderRadius|top|left|right|bottom|letterSpacing|flexBasis):\s*-?[1-9][\d.]*\s*(,|\}|$)/m

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []
  })
}

describe('style inline', () => {
  it('wymiary mają jednostki', () => {
    const bad: string[] = []
    for (const f of files('src')) {
      for (const m of readFileSync(f, 'utf8').matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
        if (DIM.test(m[1])) bad.push(`${f}: ${m[1].trim().slice(0, 60)}`)
      }
    }
    expect(bad).toEqual([])
  })
})
