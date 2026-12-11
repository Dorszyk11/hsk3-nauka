# Nowe słowa w 3 krokach + tryb geniusz: projekt

Status: projekt do akceptacji. Nic z tego nie jest jeszcze zbudowane.

## Po co
Użytkownik chce uczyć się nowych słów jak w Duolingo, w trzech krokach. Każdy kolejny krok
wymaga od niego więcej:
1. **Poznanie**: apka pokazuje, co to za słowo.
2. **Rozpoznanie**: słowo wraca, a on wybiera spośród 4 odpowiedzi.
3. **Przypomnienie**: sam układa słowo z kafelków.

Do tego dochodzi **tryb geniusz** w Ustawieniach. Po jego włączeniu każda fiszka, także zwykła
powtórka, wymaga wpisania znaków chińską klawiaturą.

Słowa użytkownika: „narazie opcje układania kafelków i w ustawieniach daj tryb geniusz i wtedy
wszystkie fiszki są z chińską klawiaturą”.

## Cele
- Nowe słowo (w zwykłym trybie) przechodzi kolejno: poznanie → wybór z 4 → układanie z kafelków.
  Dopiero po kroku 3 trafia do powtórek FSRS.
- Kroki jednego słowa nie idą bezpośrednio po sobie, tylko przeplatają się z innymi kartami sesji.
- Tryb geniusz: wszystkie karty sesji (powtórki i krok 3 nowych słów) to „znaczenie → wpisz znaki”.
  Apka sama sprawdza odpowiedź.
- Wszystko działa na iPhonie 15 i SE, w trybie jasnym i ciemnym, offline.

## Poza zakresem
- Zwykłe powtórki w zwykłym trybie zostają bez zmian: odwrócenie karty i ocena przyciskami.
- Ćwiczenia egzaminacyjne, gramatyka i test próbny zostają bez zmian.
- Pisanie palcem i słuchanie nadal odpadają.
- Nie zapisujemy w chmurze, na którym kroku jest słowo (patrz „Przerwana sesja”).

## Czego unikać (porażka, nawet jeśli działa)
- Kroki tak łatwe, że da się je przeklikać bez myślenia, np. kafelki z jednym pasującym znakiem i
  oczywistymi śmieciami, albo odpowiedzi do wyboru z innej kategorii.
- Odpowiedź uznana za błędną, choć jest poprawna, np. 中文 zamiast 汉语 albo 一点 zamiast 一点儿.
- Sesja, w której to samo słowo wraca od razu kilka razy pod rząd.

## Podejścia
- **A. Kroki wplecione w obecną sesję „Ucz się” (wybrane).** Jeden przycisk na ekranie „Dziś”, jak
  teraz. Kroki nowych słów przeplatają się z powtórkami i z krokami innych nowych słów. Odstęp
  między krokami powstaje sam.
- B. Osobna „lekcja nowych słów” (np. 5 słów naraz), a powtórki osobno, jak w Duolingo.
  Daje drugi przycisk i drugą sesję. Odrzucone, bo apka ma jeden plan dnia i jeden licznik.
- C. Krok 3 jako układanie całego zdania z przykładu. Odrzucone: kafelki zawierają samo słowo,
  więc nie sprawdzają, czy użytkownik je pamięta (sprawdzają raczej szyk zdania, a to już robi
  ćwiczenie „Ułóż zdanie”).

Wybrał użytkownik: kafelki teraz, a chińska klawiatura jako tryb geniusz w Ustawieniach.
Podejście A to decyzja Claude'a, bo „jak” zostawiono jemu.

## Jak to działa

### Kolejka sesji
- Pozycja w kolejce ma pole `step`: `intro` | `choice` | `build` | `review`.
  `review` to dzisiejsza karta FSRS.
- Nowe słowo wchodzi do kolejki jako `intro`, w tym samym miejscu co dziś nowa karta (co 4. pozycja).
- Po zaliczeniu kroku następny krok tego słowa wstawia się 3 pozycje dalej, a gdy kolejka jest
  krótsza, na koniec.
- Błąd w kroku 2 albo 3 powoduje, że ten sam krok wraca 3 pozycje dalej, a słowo ma licznik pomyłek.
- Gdy w sesji jest tylko jedno nowe słowo i nic więcej, kroki idą po sobie. Ten wyjątek akceptujemy.

### Krok 1: Poznanie (`intro`)
- Karta jak tył dzisiejszej fiszki, widoczna od razu: duży znak w kratce 田字格, pinyin odsłonięty,
  🔊, znaczenie w wybranym języku i w drugim, zdanie z przykładu (pinyin zdania pod przyciskiem).
- Tag „nowe”. Jeden duży przycisk „Dalej”, bez oceny. Przy włączonym autoodczycie słowo jest czytane.

### Krok 2: Wybór z 4 (`choice`)
- Na górze znak w kratce. Pinyin jest zasłonięty jak na fiszce (z przyciskiem z boku), chyba że
  w Ustawieniach pinyin jest odsłaniany.
- Gdy ten sam znak ma w liście kilka haseł (得 ×3, 过, 还, 会, 长 …), pinyin jest odsłonięty od razu,
  bo tylko on mówi, o które znaczenie chodzi.
- 4 przyciski ze znaczeniami w wybranym języku: poprawne i 3 zmyłki.
- Zmyłki to inne słowa, wybrane jak w „znak z pinyinu” (funkcja `similarity`: wspólne znaki,
  podobny pinyin, ten sam poziom).
- Wykluczone są zmyłki o identycznym tekście znaczenia oraz znaczenia innych haseł z tym samym
  znakiem.
- Stuknięcie od razu ocenia: dobra odpowiedź robi się zielona, zła czerwona, a poprawna się
  podświetla. Po złej odpowiedzi trzeba stuknąć „Dalej”; po dobrej karta przechodzi sama po ok. 0,6 s.

### Krok 3: Kafelki (`build`, zwykły tryb)
- Na górze znaczenie w wybranym języku. Pod nim tyle pustych pól, ile znaków ma słowo (to też
  podpowiedź, np. 店 vs 商店).
- Kafelki ze znakami: znaki słowa i znaki-zmyłki, razem `max(6, długość + 4)`. Zmyłki się nie powtarzają,
  ale słowo z powtórzonym znakiem (妈妈, 常常, 刚刚 …) ma ten znak na dwóch kafelkach.
  Zmyłki pochodzą z podobnych słów (wspólny znak, podobny pinyin, ten sam poziom), więc wyglądają
  wiarygodnie.
- Stuknięcie kafelka wkłada go w następne wolne pole. Stuknięcie pola zwraca kafelek. Gdy wszystkie
  pola są pełne, apka sprawdza od razu.
- Dobrze: pola robią się zielone, pokazuje się pinyin i 🔊, potem „Dalej”.
  Źle: apka pokazuje poprawne słowo, a krok wraca później.
- Przycisk „Nie wiem” podaje odpowiedź i liczy się jako pomyłka.

### Zaliczenie słowa
- Po zaliczeniu kroku 3 (albo wpisania w trybie geniusz) apka woła istniejące
  `rateCard(key, rating)`: bez pomyłek ocena 3 (Dobrze), z pomyłkami 2 (Trudne).
- Tam dzieje się to co dziś: powstaje karta FSRS, rośnie licznik nowych słów dnia, a słowo znika
  z priorytetów.
- Zaliczone słowo nie wraca w tej samej sesji, nawet jeśli FSRS daje mu termin za 10 min, bo
  widziało już trzy kroki. Wróci w następnej sesji jako powtórka.

### Tryb geniusz
- Nowy przełącznik w Ustawieniach, w sekcji fiszek, pod „Fiszki w drugą stronę”: **Tryb geniusz**.
  Opis: „Każdą fiszkę odpowiadasz, wpisując znaki chińską klawiaturą”.
- Przy włączaniu pokazuje się instrukcja dodania klawiatury: Ustawienia iPhone'a → Ogólne →
  Klawiatura → Klawiatury → Dodaj nową → Chiński uproszczony → Pinyin – QWERTY.
- Nowe pole w ustawieniach: `genius: boolean`, domyślnie `false`. Synchronizuje się w chmurze
  razem z ustawieniami, bo ładowanie już łączy je z domyślnymi.
- Karta w trybie geniusz:
  - Na górze znaczenie w wybranym języku i puste pola na liczbę znaków.
  - Pole tekstowe (`lang="zh-Hans"`, bez autokorekty i wielkich liter) i przycisk „Sprawdź”.
  - Enter sprawdza, ale nie w trakcie wybierania znaków w klawiaturze pinyin (`isComposing`).
  - Przycisk „Podpowiedź” odsłania pinyin. Po jego użyciu najwyższa ocena to Trudne.
- Sprawdzanie odpowiedzi:
  - Najpierw usuwane są spacje i interpunkcja.
  - Poprawna jest odpowiedź równa słowu.
  - Poprawne jest też słowo bez końcowego 儿, gdy słowo ma co najmniej 3 znaki (一点儿 → 一点,
    ale nie 这儿 → 这).
  - Poprawne jest też inne słowo z listy o tym samym znaczeniu w wybranym języku (汉语/中文,
    星期日/星期天 …). Wtedy pokazuje się dopisek „Też dobrze. Tu chodziło o 汉语”.
  - „To samo znaczenie” oznacza, że zbiory części tłumaczenia (podział po „;” i „,”) są równe,
    niezależnie od kolejności: „shop; store” = „store; shop”.
  - Ta sama reguła obowiązuje przy kafelkach.
- Wynik sprawdzenia przy **powtórce**:
  - Dobrze: pokazuje się tył karty (jak dziś) i trzy przyciski: Trudne / Dobrze / Łatwe.
  - Źle: tył karty z poprawnym słowem i Twoją odpowiedzią, a pod nim „Dalej” i link
    „Uznaj mimo to” (na literówki i warianty).
  - Ocena Nie wiem zapisuje się dopiero po „Dalej”. „Uznaj mimo to” pokazuje te same trzy przyciski
    co przy dobrej odpowiedzi.
- Wynik sprawdzenia przy **nowym słowie** (krok 3 w trybie geniusz) działa jak kafelki: bez przycisków
  oceny.
  - Dobrze: po „Dalej” słowo jest zaliczone (patrz „Zaliczenie słowa”).
  - Źle: poprawne słowo, „Dalej”, a krok wraca później z pomyłką na koncie. Karta FSRS jeszcze
    nie powstaje.
  - „Uznaj mimo to” liczy ten raz jako dobrą odpowiedź.
- Powtórki w trybie geniusz: każda karta (`r` i `p`) jest pytana w ten sposób.
  - Przełącznik „Fiszki w drugą stronę” w trybie geniusz jest wyszarzony z dopiskiem, że każda
    fiszka już jest w tę stronę.
  - Nowe karty `p` wtedy nie powstają, a istniejące dalej są pytane.
  - Gdy w tej samej sesji ma być karta `r` i `p` tego samego słowa, kolejka bierze tylko `r`.
    Karta `p` zostaje na następny dzień, w którym nie spotka się z `r`. Dzięki temu nie trzeba
    dwa razy z rzędu wpisywać tego samego.
- Nowe słowa w trybie geniusz: poznanie → wybór z 4 → wpisywanie (zamiast kafelków).

### Przerwana sesja
- Kroki żyją tylko w sesji. Gdy użytkownik zamknie naukę po kroku 1 albo 2, słowo zostaje nowe
  i następnym razem zaczyna od poznania.
- Licznik nowych słów dnia rośnie dopiero przy zaliczeniu, więc się nie podwaja.
- Dzięki temu nie trzeba nowego klucza w IndexedDB ani reguły łączenia w chmurze.

### Cofanie
- Przycisk „Cofnij” cofa ostatni krok: przywraca poprzednią kolejkę.
- Jeśli tym krokiem było zaliczenie (ocena FSRS), cofa też ocenę przez istniejące `undoRate`.

## Pliki (orientacyjnie)
- `src/lib/learn.ts` (nowy):
  - typy kroków i wstawianie następnego kroku do kolejki;
  - `choiceOptions(word, words, rnd)`, `tileSet(word, words, rnd)`;
  - `acceptedAnswers(word, words, lang)`, `checkTyped(input, word, words, lang)`;
  - `gradeRating(mistakes, hinted)`.
- `src/lib/session.ts`: `QItem` dostaje `step`; `buildQueue` wstawia `intro` zamiast `isNew`.
- `src/screens/Study.tsx`: rozbić na komponenty kroków (`IntroCard`, `ChoiceCard`, `BuildCard`,
  `TypeCard`) i obecną fiszkę.
- `src/lib/types.ts`, `src/lib/defaults.ts`: `genius`.
- `src/screens/Settings.tsx`: przełącznik i instrukcja.
- `src/lib/actions.ts`: w trybie geniusz nie tworzyć kart `p`.
- `src/styles.css`: kafelki, pola, stany dobrze i źle (te same kolory co w ćwiczeniach).
- Testy:
  - unit: `learn.test.ts`;
  - e2e: poprawić `flows.spec.ts` i `cloud.spec.ts`, które dziś klikają „Pokaż odpowiedź” przy
    nowym słowie;
  - nowe e2e: trzy kroki z jedną pomyłką i tryb geniusz (wpisanie przez `fill`);
  - zrzuty na iPhone 15 i SE, jasny i ciemny.
- README: opis kroków i trybu geniusz.

## Zostawione budowniczemu
- Dokładne odstępy, animacje i teksty przycisków, w duchu obecnych ekranów.
- Jak dokładnie dobierać znaki-zmyłki, byle spełniały regułę „wiarygodne, nie układają innego
  słowa o tym samym znaczeniu”. Jeśli jednak ułożą słowo z listy o identycznym znaczeniu,
  odpowiedź jest uznana.
