# Krótkie lekcje z celem na dziś — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nauka w krótkich, wznawialnych lekcjach z celem dnia, paskiem postępu, powrotem złych odpowiedzi do skutku i plakietką z liczbą lekcji.

**Architecture:** Logika lekcji w `src/lib/session.ts` (kolejka, kroki, „młode” karty) i `src/lib/core.ts` (liczenie lekcji, tekst przypomnienia; bez DOM, używa też service worker). Stan lekcji w toku i licznik lekcji dnia to sygnały w `store.ts`, zapisywane tylko lokalnie (`writeMeta`), bez chmury. `Study.tsx` prowadzi lekcję, `Today.tsx` pokazuje cel.

**Tech Stack:** Preact 11 + @preact/signals, ts-fsrs 6, idb-keyval, Vitest, Playwright WebKit.

**Spec:** `docs/superpowers/specs/2026-12-12-krotkie-lekcje-design.md`

## Global Constraints

- Preact 11 nie dopisuje `px`: style inline zawsze z jednostką (pilnuje `tests/unit/styles.test.ts`).
- Teksty po polsku, liczebniki przez `plural()`.
- Nowe klucze IndexedDB (`lesson`, `lessonsDone`) nie mogą trafić do `persist()` (oznaczyłoby je do chmury, a baza ma check na `key`): zapis przez `writeMeta`.
- Stałe: `LESSON_NEW = 5`, `LESSON_REVIEWS = 8`, `REVIEW_LESSON = 15`, `YOUNG_DAYS = 7`; czas: 25 s na nowe słowo, 8 s na powtórkę.
- Testy e2e działają na `vite preview`: przed nimi `npm run build`.

## Review Focus

1. Lekcja przerwana i wznowiona (także po przeładowaniu) wraca do tej samej karty z tym samym paskiem; lekcja z wczoraj nie wraca.
2. Pętla „do skutku” na końcu lekcji, gdy w kolejce zostało tylko jedno słowo: nie może się zawiesić ani zgubić słowa.
3. Cofnięcie (undo) po ocenie, po której słowo wróciło do kolejki: pasek, wynik i karta FSRS wracają razem.
4. Liczba lekcji na „Dziś”, w plakietce i w powiadomieniu liczona tak samo (lekcja w toku = 1, jej słowa nie drugi raz).
5. Tryb geniusz: powtórka, powrót po złej odpowiedzi i nowe słowo nadal przez wpisywanie.

---

### Task 1: FSRS bez kroków minutowych, nowe słowo wraca jutro

**Files:** Modify `src/lib/srs.ts`, `src/lib/actions.ts`, `src/lib/session.ts` (usunąć `requeue`, `REQUEUE_WITHIN_MS`); Test `tests/unit/srs.test.ts`, `tests/unit/store.test.ts`, `tests/unit/plan.test.ts`.

**Interfaces:** Produces `review(key, rec, now, rating, opts?: { dueBy?: number })` (przycina `due` i `log.i`); `rateCard` przycina termin pierwszej oceny nowego słowa (`wasNew`, klucz bez `p`) do `endOfStudyDay(at)`; karta `Np` powstaje z `due = endOfStudyDay(at)`.

- [ ] Testy (najpierw czerwone): `preview(undefined, now)` daje ≥ 1 dzień dla każdej oceny; ocena 1 karty w stanie 1 daje ≥ 1 dzień; `review(..., { dueBy })` przycina `due` i `i`; `rateCard('600', 3, at)` daje `due === endOfStudyDay(at)`; karta `600p` (produkcja włączona) ma `due === endOfStudyDay(at)`; ponowna ocena istniejącej karty nie jest przycinana. Usunąć testy `requeue`.
- [ ] `enable_short_term: false`; opcja `dueBy`; przycięcie w `rateCard`; usunąć `requeue` i jego import w `Study.tsx`.
- [ ] `npx vitest run` zielone; commit.

### Task 2: Lekcja w logice: kolejka, młode karty, liczenie lekcji, przypomnienie

**Files:** Modify `src/lib/types.ts` (przenieść `Step`, `QItem`; dodać `SavedLesson`), `src/lib/learn.ts`, `src/lib/session.ts`, `src/lib/core.ts`; Test `tests/unit/plan.test.ts`, `tests/unit/core.test.ts`.

**Interfaces:**
- `QItem` += `rated?: boolean` (ocena FSRS już zapadła; powrót bez oceny).
- `SavedLesson { day: string; queue: QItem[]; goal: number; units: number; stats: { reviews: number; fresh: number; ok: number }; learned: number[] }`.
- `isYoung(rec): boolean` (`state !== 2 || scheduled_days < YOUNG_DAYS`), `reviewStep(rec, dir, genius): Step` (geniusz → `review`; młoda: `p` → `build`, `scheduled_days <= 1` → `choice`, inaczej `build`; stara → `review`).
- `buildQueue(cards, newIds, now, { genius?, maxReviews? })`: powtórki z terminem przed `endOfStudyDay(now)`, krok z `reviewStep`.
- `lessonUnits(queue): number` (nowe słowo 3, reszta 1).
- `core.ts`: stałe z Global Constraints; `lessonPending(l: SavedLesson | null): { fresh: number; reviews: number } | null` (różne `wordId` z `isNew`, różne `key` bez `isNew` i bez `rated`); `lessonsLeft(newLeft, due, pending): number`; `nextLesson(newLeft, due, pending): { fresh: number; reviews: number }`; `lessonMinutes(fresh, reviews): number`; `reminderText(left, inProgress, streak)`.
- [ ] Testy (czerwone): `lessonsLeft(10, 0, null) === 2`; `lessonsLeft(10, 20, null) === 2 + 1` (16 powtórek w 2 lekcjach, 4 zostają → 1); `lessonsLeft(0, 31, null) === 3`; `lessonsLeft(0, 0, null) === 0`; z lekcją w toku `{fresh: 5, reviews: 3}` przy `newLeft 10, due 3` → `1 + 1`; `lessonPending` liczy różne słowa i pomija `rated`; `reviewStep` dla każdej gałęzi; `buildQueue` bierze kartę z terminem za 2 godz. tego samego dnia, nie bierze z terminem jutro; kroki młodych kart; `reminderText(2, false, 5).body === 'Na dziś: 2 lekcje po ok. 3 minuty. Seria: 5 dni.'`, `reminderText(1, true, 0).title` zawiera „Dokończ”, `reminderText(0, false, 0).title` zawiera „Cel”.
- [ ] Implementacja; `npx vitest run` zielone; commit.

### Task 3: Zapis lekcji, licznik lekcji, plakietka, service worker

**Files:** Modify `src/lib/store.ts`, `src/lib/actions.ts`, `src/sw.ts`; Test `tests/unit/store.test.ts`.

**Interfaces:** `store.ts`: sygnały `lesson: Signal<SavedLesson | null>`, `lessonsDone: Signal<{ day: string; n: number }>`; `saveLesson(l | null)`, `finishLesson(day)` (licznik +1, czyści zapis); ładowanie w `loadAll`, czyszczenie w `resetAll`. `actions.ts`: `currentLesson`, `lessonsLeftToday`, `lessonsDoneToday`, `nextLessonPlan` (computed); plakietka przy ukryciu apki = `lessonsLeftToday`. SW: plakietka i treść z `lessonsLeft` (czyta `lesson`, `settings`).
- [ ] Testy (czerwone): `saveLesson` zapisuje i `loadAll` odtwarza; `saveLesson` i `finishLesson` nie wołają `hooks.changed`; `finishLesson` dwa razy tego samego dnia → `n === 2`, innego dnia zaczyna od 1; `lessonsLeftToday` pomija lekcję z innego dnia.
- [ ] Implementacja; vitest zielone; `npx tsc -b` czyste; commit.

### Task 4: Ekran lekcji

**Files:** Modify `src/screens/Study.tsx`, `src/styles.css`.

**Interfaces:** Consumes Task 2–3. Lekcja: wznowienie zapisu z dziś (pomija nieaktualne pozycje), inaczej nowa lekcja (`newIds = queueNew.slice(0, min(5, newLeft))`, `maxReviews` 8 albo 15; `extra` = 5 nowych bez powtórek). Pasek `role="progressbar"` `aria-label="Postęp lekcji"`. Zła odpowiedź: krok wraca (`scheduleStep`, `rated: true` dla powtórek). Fiszka „Nie wiem” → `choice` (`r`) / `build` (`p`); geniusz → `build` (wpisywanie). Ekran końca: „Lekcja zrobiona”, lista słów (`.learned`), segmenty dnia, „Następna lekcja” albo „Wróć do „Dziś””.
- [ ] Implementacja z zapisem po każdej karcie i cofaniem (zapamiętuje cały stan lekcji).
- [ ] `npm run build` czyste; commit.

### Task 5: Ekran „Dziś”, testy e2e, README

**Files:** Modify `src/screens/Today.tsx`, `src/screens/Settings.tsx` (podpis tempa: „= N lekcje dziennie”), `src/styles.css`, `tests/e2e/helpers.ts`, `tests/e2e/flows.spec.ts`, `tests/live/live.spec.ts`, `README.md`.

- [ ] e2e (czerwone przed Task 4–5 nie da się uruchomić osobno: piszemy razem): cel dnia „Lekcja 1 z 2” przy 10 słowach; lekcja przerwana po 4 krokach → „Dokończ lekcję 1” → ta sama karta i ten sam pasek, także po przeładowaniu; zła odpowiedź wraca do skutku i pasek nie cofa się; fiszka „Nie wiem” wraca jako wybór z 4; młoda karta jako ćwiczenie; koniec lekcji z listą słów i „Następna lekcja”; po celu „Cel na dziś zrobiony” i „Dodatkowa lekcja”; geniusz. Poprawić istniejące testy (licznik `.count`, `learnWords`).
- [ ] Pełne `npx vitest run`, `npm run build`, `npx playwright test`; zrzuty ekranów obejrzane (iPhone 15 i SE, jasny i ciemny); commit.
