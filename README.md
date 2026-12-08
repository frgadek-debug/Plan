# Plan

Aplikacja na telefon do planowania popołudni i nauki: oś czasu dnia, widok tygodnia, cele tygodniowe z paskami postępu, automatyczne planowanie reszty tygodnia oraz ścieżka nauki Pythona (52 sesje).

**Aplikacja: https://frgadek-debug.github.io/Plan/**

Działa jako PWA: instaluje się z linku (bez sklepu), działa bez internetu, a dane trzyma tylko na Twoim telefonie (bez kont i serwera).

## Instalacja na telefonie

**Android (Chrome)**
1. Otwórz https://frgadek-debug.github.io/Plan/ w Chrome.
2. Menu ⋮ → **„Zainstaluj aplikację”** (albo **„Dodaj do ekranu głównego”**).
3. Potwierdź. Ikona „Plan” pojawi się na ekranie głównym.

**iPhone (Safari)**
1. Otwórz https://frgadek-debug.github.io/Plan/ w **Safari** (nie w innej przeglądarce).
2. Dotknij **Udostępnij** (kwadrat ze strzałką) → **„Do ekranu początkowego”**.
3. Potwierdź nazwę „Plan” i dotknij **Dodaj**.

Nowe wersje pobierają się same. Gdy aplikacja pokaże pasek **„Jest nowa wersja – odśwież”**, dotknij **Odśwież**.

## Kopia zapasowa – pamiętaj o niej

Dane są **tylko na tym telefonie**. Jeśli wyczyścisz dane przeglądarki, odinstalujesz aplikację albo zmienisz telefon, stracisz je. Dlatego co jakiś czas wejdź w **Ustawienia → Kopia zapasowa → Pobierz kopię (JSON)** i zachowaj plik w bezpiecznym miejscu (chmura, mail do siebie). Na nowym telefonie wystarczy **Wczytaj kopię z pliku**.

Aplikacja przypomina o kopii, gdy ostatnia ma ponad 14 dni.

## Co potrafi

- **Dzień** – Dziś / Jutro / Pojutrze lub dowolna data; oś czasu z godzinami dostępności; bloki można dodawać, edytować, przesuwać, oznaczać jako zrobione (z faktycznym czasem) lub pominięte; własne bloki spoza celów (np. spotkanie) tylko zajmują czas.
- **Tydzień** – 7 dni z blokami, przełączanie tygodni, bilans „Cele / Dostępne” z ostrzeżeniem, przycisk **„Zaplanuj resztę tygodnia”**: propozycja pojawia się jako szkic do zaakceptowania lub odrzucenia i nigdy nie rusza bloków dodanych ręcznie.
- **Cele** – paski postępu na bieżący tydzień (zrobione / zaplanowane / cel), seria dni z nauką, historia poprzednich tygodni.
- **Ścieżki** – ścieżka Pythona (6 etapów, 52 lekcje z materiałami, zadaniem i checklistą) oraz listy lekcji Tradingu i Projektowania 3D, które wklejasz sam (jedna linia = jedna lekcja).
- **Ustawienia** – dostępność na każdy dzień, cele (dodawanie, edycja, usuwanie), przerwa między blokami, kopia zapasowa, reset.

## Dla programistów

Czysty HTML + CSS + JavaScript (moduły ES), bez frameworków i bez kroku budowania. GitHub Pages serwuje pliki prosto z gałęzi `main`.

```bash
# lokalny serwer
python3 -m http.server 8000
# → http://localhost:8000/

# testy (node --test): algorytm planowania, model, eksport/import, manifest, wersja cache
npm test

# po KAŻDEJ zmianie plików aplikacji: podbij wersję cache (sw.js + js/version.js)
npm run bump

# ikony PNG (192, 512, maskable, apple-touch) – wymaga Pillow
npm run icons

# sprawdzenie, czy linki w ścieżce Pythona działają
npm run links
```

Struktura:

| Plik | Rola |
| --- | --- |
| `js/scheduler.js` | algorytm „Zaplanuj resztę tygodnia” (czysty moduł, bez DOM) |
| `js/model.js`, `js/dates.js` | dane, normalizacja, eksport/import, statystyki, daty (Europe/Warsaw) |
| `data/python-path.js` | 52 lekcje ścieżki Pythona |
| `js/screens/*`, `js/blocks.js`, … | interfejs |
| `sw.js`, `manifest.webmanifest` | PWA (wersję cache uzupełnia `tools/bump-version.mjs`) |
