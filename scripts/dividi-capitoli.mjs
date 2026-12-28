// Divide un documento di appunti (tante pagine A4 in un solo HTML) nei suoi capitoli.
// Il capitolo di ogni pagina è già scritto negli appunti: nell'intestazione (<span class="capitolo">)
// oppure nel titolo (<h1><span class="cap">Capitolo 1</span>…). Gli originali non si toccano.

const PAGINA = /(?=<section\b[^>]*\bclass=["']page\b)/i;

const ENTITA = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Testo semplice di un frammento HTML. */
export function testoDi(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ENTITA[n])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?»)])/g, '$1')
    .trim();
}

/** Nome di file da un titolo: "Capitolo 13" → "capitolo-13". */
export function idDa(testo) {
  return testo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** "Capitolo 1 · Ricchezza e rischio" → etichetta "Capitolo 1" e titolo; senza etichetta vale tutto il testo. */
function nomeCapitolo(testo) {
  const [prima, ...resto] = testo.split(' · ');
  if (resto.length && /^(capitolo|parte|ripasso)\b/i.test(prima)) return { etichetta: prima, titolo: resto.join(' · ') };
  return { etichetta: null, titolo: testo };
}

function capitoloDellaPagina(pagina) {
  const intestazione = pagina.match(/<span\b[^>]*\bclass=["']capitolo["'][^>]*>([\s\S]*?)<\/span>/i);
  if (intestazione) return nomeCapitolo(testoDi(intestazione[1]));
  const h1 = pagina.match(/<h1\b[^>]*>\s*<span\b[^>]*\bclass=["']cap["'][^>]*>([\s\S]*?)<\/span>([\s\S]*?)<\/h1>/i);
  if (!h1) return null; // continua il capitolo della pagina prima
  const [cap, titolo] = [testoDi(h1[1]), testoDi(h1[2])];
  return /^(capitolo|parte)\b/i.test(cap) ? { etichetta: cap, titolo } : { etichetta: null, titolo };
}

/** Titolo di un paragrafo senza numero, pagine del libro e titolo originale tra parentesi. */
const titoloSezione = (html) =>
  testoDi(html.replace(/<span\b[^>]*\bclass=["']pp["'][^>]*>[\s\S]*?<\/span>/gi, '').replace(/<small\b[\s\S]*?<\/small>/gi, '')).replace(/^\d+\.\s+/, '');

/**
 * Le sezioni del capitolo, con un id stabile: i titoli di pagina (h1) o, se ce n'è uno solo, i paragrafi (h2).
 * @returns {{ html: string, sezioni: { id: string, titolo: string }[] }}
 */
function conSezioni(html) {
  const livello = (html.match(/<h1\b/gi) ?? []).length > 1 ? 'h1' : 'h2';
  const prefisso = livello === 'h1' ? 'sezione' : 'paragrafo';
  const sezioni = [];
  const nuovo = html.replace(new RegExp(`<${livello}\\b([^>]*)>([\\s\\S]*?)</${livello}>`, 'gi'), (intero, attributi, dentro) => {
    const suo = attributi.match(/\bid=["']([^"']+)["']/i)?.[1];
    const id = suo ?? `${prefisso}-${sezioni.length + 1}`;
    sezioni.push({ id, titolo: titoloSezione(dentro) });
    return suo ? intero : `<${livello} id="${id}"${attributi}>${dentro}</${livello}>`;
  });
  return { html: nuovo, sezioni };
}

/**
 * @param {string} html documento intero
 * @returns {{ id: string, etichetta: string | null, titolo: string, pagine: { da: number, a: number } | null, sezioni: { id: string, titolo: string }[], html: string }[]}
 */
export function dividiCapitoli(html) {
  const [testa, ...pagine] = html.split(PAGINA);
  if (!pagine.length) throw new Error('nessuna pagina (<section class="page">) nel documento');
  const fine = pagine[pagine.length - 1].search(/<\/body>/i);
  const coda = fine >= 0 ? pagine[pagine.length - 1].slice(fine) : '';
  if (fine >= 0) pagine[pagine.length - 1] = pagine[pagine.length - 1].slice(0, fine);

  const gruppi = [];
  for (const pagina of pagine) {
    const nome = capitoloDellaPagina(pagina);
    const ultimo = gruppi[gruppi.length - 1];
    if (!nome && !ultimo) throw new Error('la prima pagina non dice di che capitolo è');
    if (!nome || (ultimo && ultimo.etichetta === nome.etichetta && ultimo.titolo === nome.titolo)) ultimo.pagine.push(pagina);
    else gruppi.push({ ...nome, pagine: [pagina] });
  }

  return gruppi.map(({ etichetta, titolo, pagine: sue }) => {
    const numeri = sue.map((p) => Number(p.match(/>\s*Pagina\s+(\d+)\s*</i)?.[1])).filter(Boolean);
    const corpo = conSezioni(sue.join(''));
    const indice = /^indice\b/i.test(titolo);
    return {
      id: idDa(etichetta ?? titolo),
      etichetta,
      titolo,
      pagine: numeri.length ? { da: Math.min(...numeri), a: Math.max(...numeri) } : null,
      // Nella pagina di indice i titoli sono i nomi dei capitoli, non sezioni da aprire.
      sezioni: indice ? [] : corpo.sezioni,
      html: testa + corpo.html + coda,
    };
  });
}
