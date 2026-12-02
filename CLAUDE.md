# CLAUDE.md — Sonoteca

Contesto per lavorare su questo progetto con Claude Code.

## Cos'è
**Sonoteca**: web app a pagina singola, un "corso di musica personale". Ogni brano ascoltato viene analizzato (genere, tonalità, BPM, voce, strumenti, scena) e arricchito con mood, playlist contestuali, infografiche, emozioni e diagrammi di evoluzione di genere/artista. Lingua: italiano.

## File
- **`index.html`** — l'intera app (HTML + CSS + JS vanilla in un unico file). È l'unico file che conta per il deploy.
- `schede/*.md` — analisi dei brani in Markdown (contenuto sorgente / archivio leggibile).
- `glossario.md`, `lezioni/*.md` — contenuti testuali di riferimento.
- `DESIGN-BRIEF.md` — brief per il restyling visivo.

## Architettura di `index.html`
- **Nessun framework, nessuna build, nessuna dipendenza esterna.** Solo HTML/CSS/JS vanilla. Le copertine sono URL remoti di Spotify (`i.scdn.co`); le anteprime audio sono mp3 di Spotify (`p.scdn.co`).
- **Temi**: variabili CSS in `:root` (chiaro crema, default) e `[data-theme="dark"]` (navy). Il toggle salva la scelta in `localStorage` (`sonoteca-theme-v2`). I preferiti stanno in `localStorage` (`sonoteca-fav`, array di trackId). Non usare localStorage per altro.
- **Font**: EB Garamond (titoli) e Inter (testo) sono incorporati in base64 nei due `@font-face` all'inizio di `<style>`. Devono restare DENTRO `<style>` e la prima riga del file deve restare `<!doctype html>` (una versione precedente li aveva inseriti dentro il doctype: pagina in quirks mode e font mai caricati).
- **Navigazione**: sidebar con `.navbtn[data-tab]`; `switchTab(t)` mostra/nasconde le `<section id="tab-...">`. Su mobile (<780px) la sidebar diventa barra in basso.
- **Dati**: array JS dentro lo script (`BRANI`, `LEZIONI`, `GLOSSARIO`, `INFO`, `GENRE_EVO`, `ARTIST_EVO`, più `LYRICS` e `STEMMAP` indicizzati per trackId, e `GENRE_FAMILIES`/`GENRE_GRAD` per famiglie e colori di genere).
- **Stato dei dati (dic 2026)**: 508 brani. `isCurato(b)` distingue le analisi curate (campo `livello:"curato"`, oppure i vecchi brani con `preview`+`produttore`+`playlist`) da quelle generate dall'import in blocco da Spotify (testi da template, spesso senza cover/preview/produttore). Le curate sono 18: hanno badge "✦ Curato", uno scaffale in home e la riga fonti; le automatiche mostrano un avviso nella scheda. Il tag "Analisi curata"/"Analisi automatica" (categoria `livello`) le filtra. Le funzioni che dipendono da `preview` (quiz audio, play-along) funzionano solo sui brani con anteprima.
- **Render**: tutto è generato via template literal in funzioni `render*`/`*HTML`.

### Modello dati — oggetto in `BRANI`
```js
{
  titolo, artista, data, fonte,
  cover,        // URL i.scdn.co (o "" => fallback iniziali)
  trackId,      // id Spotify per il link traccia
  preview,      // URL mp3 30s (o "" => niente play)
  oneline, genere, epoca, key, bpm, metro, durata, produttore,
  bpmNum,       // numero, per il quadrante BPM
  metriche:{Energia, Ballabilità, Intimità, Oscurità}, // 0-100
  struttura:[["Intro",8],...],   // anatomia, somma ~100
  strumentiList:["Voce","Batteria",...],
  emozioni:[{ic,emo,val,col,perche}], // "cosa dovresti sentire"
  voce, strumenti, armonia, scena,    // testi analisi
  mood:[...], contesto,                // mood + paragrafo atmosfera
  playlist:[["Titolo","Artista"],...], // consigliati (link ricerca Spotify)
  ascolta:[...], simili:[...], tags:[...],
  camelot:"8A",   // presente sui brani importati in blocco
  livello:"curato", // facoltativo: scheda scritta/verificata a mano
  fonti:["https://..."] // facoltativo: link usati per l'analisi curata (mostrati nella scheda)
}
```
`GENRE_EVO` = {nome, radici[], timeline[], mondo[]}. `ARTIST_EVO` = { "Nome":{influenze[], eredita[], fasi[[anno,desc]], nota} }.

### Mappa funzioni principali
- `render()` — griglia brani con filtri. `openSheet(i)` — modal scheda. `closeModal()`.
- `infografica(b)` — gauge BPM + badge tonalità + metriche + anatomia + strumenti.
- `emozioniHTML(b)` — modulo "Cosa dovresti sentire".
- `genreEvoHTML(b)` / `artistEvoHTML(name)` / `toggleEvo(k)` — pannelli evoluzione nella scheda.
- `renderMood/renderTimeline/renderStats/renderLezioni/renderGlossario/renderInfo`.
- `newQuiz()/answer()/qWrap()` — ear-training.
- `playPreview(i)/togglePlay()` — mini-player. `setTheme(t)/toggleTheme()` — temi.
- `renderCostellazione()` — grafo a forze su canvas. `renderMixFor()` — vista Mix (compatibilità Camelot/BPM). `paInit()` — play-along sull'anteprima. `toggleFav()/favSet()` — preferiti.
- `isCurato(b)` — livello dell'analisi. `splitArtisti(name)` — divide "A, B" / "A & B" / "feat." per agganciare `ARTIST_EVO`. `lezLink(testo)` — rende cliccabili i "Titolo — Artista" citati nelle lezioni. `GRID_PAGE`/`renderMore()`/`gridStop()` — griglia a caricamento progressivo (40 per volta).

## Come aggiungere un brano (task ricorrente)
1. Recupera dati reali: tonalità/BPM/produttore (fonti tipo songbpm, tunebat, Wikipedia) e copertina/preview/trackId (da Spotify).
2. Aggiungi un oggetto **in cima** all'array `BRANI` con TUTTI i campi sopra (rispetta i nomi), con `livello:"curato"` e `fonti:[...]` se l'analisi è verificata.
3. Facoltativo: crea la scheda `schede/AAAA-MM-GG_Artista_Titolo.md` (segui `schede/_TEMPLATE.md`).
4. Se l'artista è nuovo, aggiungi una voce a `ARTIST_EVO`.
5. Glossario/lezioni si espandono se compaiono termini nuovi.

## Test e validazione
`npm test` (nessuna dipendenza) esegue:
- `tests/smoke.js` — stubba il DOM, esegue lo script principale, rende tutte le viste e apre `openSheet` su ogni brano.
- `scripts/validate.js` — controlla i dati: campi obbligatori e trackId duplicati sono errori (exit 1); duplicati titolo+artista, metriche fuori 0-100, struttura che non somma ~100, URL non https sono warning (`--verbose` per l'elenco).
GitHub Actions (`.github/workflows/check.yml`) li lancia a ogni push. Entrambi leggono il PRIMO `<script>` di `index.html`: la registrazione del service worker sta apposta in uno `<script>` separato in fondo.

Per applicare modifiche a molti brani senza riscrivere il file a mano conviene uno script Node che individua gli oggetti di `BRANI` (scansione delle parentesi che salta le stringhe), li valuta, cambia i campi e li riserializza con `JSON.stringify`: così si tocca solo il brano interessato. Attenzione: nel checkout di Windows `index.html` ha fine riga CRLF.

## Vincoli (importante)
- Deve restare **un singolo `index.html` autosufficiente**, apribile offline e pubblicabile come pagina statica.
- **Niente build, niente framework, niente CDN obbligatori.**
- Mantenere temi chiaro/scuro via `[data-theme]` e le variabili CSS.
- Non rinominare i campi dati né le funzioni senza aggiornare tutti gli usi.
- Il file può troncarsi se scritto in un colpo solo troppo grande: preferire modifiche mirate.

## Deploy
GitHub Pages dal branch `main` del repo `mingo86/sonoteca`: https://mingo86.github.io/sonoteca/. Dopo ogni modifica approvata: commit + push (il sito si aggiorna da solo in 1-2 minuti). Per provare in locale: `python -m http.server 8099 --directory Corso-Musica` dalla cartella padre (vedi `.claude/launch.json`).

**PWA/offline**: `sw.js` mette in cache la shell (network-first per le pagine, quindi gli aggiornamenti arrivano da soli) e le copertine (max 300); le anteprime audio non vanno mai in cache. Se cambi `manifest.webmanifest` o `icons/`, incrementa `VERSION` in `sw.js`.

In cartella ci sono anche `index.redesign.html`, `_index.bak.html` e decine di `_*.json` (output della pipeline di import da Spotify, non versionati): sono residui, non vanno usati come sorgente.

## Idee / roadmap (aggiornata dic 2026)
Fatto: doctype e font, mobile con barra in basso, griglia progressiva, livello curato/auto, card accessibili da tastiera, PWA offline, test + validatore in CI, 5 lezioni nuove (8-12) con brani cliccabili, +30 termini di glossario, 84 generi riclassificati, 12 analisi curate.
1. Continuare a curare brani (oggi 18 su 508): famiglie ancora senza curati sono melodic techno, techno, deep house e jazz standards.
2. Cover e anteprime mancanti: integrare i risultati di iTunes Search (URL `artworkUrl` e `previewUrl` stabili; NON Deezer, le sue anteprime scadono).
3. Estrarre i dati in file separati (`data/brani.js`, `data/evo.js`) caricati con `<script src>` (il service worker li metterebbe in cache), aggiornando test e validatore.
4. `ARTIST_EVO`: ~127 voci orfane e ~250 artisti senza genealogia; `struttura` assente su ~160 brani.
5. Poi: copertine nelle playlist consigliate; esempi cliccabili nei diagrammi evoluzione; emozione dominante come chip sulle card; mappa del mondo per le scene regionali.
