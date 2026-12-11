// Buduje src/data/*.json z data-src/: łączy słowa, tłumaczenia i zdania,
// dopisuje pinyin do każdego słowa w zdaniach i zapisuje listę znaków do czcionki.
//
// Pinyin słowa w zdaniu:
//  1. słowo docelowe przykładu → pinyin z listy HSK (pewny),
//  2. słowo z listy z jednym czytaniem → pinyin z listy,
//  3. reszta → pinyin-pro (z pełnym słownikiem) w kontekście zdania,
//  4. poprawki ręczne z data-src/pinyin_fixes.json (klucz „ref#indeks”).
// Wieloznaczne znaki (得, 地, 还, 长…) trafiają do data-src/pinyin_review.json do sprawdzenia.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pinyin, addDict } from 'pinyin-pro'
import completeDict from '@pinyin-pro/data/complete'

addDict(completeDict)

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = (f) => join(root, 'data-src', f)
const read = (f) => JSON.parse(readFileSync(src(f), 'utf8'))
const out = join(root, 'src', 'data')
mkdirSync(out, { recursive: true })

const PUNCT = /^[，。？！、：；“”‘’（）《》…,.?!:;'"()\s—]+$/
const HAN = /\p{Script=Han}/u
const POLY = new Set('得地着了还长只会过行重好都为觉少大种教难数差处当应空干便相调乐发中要看正分场量结背假朝传角系难'.split(''))

const base = read('words_base.json')
const gen = [1, 2, 3, 4, 5].flatMap((i) => read(`out_${i}.json`))
const genById = new Map(gen.map((g) => [g.id, g]))
const fixes = existsSync(src('pinyin_fixes.json')) ? read('pinyin_fixes.json') : {}

/** Pinyin do zdań: bez spacji i łączników; przy wariantach (shéi/shuí) pierwszy. */
const clean = (p) => p.split('/')[0].replace(/[\s-]+/g, '')

/** hanzi → zbiór czytań z listy */
const readings = new Map()
for (const w of base) {
  const set = readings.get(w.hanzi) ?? new Set()
  set.add(clean(w.pinyin).toLowerCase())
  readings.set(w.hanzi, set)
}
const vocab = [...readings.keys()].sort((a, b) => b.length - a.length)
const maxLen = Math.max(...vocab.map((v) => v.length))
const vocabSet = new Set(vocab)

const review = []

/** Pinyin dla tablicy słów. `target` = indeks słowa docelowego z pewnym pinyinem. */
function tokenPinyin(tokens, ref, target) {
  const sentence = tokens.join('')
  const chars = pinyin(sentence, { type: 'array', toneSandhi: false })
  const out = []
  let pos = 0
  tokens.forEach((tok, i) => {
    const len = [...tok].length
    const auto = chars.slice(pos, pos + len).join('')
    pos += len
    if (PUNCT.test(tok) || !HAN.test(tok)) {
      out.push('')
      return
    }
    const key = `${ref}#${i}`
    if (fixes[key]) {
      out.push(fixes[key])
      return
    }
    if (target && i === target.index) {
      out.push(target.pinyin)
      return
    }
    const r = readings.get(tok)
    if (r && r.size === 1) {
      const [only] = r
      // nazwy własne z wielkiej litery zostają jak w liście
      const orig = base.find((w) => w.hanzi === tok)
      out.push(orig && /^[A-ZĀÁǍÀĒÉĚÈŌÓǑÒ]/.test(orig.pinyin) ? clean(orig.pinyin) : only)
      return
    }
    out.push(auto)
    if ((r && r.size > 1) || (len === 1 && POLY.has(tok))) {
      review.push({ key, sentence, token: tok, index: i, guess: auto, options: r ? [...r] : undefined })
    }
  })
  return out
}

/** Dzieli tekst na słowa: najdłuższe dopasowanie do listy HSK, reszta znak po znaku. */
function segment(text) {
  const chars = [...text]
  const toks = []
  let i = 0
  while (i < chars.length) {
    let hit = null
    for (let L = Math.min(maxLen, chars.length - i); L >= 2; L--) {
      const s = chars.slice(i, i + L).join('')
      if (vocabSet.has(s)) {
        hit = s
        break
      }
    }
    if (hit) {
      toks.push(hit)
      i += [...hit].length
    } else {
      // ciąg znaków nie-chińskich (liczby, łacina) trzymamy razem
      if (!HAN.test(chars[i]) && !PUNCT.test(chars[i])) {
        let j = i
        while (j < chars.length && !HAN.test(chars[j]) && !PUNCT.test(chars[j])) j++
        toks.push(chars.slice(i, j).join(''))
        i = j
      } else {
        toks.push(chars[i])
        i++
      }
    }
  }
  return toks
}

function seg(text, ref) {
  const t = segment(text.trim())
  return { t, py: tokenPinyin(t, ref) }
}

/* ——— słowa ——— */
const problems = []
const words = base.map((w) => {
  const g = genById.get(w.id)
  if (!g) problems.push(`brak tłumaczenia dla ${w.id} ${w.hanzi}`)
  const item = { id: w.id, h: w.hanzi, p: w.pinyin, pl: g?.pl ?? '', en: w.en, l: w.level, t: w.tier }
  if (g?.ex) {
    const t = g.ex.t
    const index = t.indexOf(w.hanzi)
    if (index < 0) problems.push(`zdanie bez słowa ${w.id} ${w.hanzi}`)
    item.ex = { t, py: tokenPinyin(t, `w${w.id}`, index >= 0 ? { index, pinyin: clean(w.pinyin) } : undefined), pl: g.ex.pl, en: g.ex.en }
  }
  return item
})

/* ——— gramatyka ——— */
const grammar = read('grammar.json').map((g) => ({
  ...g,
  examples: g.examples.map((e, k) => ({ ...e, py: tokenPinyin(e.t, `g-${g.id}-e${k}`) })),
  quiz: g.quiz.map((e, k) => ({ ...e, py: tokenPinyin(e.t, `g-${g.id}-q${k}`) })),
}))

/* ——— zadania egzaminacyjne ——— */
let exam = { match: [], passages: [] }
if (existsSync(src('exam.json'))) {
  const raw = read('exam.json')
  exam = {
    match: raw.match.map((m, k) => ({ a: seg(m.a, `m${k}a`), b: seg(m.b, `m${k}b`), pl: m.pl, en: m.en })),
    passages: raw.passages.map((p, k) => ({
      zh: seg(p.zh, `p${k}`),
      pl: p.pl,
      en: p.en,
      qs: p.qs.map((q, j) => ({
        q: seg(q.q, `p${k}q${j}`),
        opts: q.opts.map((o, n) => seg(o, `p${k}q${j}o${n}`)),
        answer: q.answer,
        pl: q.pl,
        en: q.en,
      })),
    })),
  }
}

const radicals = read('radicals.json')

writeFileSync(join(out, 'words.json'), JSON.stringify(words))
writeFileSync(join(out, 'grammar.json'), JSON.stringify(grammar))
writeFileSync(join(out, 'exam.json'), JSON.stringify(exam))
writeFileSync(join(out, 'radicals.json'), JSON.stringify(radicals))
writeFileSync(src('pinyin_review.json'), JSON.stringify(review, null, 1))

/* ——— znaki do czcionki ——— */
const all = JSON.stringify([words, grammar, exam, radicals])
const chars = new Set([...all].filter((c) => HAN.test(c) || /[　-〿＀-￯⺀-⿟㇀-㇯]/.test(c)))
writeFileSync(join(root, 'data-src', 'chars.txt'), [...chars].join(''))

console.log(`słowa: ${words.length}, z przykładem: ${words.filter((w) => w.ex).length}`)
console.log(`gramatyka: ${grammar.length}, dopasowania: ${exam.match.length}, teksty: ${exam.passages.length}`)
console.log(`znaki w danych: ${chars.size}, do sprawdzenia pinyinu: ${review.length}`)
if (problems.length) {
  console.error('PROBLEMY:\n' + problems.join('\n'))
  process.exit(1)
}
