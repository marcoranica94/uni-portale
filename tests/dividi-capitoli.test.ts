/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividiCapitoli, idDa } from '../scripts/dividi-capitoli.mjs';

const pagina = (n: number, corpo: string, capitolo?: string) =>
  `<section class="page compatta" id="p${n}"><header class="page-header">${capitolo ? `<span class="capitolo">${capitolo}</span>` : ''}</header>${corpo}<footer class="page-footer"><span class="num">Pagina ${n}</span></footer></section>\n`;
const documento = (...pagine: string[]) => `<!DOCTYPE html><html><head><title>Prova</title></head>\n<body>\n${pagine.join('')}</body>\n</html>\n`;

test('dividiCapitoli usa il capitolo scritto nell\'intestazione e tiene insieme le sue pagine', () => {
  const capitoli = dividiCapitoli(
    documento(
      pagina(1, '<h1>Schemi</h1><h2>1 · Società</h2><h2>13 · Religione</h2>', 'Indice e legenda'),
      pagina(2, '<h1>Che cos&#39;è</h1>', 'Capitolo 1 · Società &amp; Stato'),
      pagina(3, '<h1>Marx</h1>', 'Capitolo 1 · Società &amp; Stato'),
      pagina(4, '<h1>La religione</h1><h2>1. Che cos\'è</h2><h2>2. Culti</h2>', 'Capitolo 13 · Religione'),
    ),
  );
  assert.deepEqual(capitoli.map((c) => [c.id, c.etichetta, c.titolo, c.pagine]), [
    ['indice-e-legenda', null, 'Indice e legenda', { da: 1, a: 1 }],
    ['capitolo-1', 'Capitolo 1', 'Società & Stato', { da: 2, a: 3 }],
    ['capitolo-13', 'Capitolo 13', 'Religione', { da: 4, a: 4 }],
  ]);
  assert.deepEqual(capitoli[0].sezioni, []);
  // Più titoli di pagina: sono loro le sezioni. Uno solo: valgono i paragrafi, senza numero.
  assert.deepEqual(capitoli[1].sezioni, [{ id: 'sezione-1', titolo: "Che cos'è" }, { id: 'sezione-2', titolo: 'Marx' }]);
  assert.deepEqual(capitoli[2].sezioni, [{ id: 'paragrafo-1', titolo: "Che cos'è" }, { id: 'paragrafo-2', titolo: 'Culti' }]);
  assert.match(capitoli[2].html, /<h2 id="paragrafo-2">2\. Culti<\/h2>/);
});

test('dividiCapitoli usa il titolo quando l\'intestazione non dice il capitolo', () => {
  const capitoli = dividiCapitoli(
    documento(
      pagina(58, '<h1><span class="cap">Capitolo 5</span>Liberi dai legami</h1><h2><span class="pp">p. 185</span>Una parola <small>(«Titolo originale»)</small></h2>'),
      pagina(59, '<p>continua</p>'),
      pagina(60, '<h1><span class="cap">Capitolo 6</span>La fine del lavoro</h1>'),
    ),
  );
  assert.deepEqual(capitoli.map((c) => [c.id, c.titolo, c.pagine]), [
    ['capitolo-5', 'Liberi dai legami', { da: 58, a: 59 }],
    ['capitolo-6', 'La fine del lavoro', { da: 60, a: 60 }],
  ]);
  assert.equal(capitoli[0].sezioni[0].titolo, 'Una parola');
});

test('dividiCapitoli non perde e non ripete pagine, e ogni capitolo è un documento completo', () => {
  const pagine = [1, 2, 3, 4, 5].map((n) => pagina(n, `<h1>T${n}</h1>`, `Capitolo ${Math.ceil(n / 2)} · X${Math.ceil(n / 2)}`));
  const capitoli = dividiCapitoli(documento(...pagine));
  assert.deepEqual(capitoli.flatMap((c) => [...c.html.matchAll(/id="p(\d)"/g)].map((x) => Number(x[1]))), [1, 2, 3, 4, 5]);
  for (const c of capitoli) {
    assert.match(c.html, /^<!DOCTYPE html>/);
    assert.equal(c.html.match(/<\/body>/g)?.length, 1);
    assert.match(c.html, /<\/html>\s*$/);
  }
});

test('dividiCapitoli rifiuta un documento senza pagine o senza capitolo iniziale', () => {
  assert.throws(() => dividiCapitoli('<html><body><p>x</p></body></html>'), /nessuna pagina/);
  assert.throws(() => dividiCapitoli(documento(pagina(1, '<h1>Senza capitolo</h1>'))), /prima pagina/);
  assert.equal(idDa("Età · l'Io"), 'eta-l-io');
});
