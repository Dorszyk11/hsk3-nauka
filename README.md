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
- **Jedna lekcja dziennie, tematami:** nowe słowa idą tematami (48 tematów, np. „Powitania
  i grzeczności”, „Jedzenie”, „Szkoła”), w każdym najpierw słowa z HSK 1–2, potem z HSK 3. Temat dzieli się po równo
  na lekcje do 5 słów (12 słów → 4 + 4 + 4), krótsza końcówka tematu łączy się z następnym. Słowa „ucz teraz”
  z listy słów to osobna lekcja „Wybrane słowa” przed tematami. Lekcja to do 5 nowych słów, do 15 powtórek
  i 2–4 zadania utrwalające ze słowami z wcześniej, około 5 minut. Gdy zaległych powtórek jest ponad 30, lekcja jest
  z samych powtórek (do 25), żeby zaległości nie rosły. Po niej cel na dziś jest zrobiony; „Dodatkowa lekcja” jest
  na życzenie. W lekcji jest pasek, który tylko rośnie.
  Zła odpowiedź wraca, aż będzie dobra; fiszka z „Nie wiem” wraca jako wybór z 4. Lekcja zapisuje się po każdej
  karcie i wraca do tej samej karty tego samego dnia. FSRS bez kroków minutowych: nowe słowo wraca następnego dnia,
  słowo w pierwszym tygodniu nauki jako ćwiczenie, dobrze znane jako fiszka. Plakietka na ikonie: 1, dopóki
  dzisiejsza lekcja czeka. Logika: `src/lib/session.ts`, `src/lib/core.ts`, `src/lib/plan.ts`; ekran: `src/screens/Study.tsx`.
- **Ratowanie serii:** gdy wczoraj nie było lekcji, a przedwczoraj seria trwała, można dziś zrobić wczorajszą lekcję.
  Zalicza tylko wczoraj: dzisiejsza dalej czeka. Po dwóch dniach przerwy seria zaczyna się od nowa. Zapis to wpis
  `rescue` w historii ćwiczeń (`exlog`), więc idzie też do chmury bez zmian w bazie.
- **Zadania w lekcji** (jak w Duolingo i HelloChinese), oprócz kroków nowego słowa i fiszek: wybierz pinyin
  (4 warianty tonów), uzupełnij zdanie (słowo do luki z 4), ułóż zdanie z kafelków z polskiego zdania, co znaczy
  to zdanie (3 tłumaczenia) i dopasuj pary (5 znaków ↔ 5 znaczeń). Zdania są tylko ze słów, które już znasz,
  i z HSK 1–2. Powtórki losują zadanie, a na końcu lekcji są zadania utrwalające: nie zmieniają powtórek FSRS.
  Logika: `src/lib/drills.ts`; ekrany: `src/screens/DrillCards.tsx`.
- **Tryb geniusz** (Ustawienia): każda fiszka to „znaczenie → wpisz znaki” chińską klawiaturą, a apka sama
  sprawdza odpowiedź. Przechodzi też słowo o tym samym znaczeniu (汉语 / 中文) i wersja bez końcowego 儿.
- **Ćwiczenia:** dopasowanie zdań, słowo do luki, krótkie teksty, znak z pinyinu, zdanie z podanym słowem,
  układanie zdań i test próbny na czas. Słuchania (30 z 70 zadań egzaminu) apka nie ćwiczy.
- **Gramatyka:** 32 konstrukcje z przykładami i ćwiczeniem szyku oraz 20 kluczy znaków.

## Aktualizacje
Nowej wersji apka szuka przy starcie i przy każdym powrocie na ekran, a potem sama się przeładowuje; w trakcie lekcji,
ćwiczenia albo testu czeka, aż z nich wyjdziesz (`src/lib/update.ts`).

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
Tematy: `scripts/topics-taxonomy.json` (lista tematów) i `scripts/topics-assign.json` (słowo → temat);
`node scripts/build-topics.mjs` buduje z nich `src/data/topics.json`.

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
