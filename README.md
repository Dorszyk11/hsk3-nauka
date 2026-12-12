# HSK 3 · nauka

Apka na iPhone'a (PWA) do nauki do nowego HSK 3 (sylabus HSK 3.0, 2025). Ma fiszki z zakrytym pinyinem,
zadania jak na egzaminie (czytanie i pisanie), gramatykę, wykresy postępów i codzienne przypomnienie.

**Adres:** https://dorszyk11.github.io/hsk3-nauka/

## Instalacja na iPhonie
1. Otwórz adres w Safari.
2. Udostępnij → „Do ekranu początkowego”.
3. Uruchamiaj apkę z ikony. Działa też bez internetu, a postęp zapisuje się na telefonie.

## Co jest w środku
- **1013 słów:** 300 (HSK 1) + 200 (HSK 2) + 500 (HSK 3) z nowego sylabusa oraz 13 słów ze starego HSK 1–2,
  których nowa lista już nie ma. Każde słowo ma pinyin, polskie i angielskie znaczenie oraz zdanie przykładowe.
- **Fiszki z powtórkami według algorytmu FSRS** (ts-fsrs). Na start jest szybki przegląd HSK 1–2 („znam / nie znam”).
- **Nowe słowo w 3 krokach** (jak w Duolingo): poznanie, wybór znaczenia z 4 odpowiedzi, ułożenie słowa
  z kafelków ze znakami. Kroki przeplatają się z innymi kartami, a po pomyłce krok wraca później. Do powtórek FSRS
  słowo trafia po kroku 3: bez pomyłek jako „Dobrze”, z pomyłkami jako „Trudne”. Logika: `src/lib/learn.ts`,
  ekrany: `src/screens/StudySteps.tsx`.
- **Krótkie lekcje z celem na dziś:** lekcja to do 5 nowych słów i do 8 powtórek (same powtórki: do 15), około
  3 minut. „Dziś” pokazuje cel w lekcjach i postęp, w lekcji jest pasek, który tylko rośnie. Zła odpowiedź wraca,
  aż będzie dobra; fiszka z „Nie wiem” wraca jako wybór z 4. Lekcja zapisuje się po każdej karcie i wraca do tej
  samej karty tego samego dnia. FSRS bez kroków minutowych: nowe słowo wraca następnego dnia, słowo w pierwszym
  tygodniu nauki jako ćwiczenie (wybór z 4 albo kafelki), dobrze znane jako fiszka. Plakietka na ikonie to liczba
  lekcji zostałych na dziś. Logika: `src/lib/session.ts`, `src/lib/core.ts`; ekran: `src/screens/Study.tsx`.
- **Tryb geniusz** (Ustawienia): każda fiszka to „znaczenie → wpisz znaki” chińską klawiaturą, a apka sama
  sprawdza odpowiedź. Przechodzi też słowo o tym samym znaczeniu (汉语 / 中文) i wersja bez końcowego 儿.
- **Ćwiczenia:** dopasowanie zdań, słowo do luki, krótkie teksty, znak z pinyinu, zdanie z podanym słowem,
  układanie zdań i test próbny na czas. Słuchania (30 z 70 zadań egzaminu) apka nie ćwiczy.
- **Gramatyka:** 32 konstrukcje z przykładami i ćwiczeniem szyku oraz 20 kluczy znaków.

## Rozwój
```bash
npm install
npm run dev          # http://localhost:5173/hsk3-nauka/
npm test             # testy jednostkowe (Vitest)
npm run build
npx playwright test  # testy w WebKit na ekranie iPhone'a (zrzuty w tests/e2e/shots)
```

Dane: pliki źródłowe są w `data-src/`, a `npm run data` buduje z nich `src/data/*.json`
(pinyin zdań, z ręcznymi poprawkami czytań w `data-src/pinyin_fixes.json`).
Czcionkę przycina `scripts/subset-font.sh` do znaków używanych w apce.

## Przypomnienia
`.github/workflows/reminder.yml` codziennie o 19:00 (czasu polskiego) wysyła Web Push. Liczbę powtórek
service worker liczy sam na telefonie. Sekrety repo: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`PUSH_SUBSCRIPTIONS` (tablica JSON subskrypcji; kod do skopiowania jest w Ustawieniach apki).

## Konto i chmura
Logowanie jest dobrowolne. Postęp zapisuje się najpierw w IndexedDB, a w tle trafia do Supabase
(`src/lib/cloud.ts`, łączenie zmian z dwóch urządzeń w `src/lib/merge.ts`). Adres i klucz publiczny
projektu są w `src/lib/cloud-config.ts`; puste wartości wyłączają chmurę. Schemat bazy z RLS jest w
`supabase/migrations/`. Baza przyjmuje tylko jedno konto. Workflow przypomnień codziennie woła `ping()`,
żeby darmowy projekt nie usnął (zmienne repo `SUPABASE_URL`, `SUPABASE_KEY`).
Test dwóch urządzeń z prawdziwą bazą: `E2E_EMAIL=… E2E_PASS=… npx playwright test cloud`.

## Źródła i licencje
- Lista słów HSK 3.0 (L1–L3) i tabela kluczy: materiał użytkownika (oficjalna lista HSK 3.0).
- Stary HSK 1–2: [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), MIT (`licenses/`).
- Czcionka: [LXGW WenKai](https://github.com/lxgw/LxgwWenKai), SIL OFL 1.1, podzbiór woff2 (`licenses/`).
- Format zadań: przykładowy arkusz nowego HSK 3 (2025).
- Tłumaczenia, zdania przykładowe, gramatyka i zadania zostały napisane do tej apki.
