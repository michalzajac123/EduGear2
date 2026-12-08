# SECURITY.md – Audyt i Zabezpieczenia Aplikacji EduGear

Dokument podsumowuje analizę bezpieczeństwa aplikacji **EduGear – System Rezerwacji Sprzętu Szkolnego**, zidentyfikowane podatności oraz wdrożone zabezpieczenia przygotowujące projekt do wzajemnego testowania.

---

## 1. Analiza obszarów bezpieczeństwa

### A. Walidacja danych
- **Walidacja po stronie serwera niezależna od klienta:** Wszystkie punkty końcowe API weryfikują typ, format, długość i dozwolone wartości w middleware (`server/middleware/validate.js`).
- **Ochrona przed wstrzykiwaniem niebezpiecznych URL i XSS:** Dodano walidację adresu `imageUrl` (`isValidHttpUrl` – akceptowane są wyłącznie protokoły `http://` i `https://`, odrzucane `javascript:` i `data:`), sanityzację pól tekstowych (usuwanie `<` i `>`) oraz walidację aktualizacji sprzętu (`validateEquipmentUpdate`) i statusów (`validateStatusUpdate`).
- **Polityka haseł:** Rejestracja wymaga hasła o długości min. 8 znaków zawierającego małą literę, wielką literę i cyfrę.

### B. Uwierzytelnianie i autoryzacja
- **Usunięcie eskalacji uprawnień przy rejestracji (Privilege Escalation):** Wcześniej publiczny endpoint `POST /api/auth/register` pozwalał na samodzielny wybór roli `caretaker` (opiekuna pracowni). Zostało to zablokowane – serwer wymusza rolę `student` i odrzuca próby rejestracji z wyższą rolą kodem `403 Forbidden`, a formularz `RegisterPage.jsx` nie udostępnia wyboru roli opiekuna.
- **Haszowanie haseł:** Hasła są haszowane algorytmem `bcrypt` (`bcryptjs`, 10 rund soli). Skróty haseł nigdy nie są zwracane w odpowiedziach API.
- **Weryfikacja sesji JWT i RBAC:** Middleware `authenticateToken` wymusza algorytm `HS256` i weryfikuje przy każdym żądaniu, czy użytkownik nadal istnieje w bazie oraz pobiera aktualną rolę z magazynu danych. Trasy administracyjne wymagają `requireRole('caretaker')`, a operacje na rezerwacjach sprawdzają własność zasobu (`IDOR` -> `403 Forbidden`).

### C. Bezpieczeństwo bazy danych
- **SQL Injection (obszar nie dotyczy wprost – uzasadnienie):** Aplikacja nie korzysta z relacyjnej bazy SQL, lecz z plikowego magazynu JSON (`server/data/db.json`) z atomowym zapisem przez plik tymczasowy (`server/utils/db.js`). Z tego powodu klasyczne ataki SQL Injection nie mają zastosowania.
- **Zabezpieczenia dla bazy JSON:** Zamiast zapytań SQL wdrożono ochronę przed zatruwaniem prototypów (*Prototype Pollution* / *JSON Injection*) poprzez rekurencyjne usuwanie kluczy `__proto__`, `constructor` i `prototype` (`sanitizePrototypeKeys` w `server/middleware/security.js`), limit wielkości żądania JSON (`10kb`) oraz ścisłą walidację danych przed wywołaniem `writeDb`. Baza nie jest serwowana jako zasób statyczny.

### D. Bezpieczeństwo aplikacji
- **Ograniczenie prób logowania (Brute-force):** Wdrożono limiter (`server/middleware/rateLimit.js`) zliczający nieudane próby logowania (`401`) dla pary `(IP, email)`. Po 5 nieudanych próbach w oknie 15 minut serwer blokuje dalsze próby kodem `429 Too Many Requests` z nagłówkiem `Retry-After`. Poprawne logowanie zeruje licznik.
- **Usunięcie sekretu z repozytorium i rotacja klucza JWT:** Wcześniej w `server/middleware/auth.js` znajdował się zahardkodowany klucz `'edugear-super-secret-key-2026'`. Został usunięty z kodu; konfiguracja przeniesiona do zmiennych środowiskowych (`server/config/env.js`, `.env.example`, `.env` dodany do `.gitignore`). W środowisku deweloperskim bez `.env` generowany jest losowy sekret kryptograficzny przy starcie (co unieważnia wcześniej ujawniony klucz).
- **XSS, nagłówki bezpieczeństwa i CORS:** Serwer wyłącza nagłówek `X-Powered-By`, ustawia `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Content-Security-Policy` oraz ogranicza CORS do zaufanych adresów z `CORS_ORIGIN`. React domyślnie escapuje renderowane treści (brak `dangerouslySetInnerHTML`).
- **CSRF (uzasadnienie architektoniczne):** Aplikacja wykorzystuje bezstanowe tokeny `Bearer` JWT przesyłane w nagłówku `Authorization` (pobierane z `localStorage`), a nie ciasteczka sesyjne wysyłane automatycznie przez przeglądarkę, dzięki czemu klasyczny atak CSRF oparty na ciasteczkach nie ma zastosowania. Dodatkowo CORS odrzuca nieuprawnione domeny.
- **Przesyłanie plików (uzasadnienie):** Aplikacja nie posiada funkcji uploadu plików binarnych na serwer – zdjęcia sprzętu podawane są wyłącznie jako zewnętrzne adresy URL weryfikowane pod kątem protokołu `http://` lub `https://`.
- **Audyt zależności (`npm audit`):** Wykryto krytyczną podatność w zależności `cross-spawn` (`GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f`) i naprawiono ją poleceniem `npm audit fix`. Ponowny `npm audit` wykazał `0 vulnerabilities`.

### E. Obsługa błędów i logowanie
- **Bezpieczne komunikaty błędów:** Globalny handler błędów w `server/index.js` zwraca czytelne komunikaty po polsku dla błędnego JSON (`400`), przekroczenia limitu rozmiaru (`413`), niedozwolonego CORS (`403`), nieistniejących tras (`404`) oraz błędów wewnętrznych (`500`) bez ujawniania śladów stosu (*stack trace*) ani szczegółów technicznych.
- **Logowanie bez danych poufnych:** Moduł `server/utils/logger.js` redaguje wrażliwe pola (`password`, `token`, `authorization`, `jwt_secret`) przed zapisem do logów.

---

## 2. Wykaz wdrożonych zabezpieczeń i weryfikacja

| Zagrożenie / Podatność | Zabezpieczenie | Sposób weryfikacji | Status |
| :--- | :--- | :--- | :--- |
| **Eskalacja uprawnień przy rejestracji** (możliwość założenia konta `caretaker`) | Wymuszenie roli `student` w `validateRegister` i `authController.register` (`403`) + usunięcie wyboru roli opiekuna z `RegisterPage.jsx` | Próba wysłania `POST /api/auth/register` z `role: "caretaker"` oraz sprawdzenie UI rejestracji | **Wdrożono i zweryfikowano** |
| **Ataki brute-force na logowanie** | `createLoginRateLimiter` – blokada po 5 nieudanych próbach (`429 Too Many Requests`, `Retry-After`) | Wykonanie 5 błędnych logowań i weryfikacja odpowiedzi `429` przy 6. próbie na API i w UI | **Wdrożono i zweryfikowano** |
| **Ujawniony klucz JWT w repozytorium** | Usunięcie stałego sekretu z kodu, `server/config/env.js`, `.env.example`, losowy klucz dev / wymóg `JWT_SECRET` w prod, wymuszenie `HS256` | Próba użycia tokenu podpisanego starym kluczem `'edugear-super-secret-key-2026'` -> odrzucenie `403` | **Wdrożono i zweryfikowano** |
| **Nieautoryzowany dostęp (IDOR / brak sesji / RBAC)** | `authenticateToken` (weryfikacja istnienia konta i roli w DB), `requireRole('caretaker')`, sprawdzanie własności rezerwacji | Próby dostępu bez tokenu (`401`) oraz modyfikacji cudzej rezerwacji przez innego ucznia (`403`) | **Wdrożono i zweryfikowano** |
| **Niepoprawne dane i XSS / niebezpieczne URL** | `validateEquipmentUpdate`, `validateStatusUpdate`, `isValidHttpUrl` (blokada `javascript:`), sanityzacja `<>`, walidacja typów i siły hasła | Próba zapisania `imageUrl: "javascript:alert(1)"` lub słabego hasła -> odrzucenie `400` | **Wdrożono i zweryfikowano** |
| **Zatruwanie prototypów / zniekształcony JSON** | `sanitizePrototypeKeys` (`__proto__`, `constructor`, `prototype`), limit body `10kb`, obsługa `SyntaxError` (`400`) | Wysłanie uszkodzonego JSON oraz payloadu z `__proto__` | **Wdrożono i zweryfikowano** |
| **Podatności w zależnościach npm** | Przegląd `npm audit` i aktualizacja `cross-spawn` przez `npm audit fix` | Ponowne uruchomienie `npm audit` -> `0 vulnerabilities` | **Wdrożono i zweryfikowano** |
| **Brak nagłówków ochronnych / otwarty CORS** | `securityHeaders` (`nosniff`, `DENY`, CSP, Referrer-Policy), `disable('x-powered-by')`, biała lista `CORS_ORIGINS` | Sprawdzenie nagłówków odpowiedzi HTTP i odrzucenie niedozwolonego `Origin` (`403`) | **Wdrożono i zweryfikowano** |

---

## 3. Przygotowanie do wzajemnego testowania

- **Środowisko izolowane:** Aplikacja korzysta z lokalnego pliku `server/data/db.json` zawierającego wyłącznie fikcyjne dane demonstracyjne (brak rzeczywistych danych osobowych i produkcyjnych).
- **Uruchomienie lokalne:**
  1. Zainstaluj zależności: `npm install`
  2. Opcjonalnie skopiuj `.env.example` do `.env` i ustaw własny `JWT_SECRET` (w trybie developerskim serwer generuje bezpieczny klucz tymczasowy automatycznie).
  3. Uruchom backend (`node server/index.js`) oraz frontend (`npm run dev`), a w Git Bash/Linux możesz użyć jednego polecenia `npm start`.
- **Konta testowe (hasło dla wszystkich: `Password123!`):**
  - Uczeń: `student@edugear.pl` (Jan Kowalski)
  - Uczeń: `michal@edugear.pl` (Michał Zając)
  - Opiekun pracowni (administrator): `opiekun@edugear.pl` (Anna Nowak)
