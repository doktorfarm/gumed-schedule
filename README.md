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
- Pracownik otwiera szczegóły zajęć i wybiera „Zmień salę”, „Przenieś” albo „Odwołaj”. Każda z tych akcji ma krótki formularz: tylko potrzebne pola i powód, który można wybrać jednym naciśnięciem. Lista sal od razu pokazuje, które są wolne. Zmiana może objąć też późniejsze zajęcia z serii, a minione zostają bez zmian. Pozostałe dane zmienia się w pełnym formularzu („Zmień inne dane”). Nowe terminy własnych fakultetów dodaje z listy fakultetów.
- Zakładka Zmiany ma dwie części: „Do zrobienia” i „Zakończone”. Każda otwarta zmiana mówi zwykłym zdaniem, co się dzieje, i ma jeden główny przycisk. Przy konflikcie „Znajdź wolną salę lub termin” pokazuje wolne miejsca, a wybór od razu publikuje zmianę. Poprzednia wersja zmiany znika wtedy z listy.
- Aplikacja nie używa słów „planista” ani „administrator”. Osoba z dostępem do wszystkich zajęć widzi „Cały plan”, a w rolach demo jest to „Pracownik, cały plan”. W tym pliku i w bazie te nazwy zostają.
- Administrator w zakładce Zmiany może połączyć szkice. Publikacja po podglądzie nadaje zestawowi numer wersji. Odrzucenie nie zmienia kalendarza.
- Pięć budynków z wersji demonstracyjnej ma adresy prawdziwych budynków GUMed (`buildings` w `demo.ts`). Administrator może w module Kampus wpisać inny adres i oznaczyć go jako zweryfikowany. Mapa na stronie Kampus (`campus.tsx`, `mapView.tsx`, Leaflet i kafelki OpenStreetMap) pokazuje te budynki i przejścia między zajęciami. Drogi i czasy są w `walks.ts`, policzone z chodników w OpenStreetMap. Budynek z innym adresem niż w `buildings` nie ma pinezki. Ta sama mapa jest w oknie „Lokalizacja”, które otwiera „Jak dojść”, wyszukiwarka i lista budynków; przy zajęciach pokazuje też drogę z poprzednich zajęć. Jedna pozycja katalogu oznacza jedną salę. Dla kolejnej sali w tym samym budynku użyj osobnej nazwy.
- Zmiany w tej zakładce są pogrupowane według statusu, z kolorową etykietą i liczbą przy każdej grupie.
- Start pokazuje kartę „Moje zajęcia” (Dzisiaj, Następne) i plan z przełącznikiem Dzień, Tydzień, Miesiąc oraz przyciskiem „Dzisiaj”.
- Dużą kartę z salą na Start widzi tylko student. Pracownik ma jeden wiersz z następnymi zajęciami, które prowadzi, a osoba z całym planem od razu konflikty, szkice i zadania.
- Pole na dole Kalendarza (commandBar.tsx, klawisz „/”) szuka zajęć, dni i wolnych sal, zawęża widok i przyjmuje polecenia, np. „przenieś Fizjologię na czwartek”. Polecenie tylko wypełnia formularz. Reguły są stałe (commands.ts), bez modelu AI, a inne pytania trafiają do Asystenta.
- Filtry (filters.tsx) to listy sal, prowadzących i grup z polami wyboru. Jedna z list nadaje zajęciom kolory.
- Pracownicy mają obok Dnia i Tygodnia panel „Do ułożenia” (tray.tsx): zajęcia w konflikcie, bez sali i odłożone do przeniesienia. Karty przeciąga się na kalendarz. Odłożone zajęcia pamięta tylko karta przeglądarki i nic się nie zmienia, dopóki nie trafią na nowy termin. Na telefonie panelu nie ma.
- Asystent odpowiada kartami zajęć, które otwierają szczegóły. Polecenia zmiany otwierają te same krótkie formularze.
- Na telefonie i tablecie język zmienia się w profilu, na komputerze pod menu.
- Eksport ICS zachowuje godziny warszawskie przez zapis momentów w UTC. Zajęcia asynchroniczne są całodniowe. Semestr zimowy demo obejmuje październik–luty, letni marzec–wrzesień. Eksport jest jednorazowy.

## Konflikty

Reguły są w conflicts.ts: ta sama sala, ten sam prowadzący albo wspólna grupa w nakładających się godzinach. To stałe reguły, nie model AI, więc wynik jest natychmiastowy i zawsze taki sam. Formularz zajęć, formularz wypełniony przez asystenta, przeniesienie w kalendarzu i kopiowanie tygodnia sprawdzają konflikt po każdej zmianie pola. Przy konflikcie formularz podpowiada do trzech wolnych sal i terminów (8:00–20:00, do dwóch tygodni naprzód); jedno naciśnięcie wpisuje je do formularza. Pojemność sal nie jest znana, więc nie jest sprawdzana.

Pracownik zmienia własne zajęcia bez zatwierdzania: zmiana bez konfliktu od razu wchodzi do planu i do powiadomień, a jej autor lub administrator może ją cofnąć. Zmiana z konfliktem czeka poza planem. Opublikuje ją autor albo administrator, gdy konflikt zniknie, a autor może ją też wycofać. Administrator zapisuje swoje zmiany jako szkice i publikuje je sam. Formularz ostrzega też o innych zmianach, które czekają na decyzję. Fakultety nie blokują grup, bo student wybiera je sam i dostaje ostrzeżenie przy dodawaniu do planu.

## Układanie całego planu

Opiekun roku i osoba z dostępem do całego planu mają w Kalendarzu widok „Układanie” (arrange-view.tsx, reguły w arrange.ts). Zajęcia przeciąga się na siatkę grup, sal albo prowadzących, a kolizje widać przed upuszczeniem. Na telefonie dotyka się zajęć i wybiera wolny termin lub salę. Zmiany zostają w karcie przeglądarki, dopóki nie zapisze się ich jako jednego szkicu w zakładce Zmiany; stamtąd publikuje się je tak jak inne. Szkicu z konfliktem nie da się zapisać z tego widoku.

Wymogi (godziny przedmiotu w semestrze, osoby w grupach, miejsca i rodzaje sal, przerwa na posiłek) wpisuje się w tym samym widoku. Są częścią ustawień wspólnego planu, więc nie potrzebują osobnej migracji. Czas dojścia pochodzi z walks.ts. Niespełniony wymóg tylko ostrzega: serwer sprawdza wyłącznie konflikty z conflicts.ts. Role demo mają przykładowe wymogi, wspólny plan zaczyna bez nich.

### „Ułóż za mnie”

Ten sam widok proponuje miejsca dla brakujących zajęć z wymogów i dla zajęć w konflikcie (solver.ts). To stałe reguły w stałej kolejności, nie model AI: ten sam plan daje zawsze tę samą propozycję. Propozycja obejmuje resztę semestru. Proponowane zajęcia nigdy nie łamią reguł z conflicts.ts ani wpisanych wymogów; gdy to niemożliwe, zostają poza planem z podanym powodem. Po przyjęciu trafiają do tych samych niezapisanych zmian co przeciągnięte zajęcia, więc publikuje się je jednym szkicem (najwyżej 400 zajęć, tyle przyjmuje serwer).

Potem solver.ts poprawia cały plan: przesuwa po jednej serii, a gdy to nie pomaga, po dwie naraz, dopóki maleje suma okienek, godzin po 16:00, przejść, dni na uczelni i dni dłuższych niż 6 godzin. Każde przesunięcie ma swój koszt, więc zajęcia zmieniają miejsce tylko przy wyraźnym zysku, zawsze w tym samym tygodniu i najwcześniej za 7 dni. Egzaminy, testy i fakultety bez konfliktu zostają. Sale zamienia tylko wtedy, gdy obie są opisane w wymogach, a rodzaj zajęć, dla którego są osobne sale, trafia tylko do nich. Widok pokazuje sumy przed i po oraz powód każdego przesunięcia; poprawianie można wyłączyć jednym polem. Liczenie idzie krótkimi krokami, więc strona się nie zawiesza.

Założenia: poniedziałek–piątek, 8:00–20:00, bez świąt ustawowych, nowe zajęcia najwcześniej za 7 dni, w miarę możliwości co tydzień o tej samej porze i w tej samej sali. Aplikacja nie zna ferii, sesji, dni rektorskich ani dostępności prowadzących. Każda propozycja wymienia, czego nie dało się sprawdzić.

## Wspólny plan

Wszystkie konta widzą jeden plan z serwera (cloud.ts, supabase/migrations). Role demo mają własny plan w przeglądarce i nigdy nie zapisują na serwerze. Zmiany innych osób pojawiają się w ciągu około 20 sekund albo po powrocie do karty. Bez połączenia widać kopię z ostatniej wizyty, ale nie można nic zmienić.

Serwer sam sprawdza konflikty, właściciela zajęć i to, czy zmiana nie opiera się na starym planie, więc dwie osoby nie zajmą tej samej sali. Reguły konfliktów są w conflicts.ts i w migracji: zmieniaj je razem. Konto pracownika zmienia własne zajęcia dopiero po podaniu kodu pracownika. Kody ustawia się w bazie, zapisane są tylko ich skróty:

```sql
insert into private.staff_code (kind, hash)
values ('staff', sha256(convert_to('KOD-WIELKIMI-LITERAMI', 'UTF8')))
on conflict (kind) do update set hash = excluded.hash;
```

Prawo do układania planu nie ma kodu. Nadaje się je po nazwisku na stronie „Opiekunowie lat” (coordinators.tsx, zasady w years.ts i w migracji `…_years.sql`: zmieniaj je razem).

- **Opiekun roku** układa jeden rok i kierunek (PL albo EN) w jednym roku akademickim. Rok może mieć kilka osób z tymi samymi prawami. Prawo wygasa samo 30 września i nigdy się nie odnawia. Od czerwca strona prosi o potwierdzenie opiekunów na następny rok i podpowiada obecnych.
- **Cały plan** ma administrator i osoby, którym go nada, na przykład sekcja planowania. Zmieniają one wszystkie lata i potwierdzają opiekunów, ale nie nadają „Całego planu” innym.

Opiekun to nadal prowadzący: przełącza się między „Moje zajęcia” i „Plan roku”. Do którego roku należą zajęcia, decydują ich grupy i data, a nie pola „Rok” i „Kierunek”. Zajęcia innych lat opiekun tylko ogląda. Zajęcia kilku lat wchodzą do planu, gdy zgodzi się opiekun każdego z nich. W wymogach opiekun zmienia przedmioty i grupy swoich lat; sale, przerwy i semestry są wspólne. Wymogi przedmiotów wpisuje się osobno na każdy rok akademicki.

Osoba, która nie uczy, wybiera przy zakładaniu konta „Nie prowadzę zajęć”.

Administratora też wyznacza się w bazie: `update public.profiles set role = 2 where id = '…';`. Pusty plan wypełnia `node supabase/seed.mjs RRRR-MM-DD`.

Konto pracownika jest przypisane do prowadzącego w chwili podania kodu. Potem zmienia to tylko baza: `update public.profiles set teacher = '…' where id = '…';`. Jeden prowadzący ma jedno konto z kodem pracownika. Po pięciu błędnych kodach trzeba odczekać godzinę. Kod powinien być losowy i mieć co najmniej 12 znaków.

## Bezpieczeństwo

Zasady i lista kontrolna przed każdą zmianą są w SECURITY.md. Zbudowana strona ma politykę CSP (vite.config.js): nowy zewnętrzny adres trzeba tam dopisać, inaczej przeglądarka go zablokuje. Serwer deweloperski jej nie ma, sprawdza ją test `policy`.

## Kontrola przepływów

Agent `flow-checker` (.claude/agents) przechodzi aplikację jako każda rola na komputerze i telefonie, porównuje ją z przykładami z Mobbin i pisze raport. W Claude Code napisz: „Użyj agenta flow-checker i sprawdź przepływ wniosków”. Sam przebieg bez agenta uruchomisz przez `npm run flow` albo `npm run flow -- request`; zrzuty i report.json trafiają do katalogu .flow. Porównanie z Mobbin wymaga połączonego konta Mobbin (plan Pro, Team lub Enterprise).

## Wygląd

Każdy budynek ma jeden kolor we wszystkich widokach, a numer sali wygląda jak tabliczka na drzwiach. Dzień i tydzień są rysowane w skali czasu. Kolory, czcionki i elementy wspólne są w style.css, widoki aplikacji w app.css, a siatka godzin w timetable.tsx. Każda strona ma własny adres (na przykład `#/Calendar`), więc działają przycisk Wstecz i odświeżanie.

## Granice demonstracji

Wszystkie widoki korzystają z React i TypeScript w trybie strict. Warstwa domenowa i zapis danych znajdują się w domain.ts, dane demonstracyjne w demo.ts, a teksty interfejsu w locales/pl.ts i locales/en.ts. Brak polskiego tekstu zatrzymuje kompilację. Polskie odpowiedniki nazw demonstracyjnych (zajęcia, budynki, kierunki) są w locales/names.ts; nazwy wpisane przez użytkownika pozostają bez zmian. Pliki locales/nb.ts, sv.ts, it.ts i de.ts są niepełne i nieużywane. Testy przeglądarkowe pozostają skryptami JavaScript. Dane ról demo są przechowywane lokalnie. Konta są na serwerze Supabase we Frankfurcie (auth.ts), więc działają na każdym urządzeniu. Klucz w auth.ts jest publiczny z założenia: reguły dostępu w supabase/migrations pozwalają każdemu czytać i zmieniać tylko własny profil. Konta założone wcześniej w przeglądarce przenoszą się przy pierwszym logowaniu tym samym e-mailem i hasłem. Plan, zmiany i wybrane fakultety kont są wspólne na serwerze (sekcja Wspólny plan). Brak odzyskiwania hasła, powiadomień push i e-mail. W Supabase trzeba wyłączyć „Confirm email” (Authentication, Sign In / Providers) albo podłączyć własny SMTP. Darmowy projekt zatrzymuje się po tygodniu bez użycia. Testy używają zastępczego serwera z tests/lib/supabase.mjs, który uruchamia prawdziwe migracje w Postgresie w pamięci (PGlite). Przed użyciem uczelnianym konieczne są serwerowe uprawnienia, transakcje, zweryfikowane dane i audyt dostępności.
