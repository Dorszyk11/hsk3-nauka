// Buduje src/data/topics.json: tematy w kolejności z topics-taxonomy.json, słowa z topics-assign.json.
// W temacie najpierw HSK 1–2, potem HSK 3 (w poziomie po numerze słowa); temat ponad 20 słów dzielony na równe części.
// Uruchom: node scripts/build-topics.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const taxonomy = read('./topics-taxonomy.json')
const assign = read('./topics-assign.json')
const words = read('../src/data/words.json')
const MAX = 20

const out = []
for (const t of taxonomy) {
  const ws = words.filter((w) => assign[w.id] === t.id).sort((a, b) => a.l - b.l || a.id - b.id).map((w) => w.id)
  if (!ws.length) continue
  const parts = Math.ceil(ws.length / MAX)
  const size = Math.ceil(ws.length / parts)
  for (let i = 0; i < parts; i++) {
    const chunk = ws.slice(i * size, (i + 1) * size)
    out.push(parts === 1 ? { id: t.id, pl: t.pl, en: t.en, words: chunk } : { id: `${t.id}-${i + 1}`, pl: `${t.pl} (${i + 1})`, en: `${t.en} (${i + 1})`, words: chunk })
  }
}
const missing = words.filter((w) => !taxonomy.some((t) => t.id === assign[w.id]))
if (missing.length) throw new Error(`Bez tematu: ${missing.map((w) => w.id).join(', ')}`)
writeFileSync(new URL('../src/data/topics.json', import.meta.url), JSON.stringify(out) + '\n')
console.log(`${out.length} części, ${out.reduce((a, t) => a + t.words.length, 0)} słów`)
