/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { sqlPesca } from '../src/lib/pesca.ts';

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

test('aperte su Beck: due domande di capitoli diversi', () => {
  const db = banca();
  const file = new Map(db.prepare("SELECT id, file FROM domande WHERE lotto = 'beck-esame'").all().map((r) => [String(r.id), String(r.file)]));
  for (let i = 0; i < 10; i++) {
    const due = pesca(db, sqlPesca({ lotto: true, alternaCapitoli: true }), SOCIOLOGIA, 'aperta', 'beck-esame', 2);
    assert.equal(due.length, 2);
    assert.notEqual(file.get(due[0]), file.get(due[1]));
  }
});
