/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { sqlPesca, CROCETTE_CAPITOLO, FILTRO_NUCLEI } from '../src/lib/pesca.ts';

const SOCIOLOGIA = 'SP-70011';
const cartella = new URL('../migrations/', import.meta.url);

/** Banca vera: tutte le migrazioni su un database in memoria. */
function banca() {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(cartella).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, cartella), 'utf8'));
  return db;
}
const pesca = (db: DatabaseSync, sql: string, ...valori: (string | number)[]) => db.prepare(sql).all(...valori).map((r) => String(r.id));
const segna = (db: DatabaseSync, ids: string[]) => ids.forEach((id) => db.prepare('UPDATE domande SET usata = usata + 1 WHERE id = ?').run(id));

test('crocette di Sociologia: nessuna si ripete finché la banca non è finita', () => {
  const db = banca();
  const totale = Number(db.prepare("SELECT COUNT(*) AS n FROM domande WHERE lotto = 'manuale-esame'").get()!.n);
  const viste = new Set<string>();
  for (let i = 0; i < Math.floor(totale / 15); i++) {
    const test = pesca(db, sqlPesca({ lotto: true }), SOCIOLOGIA, 'multipla', 'manuale-esame', 15);
    assert.equal(test.length, 15);
    for (const id of test) assert.ok(!viste.has(id), `${id} esce due volte`);
    test.forEach((id) => viste.add(id));
    segna(db, test);
  }
  // Finite le nuove, si ricomincia: il test è sempre completo.
  assert.equal(new Set(pesca(db, sqlPesca({ lotto: true }), SOCIOLOGIA, 'multipla', 'manuale-esame', 15)).size, 15);
});

test('crocette di Sociologia: a caso su tutto il manuale, non una per capitolo', () => {
  const db = banca();
  const capitoli = new Map(db.prepare("SELECT id, nucleo FROM domande WHERE lotto = 'manuale-esame'").all().map((r) => [String(r.id), String(r.nucleo)]));
  const quanti = new Set(capitoli.values()).size;
  const estrazioni = Array.from({ length: 30 }, () => pesca(db, sqlPesca({ lotto: true }), SOCIOLOGIA, 'multipla', 'manuale-esame', 15));
  assert.ok(estrazioni.some((t) => new Set(t.map((id) => capitoli.get(id))).size < quanti), 'ogni estrazione copre tutti i capitoli: pesca a giro');
  assert.ok(new Set(estrazioni.map((t) => t.join())).size > 1, 'estrazioni tutte uguali');
});

test('crocette di un capitolo: 15 diverse, solo di quel capitolo, prima le mai uscite', () => {
  const db = banca();
  const nuclei = new Map(db.prepare("SELECT id, nucleo FROM domande WHERE lotto = 'manuale-esame' AND archiviata = 0").all().map((r) => [String(r.id), String(r.nucleo)]));
  // Ogni crocetta del manuale appartiene a un capitolo e a uno solo.
  assert.deepEqual(Object.values(CROCETTE_CAPITOLO).flat().sort(), [...new Set(nuclei.values())].sort());
  for (const [file, suoi] of Object.entries(CROCETTE_CAPITOLO)) {
    const estrai = () => pesca(db, sqlPesca({ filtro: FILTRO_NUCLEI, lotto: true }), SOCIOLOGIA, 'multipla', JSON.stringify(suoi), 'manuale-esame', 15);
    const prima = estrai();
    assert.equal(new Set(prima).size, 15, file);
    assert.ok(prima.every((id) => suoi.includes(nuclei.get(id)!)), file);
    segna(db, prima);
    const totale = [...nuclei.values()].filter((n) => suoi.includes(n)).length;
    assert.equal(estrai().filter((id) => !prima.includes(id)).length, Math.min(15, totale - 15), file);
  }
});

test('aperte su Beck: due domande di capitoli diversi', () => {
  const db = banca();
  const file = new Map(db.prepare("SELECT id, file FROM domande WHERE lotto = 'beck-esame'").all().map((r) => [String(r.id), String(r.file)]));
  for (let i = 0; i < 10; i++) {
    const due = pesca(db, sqlPesca({ lotto: true, alternaCapitoli: true }), SOCIOLOGIA, 'aperta', 'beck-esame', 2);
    assert.equal(due.length, 2);
    assert.notEqual(file.get(due[0]), file.get(due[1]));
  }
});

test('esame Beck: 8 domande nuove per capitolo, prima le 4 del corso', () => {
  const db = banca();
  for (let n = 1; n <= 6; n++) {
    const prima = pesca(db, sqlPesca({ filtro: 'capitolo_beck = ?' }), SOCIOLOGIA, 'aperta', n, 4);
    assert.deepEqual(prima.sort(), [1, 2, 3, 4].map((i) => `sociologia-beck-c${n}d${i}`));
    segna(db, prima);
    const dopo = pesca(db, sqlPesca({ filtro: 'capitolo_beck = ?' }), SOCIOLOGIA, 'aperta', n, 4);
    assert.equal(dopo.length, 4);
    assert.ok(dopo.every((id) => !prima.includes(id)));
  }
});

test('esame Beck su tutti i capitoli: quattro capitoli diversi, 6 esami con le sole domande del corso', () => {
  const db = banca();
  const cap = new Map(db.prepare('SELECT id, capitolo_beck AS c, docente FROM domande WHERE capitolo_beck IS NOT NULL').all().map((r) => [String(r.id), r]));
  for (let i = 0; i < 6; i++) {
    const ids = pesca(db, sqlPesca({ filtro: 'capitolo_beck > ?', alternaBeck: true }), SOCIOLOGIA, 'aperta', 0, 4);
    assert.equal(new Set(ids.map((id) => cap.get(id)!.c)).size, 4);
    if (i === 0) assert.ok(ids.every((id) => cap.get(id)!.docente === 1));
    segna(db, ids);
  }
});

test("test d'esame: le aperte su Beck partono dalle domande del corso", () => {
  const db = banca();
  const due = pesca(db, sqlPesca({ lotto: true, alternaCapitoli: true }), SOCIOLOGIA, 'aperta', 'beck-esame', 2);
  assert.ok(due.every((id) => /^sociologia-beck-c\dd\d$/.test(id)), due.join());
});

test('esame Beck: rubriche valide e nuclei esistenti', () => {
  const db = banca();
  const righe = db.prepare("SELECT d.*, n.file AS file_nucleo FROM domande d LEFT JOIN nuclei n ON n.codice = d.codice AND n.id = d.nucleo WHERE d.id LIKE 'sociologia-beck-c%'").all();
  assert.equal(righe.length, 48);
  for (const r of righe) {
    assert.equal(r.file, r.file_nucleo, String(r.id));
    assert.ok(JSON.parse(String(r.punti_chiave)).length >= 4);
  }
});

test('le domande parlano della materia, mai degli schemi o degli appunti', () => {
  const righe = banca().prepare("SELECT id, testo, opzioni, spiegazione, risposta_modello FROM domande WHERE archiviata = 0").all();
  const rimando = /\b(negli|degli|gli|dagli) (schemi|appunti)\b|\bnel kit\b/i;
  const sbagliate = righe.filter((r) => [r.testo, r.opzioni, r.spiegazione, r.risposta_modello].some((t) => rimando.test(String(t ?? ''))));
  assert.deepEqual(sbagliate.map((r) => r.id), []);
});

test('crocette di Sociologia: 4 opzioni diverse e la giusta non si riconosce dalla lunghezza', () => {
  const righe = banca().prepare("SELECT id, opzioni, corretta FROM domande WHERE codice = ? AND tipo = 'multipla' AND archiviata = 0").all(SOCIOLOGIA);
  let piuLunga = 0;
  for (const r of righe) {
    const opzioni = JSON.parse(String(r.opzioni)) as string[];
    assert.equal(new Set(opzioni).size, 4, String(r.id));
    const giusta = opzioni[Number(r.corretta)].length;
    if (opzioni.every((o, i) => i === Number(r.corretta) || o.length < giusta)) piuLunga++;
  }
  assert.ok(piuLunga / righe.length < 0.4, `la giusta è la più lunga in ${piuLunga} su ${righe.length}`);
});

test('le aperte su Beck si capiscono da sole: citano sempre Beck', () => {
  const righe = banca().prepare("SELECT id, testo FROM domande WHERE id LIKE 'sociologia-beck-%' AND tipo = 'aperta' AND archiviata = 0").all();
  assert.ok(righe.length >= 100);
  assert.deepEqual(righe.filter((r) => !String(r.testo).includes('Beck')).map((r) => r.id), []);
});
