# Jedna lekcja dziennie i ratowanie serii — projekt

Data: 2026-12-16. Prośba użytkownika: „nie podoba mi się to, że są teraz 4 lekcje dziennie, ma być jedna, i daj
możliwość uratowania streaku, robiąc wczorajszą lekcję”.

## Skąd były 4 lekcje
Limit 10 nowych słów dziennie dawał 3 lekcje po 4 słowa, a 25 zaległych powtórek (po 6 na lekcję) dokładało czwartą.

## Co budujemy
1. **Cel dnia = jedna lekcja**: następna porcja tematu (do 5 słów) i do 15 powtórek (było 6), ok. 5 minut.
   Ponad 30 zaległych powtórek: lekcja z samych powtórek, do 25.
2. **Dodatkowa lekcja** na życzenie po celu: ten sam skład co zwykła. Nie zmienia celu ani plakietki.
3. **Ratowanie serii**: gdy wczoraj nic, a przedwczoraj seria trwała, „Dziś” pokazuje na górze „Zrób wczorajszą
   lekcję”. Trzeba ją skończyć. Jej oceny nie zaliczają dzisiaj, inaczej jedna lekcja co drugi dzień dawałaby pełną
   serię. Wieczorne przypomnienie też o tym mówi.
4. Znika ustawienie „Nowe słowa dziennie” i tempo liczone z daty egzaminu: przy jednej lekcji nie mają na co wpływać.

## Dlaczego takie limity (symulacja FSRS, 977 słów, 12% pomyłek)
| powtórek w lekcji | największa kolejka | lista kończy się po |
|---|---|---|
| 6 (jak dotąd) | 604 | 221 dniach, ale z zaległościami |
| 15 | 302 | 221 dniach, ale z zaległościami |
| 15 i dzień samych powtórek powyżej 30 | 61 | 333 dniach |

Koszt: wolniej niż 10 słów dziennie. Kto chce szybciej, robi dodatkowe lekcje.

## Dane
- Ratowanie: wpis `{ kind: 'rescue', day, from, t }` w `exlog` (synchronizowany, bez zmiany bazy: `state.key` ma CHECK).
- Lekcja w toku ma pole `rescue`; `plan` dla service workera to tylko liczba słów w kolejce.
- Stare pola `newMode` i `newPerDay` w zapisanych ustawieniach są ignorowane.

## Rozważone
- Jedna długa lekcja z 10 słowami: odrzucona, 12.12 użytkownik wybrał krótkie lekcje.
- „Zamrożenie” serii bez nauki: odrzucone, prośba mówi o zrobieniu wczorajszej lekcji.
