// Copia gli appunti di ogni materia (HTML, CSS, PDF, immagini) in public/appunti/<slug>/
// e scrive src/data/appunti.generated.json con l'elenco dei capitoli.
// Le "raccolte" di materie.json sono gli appunti nelle sottocartelle (es. manuale-schemi/): un documento unico
// si pubblica diviso per capitolo (dividi-capitoli.mjs), gli originali restano interi.
// Gira prima di dev e build: le fonti protette (fonti/, lavoro-agenti/) non vengono mai toccate.
import { readFile, writeFile, mkdir, rm, readdir, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { improntaAppunti } from './impronta-appunti.mjs';
import { dividiCapitoli } from './dividi-capitoli.mjs';
import { PROGETTO as progetto, REPO_APPUNTI as repo } from './cartella-appunti.mjs';

const destinazione = path.join(progetto, 'public', 'appunti');
const uscitaJson = path.join(progetto, 'src', 'data', 'appunti.generated.json');

const ESTENSIONI = new Set(['.html', '.css', '.pdf', '.png', '.jpg', '.jpeg', '.svg', '.webp']);

const attributo = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const visibile = (nome) => !nome.startsWith('_') && !nome.startsWith('.') && ESTENSIONI.has(path.extname(nome).toLowerCase());

/**
 * Copia HTML con il lettore (barra, capitoli, vista continua). Gli originali non si toccano.
 * @param {string} html
 * @param {{ materia: string, scheda: string, titolo: string, prec: object | null, succ: object | null, sezioni?: object[] }} dati
 */
function conLettore(html, dati) {
  const inserto =
    (/<meta[^>]+name=["']viewport/i.test(html) ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">\n') +
    '<link rel="stylesheet" href="/lettore/lettore.css">\n' +
    // Ricerca (Pagefind): titolo del capitolo e materia come metadati e filtro dei risultati.
    `<meta data-pagefind-meta="title[content]" content="${attributo(dati.titolo)}">\n` +
    `<meta data-pagefind-filter="materia[content]" data-pagefind-meta="materia[content]" content="${attributo(dati.materia)}">\n` +
    `<script>window.__LETTORE__=${JSON.stringify(dati).replace(/</g, '\\u003c')};</script>\n` +
    '<script src="/lettore/lettore.js"></script>\n';
  // Ogni titolo di pagina (h1) riceve un id stabile: serve all'indice del lettore e ai risultati della ricerca per sezione.
  let sezione = 0;
  const conId = html.replace(/<h1\b(?![^>]*\bid=)/gi, () => `<h1 id="sezione-${++sezione}"`);
  return /<\/head>/i.test(conId) ? conId.replace(/<\/head>/i, () => `${inserto}</head>`) : inserto + conId;
}

/** Pubblica una raccolta (una sottocartella degli appunti) divisa per capitolo e ne restituisce l'elenco. */
async function pubblicaRaccolta(raccolta, { origine, cartella, materia, nomeMateria }) {
  if (!/^[a-z0-9-]+$/.test(raccolta.cartella)) throw new Error(`Cartella della raccolta non consentita: ${raccolta.cartella}`);
  const da = path.join(origine, raccolta.cartella);
  const a = path.join(cartella, raccolta.cartella);
  await mkdir(a, { recursive: true });

  const capitoli = [];
  let pdf = null;
  for (const nome of (await readdir(da)).sort()) {
    const sorgente = path.join(da, nome);
    if (!visibile(nome) || !(await stat(sorgente)).isFile()) continue;
    const estensione = path.extname(nome).toLowerCase();
    if (estensione === '.html') {
      try {
        capitoli.push(...dividiCapitoli(await readFile(sorgente, 'utf8')));
      } catch (errore) {
        throw new Error(`${materia.slug}/${raccolta.cartella}/${nome}: ${errore.message}`);
      }
    } else if (estensione !== '.pdf' || nome === raccolta.pdf) {
      await copyFile(sorgente, path.join(a, nome));
      if (nome === raccolta.pdf) pdf = { file: `${raccolta.cartella}/${nome}`, bytes: (await stat(sorgente)).size };
    }
  }
  if (raccolta.pdf && !pdf) throw new Error(`${materia.slug}/${raccolta.cartella}: manca il PDF ${raccolta.pdf}`);
  const doppi = capitoli.map((c) => c.id).filter((id, i, tutti) => tutti.indexOf(id) !== i);
  if (doppi.length) throw new Error(`${materia.slug}/${raccolta.cartella}: capitoli con lo stesso nome (${doppi.join(', ')})`);

  for (const c of capitoli) c.titolo = raccolta.titoli?.[c.id] ?? c.titolo;
  // Nel lettore e nella ricerca il titolo dice anche di quale raccolta è: "Manuale, capitolo 3: Cultura".
  const completo = (c) => `${raccolta.breve ?? raccolta.titolo}${c.etichetta ? `, ${c.etichetta[0].toLowerCase()}${c.etichetta.slice(1)}` : ''}: ${c.titolo}`;
  const vicino = (c) => (c ? { file: `${c.id}.html`, titolo: completo(c) } : null);
  for (const [i, c] of capitoli.entries()) {
    const dati = {
      materia: nomeMateria,
      scheda: `/materie/${materia.slug}#${raccolta.id}`,
      titolo: completo(c),
      prec: vicino(capitoli[i - 1]),
      succ: vicino(capitoli[i + 1]),
      sezioni: c.sezioni,
    };
    await writeFile(path.join(a, `${c.id}.html`), conLettore(c.html, dati));
  }
  return {
    id: raccolta.id,
    titolo: raccolta.titolo,
    nota: raccolta.nota ?? null,
    pdf,
    capitoli: capitoli.map(({ id, etichetta, titolo, pagine, sezioni }) => ({ file: `${raccolta.cartella}/${id}.html`, etichetta, titolo, pagine, sezioni })),
  };
}

const config = JSON.parse(await readFile(path.join(progetto, 'src', 'data', 'materie.json'), 'utf8'));

await rm(destinazione, { recursive: true, force: true });
await mkdir(destinazione, { recursive: true });

const risultato = {};

for (const [codice, materia] of Object.entries(config)) {
  if (codice.startsWith('$') || !materia.appunti) continue;
  const origine = path.join(repo, materia.appunti);
  const relativa = path.relative(repo, origine);
  if (relativa.startsWith('..') || /(^|\/)(fonti|lavoro-agenti|lavorazione)(\/|$)/.test(relativa)) {
    throw new Error(`Percorso appunti non consentito per ${codice}: ${materia.appunti}`);
  }

  let file;
  try {
    file = await readdir(origine);
  } catch {
    console.warn(`[appunti] ${codice}: cartella non trovata (${materia.appunti}), salto.`);
    continue;
  }

  const cartella = path.join(destinazione, materia.slug);
  await mkdir(cartella, { recursive: true });
  const capitoli = [];
  let pdf = null;

  const pagine = [];
  for (const nome of file.sort()) {
    if (!visibile(nome)) continue;
    const estensione = path.extname(nome).toLowerCase();
    const sorgente = path.join(origine, nome);
    if (!(await stat(sorgente)).isFile()) continue;

    if (estensione === '.pdf' && nome === materia.pdf) {
      pdf = { file: nome, bytes: (await stat(sorgente)).size };
    }
    if (estensione === '.html') {
      const html = await readFile(sorgente, 'utf8');
      const titolo = (html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? nome)
        .replace(/^[^—–-]+[—–-]\s*/, '')
        .trim();
      capitoli.push({ file: nome, titolo });
      pagine.push({ nome, html });
    } else {
      await copyFile(sorgente, path.join(cartella, nome));
    }
  }

  const nomeMateria = materia.breve ?? materia.slug;
  const principale = (materia.raccolte ?? []).find((r) => !r.cartella);
  for (const [i, { nome, html }] of pagine.entries()) {
    const dati = {
      materia: nomeMateria,
      scheda: `/materie/${materia.slug}${principale ? `#${principale.id}` : ''}`,
      titolo: capitoli[i].titolo,
      prec: capitoli[i - 1] ?? null,
      succ: capitoli[i + 1] ?? null,
    };
    await writeFile(path.join(cartella, nome), conLettore(html, dati));
  }

  // Nell'ordine di materie.json. Senza "cartella" è la raccolta dei capitoli qui sopra, quelli del kit d'esame.
  const raccolte = [];
  for (const r of materia.raccolte ?? []) {
    raccolte.push(
      r.cartella
        ? await pubblicaRaccolta(r, { origine, cartella, materia, nomeMateria })
        : { id: r.id, titolo: r.titolo, nota: r.nota ?? null, pdf, capitoli: null },
    );
  }

  risultato[codice] = { slug: materia.slug, capitoli, pdf, raccolte, impronta: await improntaAppunti(origine) };
  const altri = raccolte.filter((r) => r.capitoli).map((r) => `${r.id} ${r.capitoli.length}`);
  console.log(`[appunti] ${materia.slug}: ${capitoli.length} pagine${pdf ? ', PDF incluso' : ''}${altri.length ? `; raccolte: ${altri.join(', ')}` : ''}`);
}

await writeFile(uscitaJson, JSON.stringify(risultato, null, 2) + '\n');
