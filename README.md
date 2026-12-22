# GUMed Schedule

[Demonstracja na GitHub Pages](https://doktorfarm.github.io/gumed-schedule/)

Aplikacja służy do testów na danych fikcyjnych. Wybór roli zmienia widok w karcie przeglądarki. Dane są wspólne dla kont demonstracyjnych w ramach jednego profilu przeglądarki i adresu strony. Nie wprowadzaj rzeczywistych danych osobowych ani medycznych. Zapisane terminy można przywrócić do stanu początkowego w profilu, co usuwa lokalne zmiany.

## Uruchomienie

Użyj Node.js 22.12 lub nowszego, wykonaj `npm ci`, potem `npm run dev`. Polecenie `npm run build` sprawdza TypeScript i tworzy katalog dist. Zmiany na main uruchamiają GitHub Actions.

Polecenie `npm test` samo uruchamia serwer i wszystkie testy przeglądarkowe z katalogu tests w odizolowanych kontekstach Chromium. Jeden test uruchomisz przez `npm test -- fixes`. Przeglądarkę zainstaluj raz poleceniem `npx playwright install chromium` albo wskaż ją zmienną CHROMIUM_PATH. Zegar testowy jest niezależny od aktualnej daty. Testy zmieniają tylko lokalne dane demo.

## Przepływy

- Konto demonstracyjne otwiera się bez hasła. Własne konto (student lub pracownik) zakłada się pod adresem `#signup`, a loguje pod `#signin`. Ma własną grupę, fakultety, przeczytane powiadomienia, zdjęcie i ustawienia. Plan zajęć jest wspólny z kontami demo.
- Profil pokazuje podsumowanie tygodnia, przedmiotów i budynków, a zakładka Ustawienia dane konta i wygląd.
- Student wybiera grupę w ustawieniach profilu. Dodanie terminu fakultetu dotyczy tylko osobistego planu.
- Pracownik otwiera szczegóły zajęć i składa uzasadniony wniosek. Nowe terminy własnych fakultetów zgłasza z listy fakultetów.
- Administrator w zakładce Wnioski może połączyć szkice. Publikacja po podglądzie nadaje zestawowi numer wersji. Odrzucenie nie zmienia kalendarza.
- Adresy do map są opcjonalne. Administrator wpisuje zweryfikowany adres w module Kampus i oznacza go jako zweryfikowany. Trasa piesza na najbliższe zajęcia jest na stronie Kampus. Jedna pozycja katalogu oznacza jedną salę. Dla kolejnej sali w tym samym budynku użyj osobnej nazwy.
- Eksport ICS zachowuje godziny warszawskie przez zapis momentów w UTC. Zajęcia asynchroniczne są całodniowe. Semestr zimowy demo obejmuje październik–luty, letni marzec–wrzesień. Eksport jest jednorazowy.

## Wygląd

Każdy budynek ma jeden kolor we wszystkich widokach, a numer sali wygląda jak tabliczka na drzwiach. Dzień i tydzień są rysowane w skali czasu. Kolory, czcionki i elementy wspólne są w style.css, widoki aplikacji w app.css, a siatka godzin w timetable.tsx. Każda strona ma własny adres (na przykład `#/Calendar`), więc działają przycisk Wstecz i odświeżanie.

## Granice demonstracji

Wszystkie widoki korzystają z React i TypeScript w trybie strict. Warstwa domenowa i zapis danych znajdują się w domain.ts, dane demonstracyjne w demo.ts, a teksty interfejsu w locales/pl.ts i locales/en.ts. Brak polskiego tekstu zatrzymuje kompilację. Polskie odpowiedniki nazw demonstracyjnych (zajęcia, budynki, kierunki) są w locales/names.ts; nazwy wpisane przez użytkownika pozostają bez zmian. Pliki locales/nb.ts, sv.ts, it.ts i de.ts są niepełne i nieużywane. Testy przeglądarkowe pozostają skryptami JavaScript. Dane są przechowywane lokalnie. Konta zakładane w aplikacji są zapisane tylko w przeglądarce (auth.ts, hasło jako skrót PBKDF2). To wygoda, a nie zabezpieczenie: kto ma dostęp do przeglądarki, ma dostęp do danych. Asystent rozumie polecenia dodania, przeniesienia i odwołania zajęć po polsku i angielsku (commands.ts). Rozpoznaje je według stałych reguł, bez modelu językowego, i tylko wypełnia formularz. Pracownik wysyła wniosek, a zajęcia trafiają do planu po publikacji przez administratora. Brak uwierzytelniania serwerowego, synchronizacji między urządzeniami, wysyłki push i e-mail. Plik auth.ts jest punktem integracji z prawdziwym systemem logowania. Przed użyciem uczelnianym konieczne są serwerowe uprawnienia, transakcje, zweryfikowane dane i audyt dostępności.
