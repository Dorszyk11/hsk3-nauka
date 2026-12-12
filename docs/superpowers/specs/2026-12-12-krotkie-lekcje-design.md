# Krótkie lekcje z celem na dziś — projekt

Data: 2026-12-12. Zatwierdzone przez użytkownika („dobra” + dwa dopiski: plakietka na ikonie, złe odpowiedzi wracają do skutku).

## Po co

Użytkownik nie widzi postępu. Dane z chmury (12.12, 15:26–15:37): z 10 nowych słów zaliczył 2, resztę czasu zajęło
6 słów z wczoraj w stanie „nauka”. 比较 i 比如 dostały „Nie wiem” po 6–7 razy. Przyczyny w apce:

- FSRS z krokami minutowymi: w nauce „Nie wiem” = 1 min, „Trudne” = 6 min, „Dobrze” = 10 min; słowo wychodzi z pętli
  dopiero po dwóch „Dobrze” z rzędu;
- każdy powrót dokłada kartę do licznika „5 / 30”, więc licznik prawie nie rusza;
- 10 minut po końcu sesji te same słowa znów są do powtórki: „Ucz się” wygląda jak start od nowa;
- wyjście w trakcie kasuje kroki nowych słów.

Cel: krótkie lekcje, jasny cel dnia, widoczny postęp, nowe słowa wracają, żeby się utrwaliły.

## Co budujemy

1. **Lekcja**: do 5 nowych słów (poznanie → wybór z 4 → kafelki/wpisanie) i do 8 powtórek; lekcja samych powtórek ma
   do 15. Około 3 minut.
2. **Cel na dziś** na ekranie „Dziś”: liczba lekcji (zrobione + zostałe) jako segmenty paska, „Lekcja 2 z 3”, co
   zostało (nowe słowa, powtórki), przycisk „Ucz się · lekcja N” albo „Dokończ lekcję N”. Po celu: „Cel na dziś
   zrobiony” i „Dodatkowa lekcja” (5 nowych słów ponad plan, bez powtórek).
   Liczba zostałych lekcji: `ceil(nowe/5)` lekcji z nowymi słowami, każda bierze do 8 powtórek; nadwyżka powtórek
   daje lekcje po 15. Lekcja w toku liczy się jako 1, a jej słowa nie liczą się drugi raz.
3. **Pasek lekcji** zamiast „5 / 30”: gruby, tylko do przodu. Jednostki: nowe słowo = 3 (każdy zaliczony krok +1),
   powtórka = 1 (+1, gdy odpowiedź dobra). Pomyłka nie dodaje jednostki i nie cofa paska. Pasek pełny = koniec lekcji.
4. **Zła odpowiedź wraca do skutku** (dopisek użytkownika): lekcja nie kończy się, póki każde słowo nie dostanie
   dobrej odpowiedzi. Krok nowego słowa wraca ten sam. Fiszka z „Nie wiem” wraca jako wybór z 4 (kierunek 汉字 →
   znaczenie) albo kafelki (karta „w drugą stronę”); w trybie geniusz jako wpisywanie. Ocena FSRS zapada przy
   pierwszej odpowiedzi; powroty jej nie zmieniają.
5. **Zapis lekcji**: kolejka, pasek i wynik zapisują się na urządzeniu po każdej karcie. „Ucz się” tego samego dnia
   nauki (od 4:00) wraca do tej samej karty. Nowy dzień: zapis przepada (niezaliczone nowe słowa zaczną od poznania).
6. **Powtarzanie bez pętli minutowych**: FSRS bez kroków krótkoterminowych (najkrócej 1 dzień); powtórki w ciągu dnia
   robi lekcja. Każde nowe słowo wraca następnego dnia (termin przycięty do 4:00 następnego dnia nauki).
7. **Słowa w nauce wracają jako ćwiczenia**: karta „młoda” (stan ≠ powtórka albo odstęp < 7 dni) pojawia się jako
   ćwiczenie oceniane przez apkę: odstęp ≤ 1 dzień (ostatnio „Nie wiem”) → wybór z 4, inaczej kafelki; karta
   „w drugą stronę” → kafelki. Dobra odpowiedź = „Dobrze”, zła = „Nie wiem” i powrót do skutku. Starsze słowa: fiszka
   jak dotąd. Tryb geniusz bez zmian: każda powtórka to wpisywanie.
8. **Koniec lekcji**: lista nowych słów z lekcji (znak, pinyin, znaczenie) z dopiskiem, że wrócą jutro, wynik
   powtórek, segmenty dnia i „Następna lekcja” albo „Cel na dziś zrobiony”.
9. **Plakietka na ikonie** (dopisek użytkownika): liczba lekcji zostałych na dziś (z lekcją w toku). Ustawiana przy
   wyjściu z apki i przez wieczorne przypomnienie (service worker liczy to samo z IndexedDB). Treść przypomnienia
   mówi o lekcjach („Na dziś: 2 lekcje po ok. 3 minuty”, „Dokończ lekcję”).

## Poza zakresem

- Liczba nowych słów dziennie zostaje w Ustawieniach (u użytkownika ręcznie 10).
- Zapis lekcji i licznik lekcji nie idą do chmury (tylko na urządzeniu): nie trzeba zmieniać bazy.
- Bez punktów, serii lekcji, animacji nagród.

## Decyzje projektanta (do sprawdzenia)

- Rozmiar lekcji 5 nowych / 8 powtórek / 15 w lekcji powtórek; czas „ok. N min” liczony 25 s na nowe słowo i 8 s na
  powtórkę.
- Powtórki w lekcji: wszystko z terminem przed końcem dnia nauki (jak licznik „Dziś”), od najstarszych.
- Karta „w drugą stronę” (ustawienie produkcji) powstaje przy pierwszej ocenie słowa z terminem na następny dzień.
- Stare karty w stanie „nauka” (6 słów użytkownika) idą do najbliższej lekcji jako wybór z 4.
- Wznowiona lekcja pomija karty zmienione w międzyczasie (np. z chmury): nowe słowo, które ma już kartę, i powtórkę,
  która nie jest już do zrobienia dziś.
