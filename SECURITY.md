# Bezpieczeństwo

Lista opiera się na [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/) i [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/). OWASP to wskazówki, nie certyfikat. Wymagania formalne ustala dział IT uczelni i inspektor ochrony danych.

## Zgłoszenie błędu

Nie opisuj luki w publicznym zgłoszeniu. Napisz prywatnie do właściciela repozytorium.

## Przed każdą zmianą

**Uprawnienia** ([Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html))

1. Każda nowa tabela ma włączone RLS i jawne `grant` tylko na potrzebne kolumny.
2. Zmiana wspólnego planu idzie przez funkcję w bazie, która sama sprawdza, kto pyta. Ukryty przycisk nie jest zabezpieczeniem.
3. Funkcja `security definer` ma `set search_path = ''` i `revoke execute … from public, anon`.
4. Test w tests/shared.mjs sprawdza też odmowę: student, inny prowadzący, opiekun innego roku, osoba bez konta.

**Dane wejściowe** ([Input Validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [XSS](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html))

1. Baza sprawdza typ, długość i zakres każdego pola. Formularz tylko pomaga.
2. Teksty użytkowników wyświetla React. Nie używaj dla nich `innerHTML` ani `dangerouslySetInnerHTML`.
3. Linki zaczynają się od `https://` lub `http://`.

**Sesje i hasła** ([Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html))

1. Hasła i sesje obsługuje Supabase. Nie zapisuj haseł w aplikacji.
2. Sesja zostaje w karcie, chyba że osoba zaznaczy „Nie wylogowuj mnie”.
3. Komunikat błędu nie pokazuje szczegółów serwera.

**Pliki** ([File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html))

1. Zdjęcie jest rysowane od nowa jako mały JPEG, więc oryginalny plik nie trafia na serwer.
2. Baza przyjmuje tylko JPEG, PNG i WebP do 100 KB.

**Sekrety** ([Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))

1. W repozytorium jest tylko klucz `sb_publishable_…`. Klucze `sb_secret_…` i `service_role` nigdy tu nie trafiają.
2. Kod pracownika jest losowy, a w bazie jest tylko jego skrót. Prawa do roku i całego planu nadaje się po nazwisku, bez kodu.

**Biblioteki i publikacja** ([Vulnerable Dependency Management](https://cheatsheetseries.owasp.org/cheatsheets/Vulnerable_Dependency_Management_Cheat_Sheet.html))

1. Nowa biblioteka tylko wtedy, gdy jest potrzebna. `npm audit` nie może zgłaszać poważnych luk.
2. Akcje GitHub są przypięte do konkretnego commitu.
3. Zmiana trafia na main przez pull request z zielonymi testami.

## Raz na kwartał

1. Supabase, Advisors, Security: przejrzyj ostrzeżenia.
2. Sprawdź, kto ma dostęp do całego planu: `select id, name, role, planner from public.profiles where role = 2 or planner;`. Przejrzyj też stronę „Opiekunowie lat”.
3. Zmień kod i odbierz dostęp osobom, które odeszły.
4. Zrób kopię bazy i sprawdź, czy da się ją odtworzyć.

## Gdy coś się stanie

1. Zmień kod w bazie i odbierz dostęp podejrzanemu kontu.
2. Zapisz godzinę i to, co widać w logach Supabase.
3. Jeśli mogły wyciec dane osobowe, od razu powiadom inspektora ochrony danych. Administrator danych ma 72 godziny na zgłoszenie do UODO ([art. 33 RODO](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).
