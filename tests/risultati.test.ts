/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { altezza, elenca, famiglia, leggiFiltri, media, nelPeriodo, puntiPersi, queryFiltri, type ProvaBase } from '../src/lib/risultati.ts';

const prova = (x: Partial<ProvaBase> = {}): ProvaBase => ({
  id: 'a', creata: '2027-01-01T10:00:00.000Z', stato: 'corretta', modalita: 'scritto', voto: 24, punti: 12, massimo: 15,
  capitolo: null, argomento: null, allenamento: null, beck: null, ...x,
});

test('ogni prova va nel suo tipo', () => {
  assert.equal(famiglia(prova()), 'test');
  assert.equal(famiglia(prova({ allenamento: 'autonomo' })), 'test');
  assert.equal(famiglia(prova({ allenamento: 'manuale', capitolo: 'manuale-schemi/capitolo-1.html' })), 'crocette');
  assert.equal(famiglia(prova({ modalita: 'orale', beck: 0 })), 'voce');
  assert.equal(famiglia(prova({ modalita: 'orale' })), 'voce');
  assert.equal(famiglia(prova({ modalita: 'orale', argomento: 'N07' })), 'altre');
  assert.equal(famiglia(prova({ allenamento: 'beck' })), 'altre');
});

test('filtri: andata e ritorno, e i valori sconosciuti si ignorano', () => {
  const q = '?tipo=crocette&periodo=7&esito=insufficienti&ordine=peggiori';
  assert.equal(queryFiltri(leggiFiltri(new URLSearchParams(q))), q);
  assert.equal(queryFiltri(leggiFiltri(new URLSearchParams('?tipo=//evil&periodo=toString&x=1'))), '');
});

test('periodo: conta gli ultimi giorni', () => {
  const ora = Date.parse('2027-01-10T10:00:00.000Z');
  assert.ok(nelPeriodo('2027-01-04T10:00:00.000Z', '7', ora));
  assert.ok(!nelPeriodo('2027-01-02T10:00:00.000Z', '7', ora));
  assert.ok(nelPeriodo('2020-01-01T10:00:00.000Z', 'sempre', ora));
});

test('elenco: esito e ordine, senza voto in fondo', () => {
  const p = [prova({ id: 'a', voto: 30 }), prova({ id: 'b', voto: null }), prova({ id: 'c', voto: 13 }), prova({ id: 'd', voto: null, stato: 'in_corso' })];
  const id = (x: ProvaBase[]) => x.map((y) => y.id).join('');
  assert.equal(id(elenca(p, 'tutti', 'peggiori')), 'cabd');
  assert.equal(id(elenca(p, 'tutti', 'migliori')), 'acbd');
  assert.equal(id(elenca(p, 'insufficienti', 'recenti')), 'c');
  assert.equal(id(elenca(p, 'da-finire', 'recenti')), 'd');
});

test('la media usa solo i voti; senza voto il grafico mostra la quota di crocette', () => {
  const senza = prova({ voto: null, punti: 15, massimo: 15 });
  assert.equal(media([prova({ voto: 30 }), prova({ voto: 26 }), senza]), 28);
  assert.equal(media([senza]), null);
  assert.deepEqual(altezza(senza), { valore: 30, conVoto: false });
  assert.equal(altezza(prova({ stato: 'in_correzione', voto: null })), null);
});

test('punti persi per capitolo, dal più costoso', () => {
  const r = (x: object) => ({ simulazione: 'a', nucleo: 'N02', file: '01.html; 02.html', capitoloBeck: null, punti: 0, massimo: 1, ...x });
  const esito = puntiPersi(
    [r({ nucleo: 'M01A' }), r({ nucleo: 'M01B', punti: 1 }), r({ capitoloBeck: 2, punti: 1.5, massimo: 4 }), r({}), r({ nucleo: 'M02', punti: 1 }), r({ nucleo: 'APERTURA', file: '' })],
    { 'm/1.html': ['M01A', 'M01B'], 'm/2.html': ['M02'] },
  );
  assert.deepEqual(esito.map((x) => [x.tipo, x.valore, x.persi, x.massimo]), [['beck', '2', 2.5, 4], ['appunti', '01.html', 1, 1], ['manuale', 'm/1.html', 1, 2]]);
});
