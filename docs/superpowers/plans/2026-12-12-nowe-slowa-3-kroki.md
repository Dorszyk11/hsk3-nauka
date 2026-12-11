# Nowe słowa w 3 krokach + tryb geniusz: plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nowe słowo przechodzi przez poznanie, wybór z 4 i kafelki. W trybie geniusz każda fiszka wymaga wpisania znaków chińską klawiaturą.

**Architecture:**
- Logika bez DOM siedzi w `src/lib/learn.ts`: opcje, kafelki, sprawdzanie i ocena.
- Kolejka sesji (`session.ts`) dostaje pole `step` i wstawia następny krok 3 pozycje dalej.
- `Study.tsx` wybiera kartę według kroku. Zaliczenie słowa idzie przez istniejące `rateCard`.

**Tech Stack:** Preact 11 + @preact/signals, TypeScript, ts-fsrs, Vitest, Playwright (WebKit, iPhone 15 / SE).

**Spec:** `docs/superpowers/specs/2026-12-11-nowe-slowa-3-kroki-design.md`

## Global Constraints
- Preact 11 nie dopisuje „px”: w stylach inline zawsze podawaj jednostki (pilnuje tego `tests/unit/styles.test.ts`).
- Teksty interfejsu po polsku, w tonie obecnych ekranów. Kolory dobrze i źle: `--jade` / `--red` (jak `.choice.ok/.bad`).
- Działa na iPhone SE (320×568) bez przewijania w bok, w trybie jasnym i ciemnym.
- Kafelki: `max(6, długość + 4)`. Odstęp między krokami: 3 pozycje (`STEP_GAP`).
- Zaliczenie: 0 pomyłek i bez podpowiedzi = ocena 3, w każdym innym wypadku 2.
- Commity z adresu noreply (lokalny `user.email` już ustawiony), na końcu stopka Co-Authored-By.

## Review Focus
1. Hasła z tym samym znakiem (得 ×3): wybór z 4 nie może zawierać znaczenia drugiego hasła, a pinyin jest odsłonięty. Test w Task 1.
2. Słowa z powtórzonym znakiem (妈妈, 常常): kafelki mają ten znak dwa razy i da się ułożyć słowo. Test w Task 1.
3. Wpisywanie przez klawiaturę pinyin: Enter w trakcie wybierania znaków nie może sprawdzać odpowiedzi (`isComposing` / keyCode 229). Sprawdzane ręcznie w kodzie TypeCard (Task 4), bo Playwright tego nie zasymuluje.
4. Cofanie po zaliczeniu słowa cofa też ocenę FSRS i licznik nowych słów. Test e2e w Task 5.
5. Sesja z samymi nowymi słowami (pierwsze dni użytkownika): kroki jednego słowa nie mogą iść po sobie, gdy są inne słowa. Test w Task 2.

---

### Task 1: `src/lib/learn.ts`: opcje, kafelki, sprawdzanie

**Files:** Create `src/lib/learn.ts`, `tests/unit/learn.test.ts`. Modify `src/lib/exercises.ts`: wyeksportować `similarity`.

**Interfaces (Produces):**
- `type Step = 'intro' | 'choice' | 'build' | 'review'`, `const STEP_GAP = 3`
- `meaningKey(s: string): string`: części po `;` i `,`, przycięte, małymi literami, posortowane.
- `sameMeaning(a: Word, b: Word, lang: Lang): boolean`
- `hasHomograph(w: Word, all: Word[]): boolean`
- `choiceOptions(w: Word, all: Word[], lang: Lang, rnd: Rng): Word[]`: 4 słowa z `w`, potasowane.
- `interface Tile { id: number; ch: string }`; `tileSet(w: Word, all: Word[], rnd: Rng): Tile[]`
- `normalizeTyped(s: string): string`
- `checkAnswer(input: string, w: Word, all: Word[], lang: Lang): { ok: boolean; via?: Word }`
- `gradeRating(miss: number, hinted: boolean): 2 | 3`

- [ ] Testy (ok. 200 losowań `seeded`):
  - Opcje: zawsze 4, w tym `w`. Klucze znaczeń są różne, żadna zmyłka nie ma tego samego `h` co `w` ani tego samego znaczenia.
  - Dla 得 (każde hasło) w opcjach nie ma znaczenia innych haseł 得. `hasHomograph(得)` = true, `hasHomograph(冬天)` = false.
  - Kafelki: `max(6, len + 4)` sztuk; wszystkie znaki słowa z krotnością (妈妈 → dwa 妈). Zmyłki są różne i spoza słowa.
  - Sprawdzanie dla 汉语: `'汉语'` ok; `'中文'` ok z `via.h === '中文'`; `' 汉 语。'` ok; `'hanyu'` źle.
  - 一点儿: `'一点'` ok. 这儿: `'这'` źle.
  - Znaczenie: `sameMeaning(店, 商店, 'en')` = true (kolejność „shop; store” / „store; shop”).
  - Ocena: `gradeRating(0,false)` = 3, `(1,false)` = 2, `(0,true)` = 2.
- [ ] `npx vitest run tests/unit/learn.test.ts`: FAIL (brak modułu).
- [ ] Implementacja:
  - Zmyłki do wyboru: kandydaci posortowani po `similarity + rnd()*2`, bez tego samego `h`, bez powtórzonego klucza znaczenia.
  - Zmyłki-kafelki: znaki z najbardziej podobnych słów, spoza słowa, bez powtórzeń. Kafelki dostają id 0..n-1 i są tasowane.
  - Poprawne odpowiedzi: `w.h`; `w.h` bez końcowego 儿, gdy długość ≥ 3; słowa z `sameMeaning` i ich wersje bez 儿.
- [ ] Test PASS i `npm test` zielone.
- [ ] Commit.

### Task 2: Kolejka z krokami

**Files:** Modify `src/lib/session.ts`, `tests/unit/plan.test.ts`.

**Interfaces:**
- Consumes: `Step`, `STEP_GAP` z Task 1.
- Produces:
  - `QItem` dostaje pola `step: Step` i `miss: number`; `isNew` zostaje (true dla intro/choice/build).
  - `buildQueue(cards, newIds, now, opts: { genius?: boolean; maxReviews?: number } = {})`
  - `scheduleStep(rest: QItem[], item: QItem, step: Step, gap = STEP_GAP): QItem[]`

- [ ] Testy:
  - Nowe słowo ma `step 'intro'`, powtórka `'review'`, `miss 0`.
  - `scheduleStep` wstawia na indeks 3, a przy krótszej kolejce na koniec.
  - Gdy `genius: true` i w zaległych są `'12'` i `'12p'`, kolejka nie ma `'12p'`; samo `'13p'` zostaje.
  - Sesja z 5 nowymi słowami, gdzie każdy krok jest zaliczany: kolejne pozycje nigdy nie są tym samym słowem.
- [ ] FAIL → implementacja → PASS (stary test `requeue` dalej przechodzi) → commit.

### Task 3: Ustawienie `genius`

**Files:**
- Modify `src/lib/types.ts`, `src/lib/defaults.ts` (`genius: false`).
- Modify `src/lib/actions.ts`: karta `p` powstaje tylko, gdy `!genius`.
- Modify `src/screens/Settings.tsx`.

- [ ] Ustawienia, w sekcji z „Fiszki w drugą stronę”, przełącznik „Tryb geniusz”:
  - Podpis: „Każdą fiszkę odpowiadasz, wpisując znaki chińską klawiaturą”.
  - Gdy włączony, pod nim pojawia się instrukcja: Ustawienia iPhone'a → Ogólne → Klawiatura → Klawiatury → Dodaj nową klawiaturę → Chiński uproszczony → Pinyin – QWERTY.
  - „Fiszki w drugą stronę” jest wtedy wyszarzony (`disabled`), z podpisem „W trybie geniusz każda fiszka jest już w tę stronę”.
  - `Switch` dostaje opcjonalny prop `disabled`.
- [ ] Test jednostkowy w `store.test.ts` albo `plan.test.ts`: przy `genius` ocena słowa do stanu Review nie tworzy karty `p`.
- [ ] `npm test` zielone → commit.

### Task 4: Ekran nauki: karty kroków

**Files:** Modify `src/screens/Study.tsx`, `src/styles.css`. Create `src/screens/StudySteps.tsx`.

**Interfaces:**
- Consumes: wszystko z Task 1–3; `rateCard`, `undoRate`.
- Produces (DOM, na którym oprą się testy e2e):
  - Każda karta kroku to `<div class="step-card" data-step="intro|choice|build|type" data-word-id={id}>`.
  - Wybór: `role="group" aria-label="Co to znaczy?"`, przyciski z tekstem znaczenia.
  - Kafelki: `aria-label="Znaki do ułożenia"`, przyciski `.tile` ze znakiem; pola `aria-label="Twoje słowo"`.
  - Wpisywanie: `input` z `aria-label="Wpisz znaki"`, przyciski „Sprawdź”, „Podpowiedź”, „Dalej”, „Uznaj mimo to”.
  - Przyciski „Dalej” i „Nie wiem” mają te napisy.

- [ ] `StudySteps.tsx` eksportuje komponenty:
  - `PinyinSlot({ text, show, onToggle })`: wydzielony z obecnego frontu fiszki.
  - `IntroCard({ word, onNext, onReport })`
  - `ChoiceCard({ word, onDone(ok) })`: dobra odpowiedź przechodzi sama po 600 ms, zła pokazuje „Dalej”.
  - `BuildCard({ word, onDone(ok) })`: przycisk „Nie wiem” liczy się jako pomyłka.
  - `TypeCard({ word, mode: 'review' | 'new', item, onRate(r), onDone(ok, hinted) })`:
    - Enter sprawdza tylko, gdy `!e.isComposing && e.keyCode !== 229`.
    - Przy podpowiedzi i trybie review jest jeden przycisk „Dalej”, który daje ocenę 2.
- [ ] `Study.tsx`:
  - Wspólne `rateReview(r)`.
  - `stepDone(ok, hinted)`: pomyłka daje `scheduleStep(rest, {...item, miss+1}, item.step)`; intro → choice → build; zaliczenie to `rateCard(key, gradeRating(miss, hinted))` bez `requeue`.
  - Stos cofania trzyma `{ u?: Undo, item, queue }`.
  - Statystyki końca sesji liczą % z ocen, a nie z kroków.
  - Skróty klawiszowe tylko dla zwykłej fiszki.
- [ ] Style: `.step-card` (statyczna karta, przewijana w pionie), `.slots/.slot` (kratki jak 田字格, stany ok/bad), duże `.tile.han`, `.type-in`.
- [ ] `npx tsc -b`, `npm run build` → commit.

### Task 5: Testy e2e, zrzuty, wdrożenie

**Files:** Modify `tests/e2e/helpers.ts`, `tests/e2e/flows.spec.ts`, `tests/e2e/cloud.spec.ts`, `README.md`.

- [ ] Pomocnicze w `helpers.ts`:
  - `seedCards(page, cards)`: zapis do IDB `hsk3-nauka`/`kv`, klucz `cards`, potem przeładowanie.
  - `learnWords(page, n)`: przechodzi kroki ogólnie. Z intro zapamiętuje id → znak i znaczenie, w wyborze klika znaczenie, w kafelkach klika znaki po kolei. Kończy po n zaliczeniach.
- [ ] `flows.spec.ts`:
  - Test fiszki seeduje zaległą kartę (601).
  - „Postęp zostaje” używa `learnWords(1)`.
  - Test angielskiego sprawdza `.meaning` na karcie poznania.
  - Nowe: „nowe słowo w 3 krokach z pomyłką i cofnięciem”, z zrzutami kroków `@small`.
  - Nowe: „tryb geniusz: wpisanie dobrze i źle”, z seedem kart 601 i 602, włączeniem w Ustawieniach i zrzutami.
- [ ] `cloud.spec.ts`: zamiast „Pokaż odpowiedź” wywołuje `learnWords`. Ten test zostaje pominięty, bo do niego trzeba drugiego konta, a baza przyjmuje tylko jedno.
- [ ] `npm test`, `npm run build`, `npx playwright test`: wszystko zielone. Obejrzeć zrzuty (SE i 15, jasny i ciemny).
- [ ] README: sekcja o krokach i trybie geniusz → commit → push → deploy zielony → test na żywo.
