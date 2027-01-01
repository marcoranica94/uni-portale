# Portale di studio — uni.marcoranica.com

Istruzioni per chi lavora sul portale. Gli appunti stanno in un repository separato e privato, con un proprio `CLAUDE.md` che resta la regola per gli appunti.

## Obiettivo

Un portale privato che mostra il percorso universitario (libretto, anni e semestri, appunti in PDF) e allena agli esami con simulazioni scritte e orali generate e corrette da un agente AI locale. L'utente è uno studente lavoratore: ogni schermata deve dire in pochi secondi "cosa faccio adesso".

## Link

| Cosa | Link |
| --- | --- |
| Documento di progetto (architettura, stack, simulatore, prompt Figma) | https://claude.ai/artifact/VoFWJYEYQKiYQ5v4cTjoHc |
| Piano in epiche e sprint (scheda del documento) | https://claude.ai/artifact/VoFWJYEYQKiYQ5v4cTjoHc#e2b97400-2256 |
| **Board delle attività "Cantiere Uni"** | https://claude.ai/artifact/2xNJoCCcA7W3zHrene8kat |
| Prototipo grafico (Figma Make, base di stile da rifinire) | https://www.figma.com/make/yP4hsoPNxqt3pg9zxwZrJ1/Uni-Study-Cockpit |

## Board: aggiornala sempre

La board è la fonte di verità su dove siamo. **Ogni volta** che lavori sul portale:

1. All'inizio leggi la board e lavora sulle attività dello sprint in corso.
2. Quando inizi un'attività, portala a `doing`; quando la completi secondo la definizione di fatto, portala a `done`.
3. Se emerge lavoro non previsto, aggiungilo come nuova attività con epica e sprint; se un'attività non serve più, eliminala e dillo all'utente.
4. Prima di chiudere la sessione, controlla che la board rispecchi lo stato reale e riassumi all'utente cosa è cambiato.

Come si aggiorna: strumento `ArtifactData` sull'URL della board. Collezioni:

- `epics` — documenti `E0`…`E9` con `name`, `goal`;
- `sprints` — documenti `s0`…`s7` con `name`, `short`, `start`, `end`, `goal`;
- `tasks` — documenti `t001`… con `title`, `epic`, `sprint`, `status` (`todo` | `doing` | `done`), `order`, `updatedAt`.

Leggi il documento prima di modificarlo e passa sempre `if_version`.

**Definizione di fatto:** è in produzione e funziona attraverso Cloudflare Access (il portale si usa da telefono e computer: il dispositivo conta solo dove la funzione lo richiede, come le notifiche su iPhone), i dati sopravvivono a un ricaricamento e la demo dello sprint riesce senza ritocchi.

## Decisioni prese

- **Stack:** Astro monolitico (pagine + endpoint `src/pages/api/`) su Cloudflare Workers, database D1, Cloudflare Access per l'accesso. Tutto TypeScript, schemi Zod condivisi tra sito e agente. Costo zero.
- **Codice:** in questo repository (`uni-portale`), separato dal repository privato degli appunti (`unibg`). Il portale trova gli appunti in `UNI_APPUNTI`, di default `../unibg` accanto a questo repository (`scripts/cartella-appunti.mjs`). Il deploy avviene da una GitHub Action che scarica questo repository e, con una deploy key in sola lettura, solo le cartelle `appunti/` del repository degli appunti; un push di appunti fa ripartire il deploy con `repository_dispatch`.
- **Dati:** percorso e materie stanno in questo repository, i kit d'esame in quello degli appunti; tentativi, risposte, voti e correzioni stanno in D1, con backup notturno nel repository privato degli appunti (ramo `backup-d1`).
- **Audio:** non si salva mai. Transita solo per la trascrizione e viene cancellato subito; regola di scadenza a 7 giorni come rete di sicurezza. Si conservano solo informazioni dell'esame e risultati.
- **Agente locale:** CLI `uni-agent` che preleva la coda via API (service token di Access) e usa `claude -p`, `codex exec` o `agy -p` con output JSON vincolato a schema. Nessun costo di API. Le regole di correzione vanno scritte nel prompt inviato all'agente, perché ogni strumento legge file di istruzioni diversi.
- **Kit d'esame:** per ogni materia `<corso>/kit-esame/kit-esame.md`, generato una volta dagli appunti (nuclei, definizioni, autori, rubrica, impronta degli appunti). Domande e correzioni partono dal kit, non da tutti gli appunti. Dalle fonti protette solo sintesi e numeri di pagina.
- **Simulazioni:** avvio con un tocco, già impostate come l'esame reale; nessun modulo lungo. Banca di domande pre-generata per poter iniziare anche a PC spento.
- **Voce:** nello scritto «Detta» registra e trascrive con Whisper (`audio?parte=dettatura`, prompt con il testo della domanda), senza salvare nulla; nell'orale la trascrizione con tempi per parola serve a misurare pause, ritmo e intercalari.
- **Versioni:** usa sempre l'ultima versione stabile di framework, librerie, CLI e runtime (niente beta, RC o canary), verificandola al momento.
- **Interfaccia:** testi in italiano, mobile-first, PWA. Direzione "Emiciclo" (10/11/2026, `src/styles/tokens.css`), scelta dopo che le prime due passate sono state bocciate perché "da AI": l'aula parlamentare. Composizione approvata l’11/11/2026 (`design/integrazione-ui-2026-11-11.md`): navigazione superiore compatta su desktop e inferiore su telefono, fotografie locali delle materie, capitoli subito accessibili, impostazioni richiudibili. Verde d’aula per l’emiciclo; i colori del tabellone di voto (verde, ambra, rosso, anello vuoto) solo per la padronanza, sempre con forma o parola; un solo carattere, Titillium Web (Pubblica amministrazione). In home l'emiciclo è la laurea (`EmicicloLaurea.astro`): 180 seggi, uno per CFU, ogni materia un gruppo cliccabile (superati pieni nel colore della materia, in corso ad anello colorato, futuri tenui); la maggioranza da raggiungere è l'aula intera, 180 CFU, quindi niente linea a metà. Nella scheda materia ogni seggio è un argomento del kit; maggioranza = metà più uno di solidi. Metafora (seduta, seggi, ordine del giorno) solo dove informa. Prima di lavorare sulla grafica carica la skill `frontend-design` (`.claude/skills/`) ed evita i cliché che elenca: fondo crema, monospazio per i dati, una parola evidenziata nel titolo, etichette sopra ogni titolo, tutto in card uguali.
- **Conferme:** mai `confirm()`/`alert()` del browser. Un modulo che cancella dati chiede la finestra condivisa (`components/Conferma.astro`, inclusa in `Base.astro`) con `data-conferma` (domanda), `data-conferma-dettaglio` (cosa si perde) e `data-conferma-azione` (verbo del pulsante, es. "Elimina voto"). Il focus parte da Annulla.

## File

| Percorso | Contenuto |
| --- | --- |
| `percorso/piano-di-studi.yaml` (qui) | Piano di studi ufficiale UniBg, curriculum Economico-giuridico, coorte 2026/27: materie, CFU, modalità d'esame, programmi, regole del voto di laurea |
| `<corso>/da-studiare/` (repository degli appunti, una cartella per materia nella radice) | Appunti finali: HTML A4 e PDF completi, da pubblicare sul portale |
| `<corso>/kit-esame/kit-esame.{json,md}` (repository degli appunti) | Kit d'esame per materia, scritti e committati da `uni-agent` |
| `src/`, `agente/`, `migrations/`, `scripts/` | Codice del portale e dell'agente locale |

**Raccolte di appunti** (`raccolte` in `src/data/materie.json`): una materia può avere appunti su più libri o in più versioni, ognuno in una sottocartella di `da-studiare/`. Senza una voce in `raccolte` la sottocartella **non compare** nel portale. `scripts/sync-appunti.mjs` pubblica ogni raccolta divisa per capitolo (`scripts/dividi-capitoli.mjs` legge il capitolo dall'intestazione della pagina o dal titolo; gli originali restano interi) e `components/RaccoltaAppunti.astro` la mostra nella scheda materia. La voce senza `cartella` è la cartella principale: solo i suoi capitoli entrano nel kit, nella padronanza e nel calendario. Sociologia ne ha quattro: manuale, Beck in italiano semplice, Beck schemi dagli appunti a mano, Beck schemi di tutto il libro.

Non pubblicare mai `fonti/` né `lavoro-agenti/` (dove sta anche `ocr/`): sono materiale protetto e restano solo in locale.

## Ambiente e comandi

Progetto nella radice di questo repository: Astro 7, adapter `@astrojs/cloudflare` 14, Wrangler 4, TypeScript 6 (`astro check` non supporta ancora TypeScript 7), pnpm 12, Node 24 LTS.

| Comando | A cosa serve | Dove funziona |
| --- | --- | --- |
| `pnpm build` | controllo dei tipi + build | ovunque, anche sul Mac Intel |
| `pnpm dev` | server di sviluppo dentro workerd | Windows x64, Linux, macOS 13.5+; **non** sul Mac Intel con macOS 12 |
| `pnpm types` | genera `worker-configuration.d.ts` dai binding | come `pnpm dev`; il file generato va committato |
| `pnpm wrangler deploy` | pubblicazione | ovunque; di norma la fa la GitHub Action |

- Il Mac di casa è un Intel Core i5-5257U (2015) con macOS 12: Node 26 e workerd non partono. Lì si lavora con `pnpm build`; per `pnpm dev` si usa il PC Windows o la CI. Niente mlx-whisper né accelerazione utile per whisper.cpp (prova nello Sprint 2).
- `prerenderEnvironment: 'node'` in `astro.config.mjs` serve proprio a generare le pagine statiche senza workerd.
- pnpm 12 scarta le versioni pubblicate da troppo poco tempo e blocca gli script di installazione: le eccezioni stanno in `pnpm-workspace.yaml` (`allowBuilds`, `overrides`). Non aggiungere `minimumReleaseAgeExclude` per inseguire versioni uscite da poche ore.
- Sul Mac le pagine dinamiche si provano con `astro dev` lanciato da uno script temporaneo fuori dal repository: `cloudflare:workers` e `jose` sostituiti da alias, D1 sopra `node:sqlite` con le migrazioni vere. Mai committare quella configurazione.
- `claude`, `codex` e `agy` sono installati; `gh` no.
- Bash di sistema è la 3.2: niente array, niente `$(...)` annidati complessi; per logica articolata usa uno script.

## Agente locale (uni-agent)

Il telefono e il sito non parlano mai con il PC: il sito tiene una coda in D1 e `uni-agent`, sul PC, la svuota.

```
pnpm agente watch --agente claude     # oppure codex / agy; Ctrl+C per uscire
pnpm agente once                      # un solo giro di coda
pnpm agente kit sociologia            # kit senza passare dalla coda (il portale non lo registra)
pnpm agente verifica                  # credenziali e collegamento
```

- Usa `claude -p`, `codex exec`, `agy -p` con output JSON vincolato agli schemi di `src/shared/schemi.ts` (formato rigido: campi tutti obbligatori, `nullable` al posto di `optional`).
- Il kit d'esame va in `<corso>/kit-esame/kit-esame.json` (fonte per domande e correzioni) e `.md` (lettura); l'agente committa e pusha solo quei file. L'impronta degli appunti (`scripts/impronta-appunti.mjs`) dice se il kit è aggiornato.
- Requisiti su un altro PC: questo repository e quello degli appunti clonati affiancati (oppure `UNI_APPUNTI`), Node 24 + pnpm (`pnpm install`), almeno una CLI tra claude/codex/agy con login fatto, `~/.config/uni-agent/access.env`.
- Kit: Sociologia 42 nuclei (~12 min), Diritto pubblico 71 nuclei (~8 min), con Claude (10/11/2026). Banca Sociologia: 126 domande (~12 min).

## Simulazioni d'esame

- **Scritto** (`/simulazioni/[id]`): domande dalla banca della materia (lavoro `domande` dell'agente, dal kit), multipla corretta subito, aperte corrette dall'agente con la rubrica. Pesi stimati: multipla 1, aperta 4; voto = punti/massimo × 30.
- **Test di Sociologia** (`components/ZonaTest.astro`, in cima alla scheda materia): 15 crocette pescate a caso da tutto il manuale (lotto `manuale-esame`, mai divise per capitolo) e 2 aperte su Beck di capitoli diversi (lotto `beck-esame`), 60 minuti. Le domande mai uscite hanno la precedenza (`lib/pesca.ts`), quindi nessuna crocetta si ripete finché la banca non è finita. Di base le aperte si autocorreggono con la risposta modello; senza la spunta le valuta l'agente.
- **Crocette di un capitolo** (pulsante accanto a ogni capitolo della raccolta Manuale, `creaCrocetteCapitolo`): 15 crocette in 15 minuti solo su quel capitolo o sul ripasso degli autori. `CROCETTE_CAPITOLO` in `lib/pesca.ts` lega il file del capitolo ai nuclei `M…` delle domande: un capitolo nuovo va aggiunto lì, con almeno 15 crocette. Le uscite si contano insieme a quelle del test d'esame.
- **Risultati** (`/materie/[slug]/risultati`, `lib/risultati.ts`): una corsia per tipo di prova (i tipi non si confrontano tra loro), punti persi per capitolo con «Allena», elenco con filtri. I filtri stanno nell'indirizzo e li applica il server; lo script aggiorna solo `#risultati`. Le prove senza voto hanno il cerchio vuoto e non entrano nella media.
- **Testo delle domande:** come in un esame universitario. Si chiede della materia, mai del materiale (niente «negli schemi» o «negli appunti», nemmeno nelle spiegazioni: lo controlla `tests/pesca.test.ts`), con autore o teoria espliciti e frasi complete. Ogni domanda si capisce da sola, senza sapere da quale capitolo viene («i tre scenari» → scenari di che cosa?). Nelle crocette le opzioni sbagliate sono concetti vicini, autori che si confondono o definizioni scambiate, mai assurdità; lunghezza simile alla giusta.
- **Esame Beck** (`components/EsameBeck.astro`, sotto il test nella scheda di Sociologia): 4 domande aperte a voce su un capitolo della Società del rischio (1-6) o su tutti, con registrazione, trascrizione e valutazione dell'agente come nell'orale (`creaEsameBeck`, colonna `simulazioni.beck`: 0 = tutti). Le domande hanno `domande.capitolo_beck`; quelle del corso (`docente = 1`, della richiesta originale si cambia solo il contesto mancante) escono per prime, qui e nelle 2 aperte del test d'esame. Con gli approfondimenti attivi le domande restano quelle della banca: `chiediProssima` non le sostituisce.
- **Orale** (esami orali): 3 domande aperte; il telefono registra, `/api/simulazioni/[id]/audio` trascrive con **Workers AI `@cf/openai/whisper-large-v3-turbo`** in italiano e scarta l'audio (mai salvato, niente R2); in D1 vanno solo trascrizione e metriche (`calcoli.ts/metricheParlato`). L'agente valuta contenuto (rubrica) ed esposizione (voto /10). Quota gratuita Workers AI: ~210 minuti di audio al giorno.
- **Voce e navigazione nell'orale:** la voce sintetica legge le domande solo su richiesta (pulsante Ascolta, tasto R), mai da sola. "Domanda successiva" o "Indietro" durante una registrazione la chiudono e aspettano l'invio della risposta ("Salvo la risposta…") prima di cambiare domanda; senza rete la risposta resta in coda sul telefono.
- **Orale dinamico** (dal vivo, `agente/prossima.ts`, lavoro `prossima`): la prima domanda la formula il docente dalle istruzioni d'esame (es. "su quale presidente hai approfondito?", nucleo `APERTURA`); appena una risposta è trascritta, il docente prepara la successiva partendo da ciò che lo studente ha detto e la ancora a un nucleo del kit con la sua rubrica (domanda salvata con lotto `dal-vivo`, archiviata, conta per la padronanza). Le domande della banca e la "prima domanda fissa" del profilo restano di riserva se l'agente non risponde entro 90 s. Con Claude usa haiku (~10-15 s).
- **Rubrica**: deve contenere solo ciò che la domanda chiede; in correzione un punto non richiesto non toglie punti.
- **Istruzioni d'esame** (tabella `profili_esame`, sezione nella scheda materia): testo libero dello studente + numero di domande; entrano nel prompt di generazione e di correzione.
- **Banca a rifornimento**: mai generare tutta la banca in una volta. Ogni lavoro `domande` prepara ~18 domande su 6 nuclei meno coperti; il sito ne accoda un altro quando le domande mai uscite non bastano per due simulazioni (risparmia la quota degli abbonamenti).
- **Ripasso degli errori** (`/ripasso`, `lib/ripasso.ts`, `lib/fsrs.ts`): ogni multipla sbagliata o aperta sotto il 90% diventa una carta (tabella `carte`, una per domanda), creata a consegna e a correzione. Pianificazione con ts-fsrs 6 (FSRS-7, ritenzione 0,9, passi 1 e 10 minuti, niente fuzz); al massimo 20 carte nuove al giorno; le carte in ripasso scadono per giorno (mezzanotte di Roma). Il retro è la correzione di quella risposta, nessun lavoro per l'agente. Eliminando una simulazione spariscono le sue carte. I ripassi contano come giorni di studio.
- **Calendario fino all'appello** (piano a ritroso, `components/Calendario.astro`, `calcoli.ts/pianoARitroso`): data dell'appello e giorni di studio li sceglie lo studente nella scheda materia (`profili_esame.data_appello`, `giorni_studio`, endpoint `/api/appello`). I capitoli con argomenti del kit non ancora solidi si distribuiscono nell'ordine degli appunti, pesati per numero di argomenti; gli ultimi giorni di studio sono prove generali (1 se i giorni sono 3-6, poi ~15%, max 3); "stretto" oltre 1,5 capitoli per giorno. Si ricalcola a ogni visita. Oggi parte dalla materia con l'appello più vicino e cerca l'argomento da allenare nel capitolo del giorno.
- **Ricerca** (`/cerca`, tasto `/`): indice Pagefind generato dopo `astro build` (`pagefind.yml`, solo `appunti/**`, senza `.page-header`/`.page-footer`); metadati titolo e materia iniettati da `sync-appunti.mjs`, che dà anche un id stabile agli h1. Il lettore evidenzia le parole con `?evidenzia=`. Pagefind senza web worker (indice piccolo).
- **Notifiche** (`lib/notifiche.ts`, `lib/webpush.ts`, `public/sw.js`): Web Push standard aes128gcm + VAPID con sola WebCrypto (PushForge scartato: usa il vecchio aesgcm). Chiavi VAPID generate dal Worker al primo uso, in D1 (`impostazioni`). Promemoria serale all'ora scelta per dispositivo (cron `*/15` in `wrangler.jsonc`, entrata `src/worker.ts`), solo se ci sono carte o un capitolo del calendario; avviso di correzione pronta da `api/agente/completa`. Su iPhone servono l'app sulla schermata Home e un login di Access dentro l'app. Il manifest si chiede con `crossorigin="use-credentials"` per via di Access.
- **Collaudo**: audio di prova con `say -v Luca -o x.m4a --file-format=m4af --data-format=aac "..."` (le pause con `[[slnc 2500]]`), poi POST con `scripts/uni-curl.sh`. Le simulazioni di prova vanno eliminate a fine collaudo.

## Provare il sito online

Il sito è dietro Cloudflare Access. Per provarlo da qui si usa il service token `uni-agent` (policy "Agente locale", azione Service Auth):

- credenziali in `~/.config/uni-agent/access.env` (`CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`), file con permessi 600;
- `scripts/uni-curl.sh /percorso [opzioni di curl]` chiama il sito con il token e risolve il nome con 1.1.1.1;
- **mai stampare, copiare o committare il secret**; al massimo verificarne lunghezza e formato;
- le scritture reali (voti) si fanno solo se l'utente lo chiede: i dati sono suoi.


## Questioni aperte

- Firebase del progetto narraya: il file di configurazione è stato tolto dal repository (resta in locale); verificare nella console che le regole di Firestore e Storage non siano aperte.
- Date degli appelli invernali: se cadono prima del 10/01/2027, anticipare gli sprint 3 e 4.
- Chiedere alla segreteria se la scelta tra Diritto pubblico comparato e Diritto e regolazione dei mercati va fatta ora o negli anni successivi.
- Il Regolamento non dice come si contano le lodi nella media.
- Per Sociologia, Scienza politica e Sviluppo dei sistemi economici il catalogo dice "orale" ma il syllabus descrive uno scritto: vale il syllabus.
