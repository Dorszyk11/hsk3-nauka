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

## Źródła i licencje
- Lista słów HSK 3.0 (L1–L3) i tabela kluczy: materiał użytkownika (oficjalna lista HSK 3.0).
- Stary HSK 1–2: [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), MIT (`licenses/`).
- Czcionka: [LXGW WenKai](https://github.com/lxgw/LxgwWenKai), SIL OFL 1.1, podzbiór woff2 (`licenses/`).
- Format zadań: przykładowy arkusz nowego HSK 3 (2025).
- Tłumaczenia, zdania przykładowe, gramatyka i zadania zostały napisane do tej apki.
