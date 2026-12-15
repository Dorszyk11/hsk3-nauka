# Lekcje tematyczne i nowe zadania — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nowe słowa w lekcjach według tematów (HSK 1–2 przed HSK 3 w temacie), powtórki jako różne zadania i dwa zadania utrwalające ze słowami z wcześniej, przy tej samej długości lekcji.

**Architecture:** Dane tematów w `src/data/topics.json` (budowane skryptem z listy tematów i przypisań). Czyste funkcje: kolejka i grupy lekcji (`plan.ts`), generatory zadań (`drills.ts`), kolejka lekcji (`session.ts`), liczenie lekcji (`core.ts`). Ekran lekcji wybiera kartę po `step`.

**Tech Stack:** Vite, Preact 11, TypeScript, @preact/signals, ts-fsrs, idb-keyval, Vitest, Playwright (WebKit).

**Spec:** `docs/superpowers/specs/2026-12-15-lekcje-tematyczne-design.md`

## Global Constraints
- Nic nowego w `persist()` ani w SYNC_KEYS; nowe pola tylko w `lesson` i `plan` (lokalne).
- `LESSON_NEW = 5`, `LESSON_REVIEWS = 6`, `REVIEW_LESSON = 15`, część tematu ≤ 20 słów.
- Zadania utrwalające: 2 przy pełnej lekcji, `2 + (5 − nowe)` przy krótszej, 0 w lekcji samych powtórek.
- Zdanie w zadaniu: każde słowo to cel, słowo z kartą albo HSK 1–2; ułóż zdanie 4–10 wyrazów.
- Stary zapis lekcji (bez `topic`, bez nowych kroków) wznawia się bez błędu.
- Teksty po polsku, style inline z jednostkami (Preact 11).

## Review Focus
1. Lekcja kończąca temat (1–2 nowe słowa) i liczba lekcji na „Dziś”, w plakietce i w przypomnieniu: te same liczby.
2. Mało poznanych słów (nowy użytkownik, 0–4 karty): brak par / zdań nie może wywrócić lekcji ani zostawić pustego zadania.
3. Zadanie utrwalające po złej odpowiedzi wraca, nie zmienia FSRS, cofnięcie wraca do niego.
4. Wznowienie lekcji z nowymi krokami po przeładowaniu: te same zadania, ten sam pasek.
5. Słowa z homografami / bez tonów / z 儿: pinyin z 4 różnymi opcjami albo inne zadanie.

---

### Task 1: Tematy i kolejność nowych słów
**Files:** Create `scripts/build-topics.mjs`, `scripts/topics-assign.json`, `src/data/topics.json`, `src/lib/topics.ts`, `tests/unit/topics.test.ts`. Modify `src/lib/plan.ts`, `src/lib/types.ts`, `tests/unit/plan.test.ts`.

**Interfaces — Produces:**
- `interface Topic { id: string; pl: string; en: string; words: number[] }` (types.ts)
- `TOPICS: Topic[]`, `TOPIC_OF: Map<number, Topic>`, `TOPIC_ORDER: number[]` (topics.ts)
- `newQueue(words, cards, triage, prio, order?: number[]): number[]` — z `order`: prio, potem słowa w kolejności `order` (HSK 1–2 tylko z triage 'u'), potem słowa spoza `order`.
- `lessonGroups(queue: number[], limit: number, groupOf: (id: number) => string, size = 5): number[][]` — kolejne słowa tej samej grupy, do `size`, razem do `limit`.

- [ ] Testy topics: każde słowo dokładnie raz, części ≤ 20, w części poziom nie maleje, kolejność 48 tematów jak w taxonomy.
- [ ] Testy plan: kolejność wg `order`; prio pierwsze; nieprzejrzane HSK 1–2 pominięte; z kartą pominięte; `lessonGroups` tnie na granicy grupy, do 5, do limitu.
- [ ] Uruchom → FAIL. Implementacja. Uruchom → PASS. Commit.

### Task 2: Lekcja z tematem i liczenie lekcji
**Files:** Modify `src/lib/core.ts`, `src/lib/actions.ts`, `src/lib/types.ts`, `src/sw.ts`, `src/screens/Study.tsx`, `src/screens/Today.tsx`, `src/styles.css`, tests `core.test.ts`, `store.test.ts`.

**Interfaces:**
- Consumes: `lessonGroups`, `TOPIC_OF`, `TOPIC_ORDER`.
- Produces: `lessonsLeft(newLessons: number, due: number, pending: LessonSize | null)`; `lessonMinutes(fresh, reviews, practice = 0)` (25/9/15 s); `DayPlan.newLessons?: number`; `SavedLesson.topic?: string`; computeds `upcoming: number[][]`, `groupOf(id)`, `topicLabel(group: string)`.

- [ ] Testy: `lessonsLeft` z liczbą lekcji; `lessonsLeftToday` przy granicy tematu (np. 3 słowa tematu A + 7 tematu B przy limicie 10 → 3 lekcje); lekcja w toku nie liczy swoich słów drugi raz; SW: `newLessons` z planu z dzisiaj, inaczej ⌈nowe/5⌉.
- [ ] FAIL → implementacja (start lekcji bierze pierwszą grupę; „Dziś”: temat następnej lekcji; podpis tematu pod paskiem; koniec lekcji: „Temat …: poznane X z Y słów”) → PASS. Commit.

### Task 3: Generatory zadań
**Files:** Create `src/lib/drills.ts`, `tests/unit/drills.test.ts`.

**Interfaces — Produces:**
- `toneVariants(p: string): string[]` — inne zapisy różniące się tonami (bez poprawnego).
- `pinyinOptions(w: Word, all: Word[], rnd): string[] | null` — 4 różne, z poprawnym; `null` gdy się nie da.
- `Ctx = { byId: Map<number, Word>; byH: Map<string, Word>; known: (id: number) => boolean }`
- `understandable(w, ctx): boolean`, `canOrder(w, ctx): boolean`
- `gapChoices(w, pool: Word[], rnd): Word[]` (4), `meaningChoices(w, pool, rnd): Word[]` (3, różne tłumaczenia zdań)
- `pairsPick(pool: Word[], rnd, n = 5): number[]` (różne znaki i znaczenia)
- `varyStep(base: Step, rec: CardRec, w: Word, ctx, rnd): Step`
- `practiceItems(pool: Word[], ctx, count: number, rnd): QItem[]` — pierwsze „pairs” (gdy ≥ 5 słów), potem „order”, dalej na zmianę meaning/gap/pinyin.

- [ ] Testy: tony (单 → dān vs dàn/dǎn/dán; ǚ; wielosylabowe), opcje zawsze 4 różne; zrozumiałość zdania; pary bez powtórzeń; varyStep wg świeżości i dostępności zdania; practiceItems przy 0, 3, 20 słowach.
- [ ] FAIL → implementacja → PASS. Commit.

### Task 4: Kolejka lekcji z różnymi zadaniami
**Files:** Modify `src/lib/types.ts` (Step + QItem.practice, QItem.ids), `src/lib/session.ts`, `src/lib/core.ts` (lessonPending), `src/screens/Study.tsx`, tests `plan.test.ts`, `core.test.ts`.

**Interfaces:**
- `Step = 'intro'|'choice'|'build'|'review'|'pinyin'|'gap'|'order'|'meaning'|'pairs'`
- `buildQueue(cards, newIds, now, { genius?, maxReviews?, vary?: (q: QItem) => Step, extra?: QItem[] })` — `extra` na końcu.
- `lessonPending` pomija `practice`; `freshenQueue` zostawia `practice`.

- [ ] Testy: vary stosowane do powtórek; extra na końcu; lessonPending bez practice; freshenQueue zostawia practice; klucze practice nie kolidują z kartami.
- [ ] FAIL → implementacja (Study: practice = bez oceny, zła odpowiedź wraca tym samym zadaniem) → PASS. Commit.

### Task 5: Karty zadań, testy e2e, README
**Files:** Create `src/screens/DrillCards.tsx`, `tests/e2e/drills.spec.ts`. Modify `src/screens/Study.tsx`, `src/styles.css`, `tests/e2e/helpers.ts`, README.

- [ ] e2e: każda z 5 kart (dobra i zła odpowiedź, zła wraca), lekcja z tematem na „Dziś”, krótka lekcja końca tematu, wznowienie z kartą zdania po przeładowaniu, zrzuty SE jasny/ciemny.
- [ ] Pełne testy, zrzuty obejrzane, README. Commit.
