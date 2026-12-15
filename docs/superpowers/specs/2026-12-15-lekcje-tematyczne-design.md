# Lekcje tematyczne i nowe zadania — projekt

## Po co
Użytkownik uczy się do HSK 3. Uznał, że całe HSK 1–2 trzeba powtórzyć (wszystkie 513 słów oznaczone „nie umiem”
14.12, bezpośrednio w chmurze). Nowe słowa szły dotąd w kolejności listy, czyli alfabetycznie, co „jest bez sensu”.
Chce lekcji tematycznych, nauki „sensowniejszej”, z zadaniami jak w innych apkach (Duolingo, HelloChinese), w tym
zdaniami ze słowami poznanymi wcześniej („ułóż zdanie”). Lekcje mają zostać podobnej długości (ok. 3 minuty).

Zatwierdzone przez użytkownika: wariant A i pięć nowych zadań.

## Cele
1. **Tematy.** Wszystkie 1013 słów podzielone na tematy (48 tematów; większe dzielone na części do 20 słów).
   Tematy idą od codziennych do abstrakcyjnych. W temacie najpierw HSK 1–2, potem HSK 3 (wariant A).
2. **Lekcja = jeden temat.** Nowe słowa lekcji (do 5) pochodzą z jednego tematu. Koniec tematu może dać krótszą
   lekcję (np. 2 słowa): dopełniają ją zadania utrwalające. Słowa „ucz teraz” z listy słów idą przed tematami, jako
   osobna grupa „Wybrane słowa”.
3. **Temat widać:** na „Dziś” (następna lekcja: temat, skład, czas), w lekcji (podpis pod paskiem) i na ekranie końca
   (ile słów tematu już poznanych).
4. **Pięć nowych zadań:**
   - *Ułóż zdanie*: zdanie po polsku, kafelki z chińskimi wyrazami.
   - *Co znaczy to zdanie*: zdanie po chińsku (pinyin do odsłonięcia, wymowa), wybór polskiego tłumaczenia z 3.
   - *Uzupełnij zdanie*: zdanie z luką, wybór słowa z 4.
   - *Dopasuj pary*: 5 znaków do 5 znaczeń.
   - *Wybierz pinyin*: znak i 4 zapisy różniące się tonami.
   Obecne zostają: poznanie, wybór z 4, kafelki, fiszka, wpisywanie (tryb geniusz).
5. **Powtórki w różnych formach.** Powtórka w lekcji to jedno z zadań, zależnie od tego, jak świeże jest słowo:
   - świeże (odstęp ≤ 1 dzień): wybór z 4 albo wybierz pinyin,
   - młode (2–6 dni): kafelki albo uzupełnij zdanie,
   - dojrzałe (≥ 7 dni): fiszka, ułóż zdanie albo co znaczy to zdanie.
   Karta w drugą stronę: kafelki. Tryb geniusz: wpisywanie (bez zmian). Ocena FSRS jak dziś: przy pierwszej odpowiedzi.
6. **Zadania utrwalające na koniec lekcji** ze słowami poznanymi wcześniej (najpierw z tego samego tematu, potem
   ostatnio powtarzane): dopasuj pary + ułóż zdanie. Krótsza lekcja (mniej niż 5 nowych słów) dostaje o tyle więcej
   zadań, ile brakuje słów. Zadania utrwalające nie zmieniają harmonogramu powtórek. Zła odpowiedź wraca, aż będzie
   dobra (jak wszystko w lekcji).
7. **Długość jak dziś:** lekcja z nowymi słowami ma do 6 powtórek (było 8) i 2 zadania utrwalające; lekcja samych
   powtórek do 15.
8. **Zdania tylko zrozumiałe:** w zadaniach ze zdaniem każde słowo zdania to słowo docelowe, słowo z kartą
   (poznane) albo słowo z HSK 1–2. Ułóż zdanie: 4–10 wyrazów.

## Poza zakresem
- Ćwiczenia ze słuchu („posłuchaj i wybierz”): użytkownik ich nie wybrał na początku. Do dodania na życzenie.
- Filtr tematów na ekranie „Słowa”, wybór tematu ręcznie.
- Zmiana kroków nowego słowa (poznanie → wybór → kafelki zostaje).

## Ograniczenia
- Synchronizacja: nowe pola tylko w lokalnych kluczach (`lesson`, `plan`), nic nowego w `persist()`
  (kolumna `state.key` ma CHECK na 7 kluczy).
- Plakietka, „Dziś” i przypomnienie liczą lekcje tak samo. Service worker nie ma listy słów: aplikacja zapisuje
  w `plan` liczbę lekcji z nowymi słowami na dziś; gdy plan jest z poprzedniego dnia, SW szacuje ⌈nowe/5⌉.
- Zapisana lekcja w starym formacie (bez tematu i nowych pól) musi się wznowić bez błędu.
- Preact 11 nie dopisuje px do stylów inline.

## Podejścia (rozważone)
- **A (wybrany):** tematy mieszane, w temacie HSK 1–2 przed HSK 3.
- B: najpierw całe HSK 1–2 tematami, potem HSK 3 — odrzucony przez użytkownika.
- Lekcje przechodzące przez granicę tematu (zawsze 5 słów) — odrzucone: mieszają tematy, a to jest główna prośba.

## Decyzje projektanta (do zmiany)
- Podział na tematy zrobiony raz (klasyfikacja słów przez model, sprawdzona skryptem), zapisany w repo:
  `scripts/topics-taxonomy.json` (lista i kolejność), `scripts/topics-assign.json` (słowo → temat),
  wynik `src/data/topics.json`.
- Kolejność w temacie: poziom, potem numer słowa.
- Dopasuj pary kończy się po dopasowaniu wszystkich; pomyłki tylko migają (jak w Duolingo), zadanie zalicza się zawsze.
- Ułóż zdanie bez kafelków-pułapek (jak w obecnym ćwiczeniu); „Moja wersja też jest poprawna” zostaje.
- Pasek: każde zadanie inne niż nowe słowo = 1 jednostka.
- Czas lekcji: 25 s na nowe słowo, 9 s na powtórkę, 15 s na zadanie utrwalające.
