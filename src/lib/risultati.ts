/**
 * Pagina dei risultati di una materia: tipi di prova, filtri, medie e punti persi.
 * Modulo puro, senza dipendenze da Cloudflare (tests/risultati.test.ts).
 */

export type Famiglia = 'test' | 'crocette' | 'voce' | 'altre';
export const FAMIGLIE: Famiglia[] = ['test', 'crocette', 'voce', 'altre'];
export const PERIODI = { '7': '7 giorni', '30': '30 giorni', sempre: 'Sempre' } as const;
export const ESITI = { tutti: 'Tutte', insufficienti: 'Sotto il 18', 'da-finire': 'Da finire' } as const;
export const ORDINI = { recenti: 'Più recenti', peggiori: 'Voto più basso', migliori: 'Voto più alto' } as const;
export const SUFFICIENZA = 18;

export interface ProvaBase {
  id: string;
  creata: string;
  stato: 'in_corso' | 'in_correzione' | 'corretta';
  modalita: 'scritto' | 'orale';
  voto: number | null;
  punti: number | null;
  massimo: number | null;
  capitolo: string | null;
  argomento: string | null;
  allenamento: string | null;
  beck: number | null;
}

/** Tipo di prova: solo prove dello stesso tipo si confrontano tra loro. */
export function famiglia(p: Pick<ProvaBase, 'modalita' | 'capitolo' | 'argomento' | 'allenamento' | 'beck'>): Famiglia {
  if (p.beck !== null) return 'voce';
  if (p.allenamento === 'manuale') return 'crocette';
  if (p.allenamento === 'beck' || p.capitolo || p.argomento) return 'altre';
  return p.modalita === 'orale' ? 'voce' : 'test';
}

export interface Filtri {
  tipo: Famiglia | 'tutte';
  periodo: keyof typeof PERIODI;
  esito: keyof typeof ESITI;
  ordine: keyof typeof ORDINI;
}
export const FILTRI_BASE: Filtri = { tipo: 'tutte', periodo: 'sempre', esito: 'tutti', ordine: 'recenti' };

/** Filtri dall'indirizzo: un valore sconosciuto vale come nessun filtro. */
export function leggiFiltri(q: URLSearchParams): Filtri {
  const scelto = <T extends string>(nome: string, ammessi: readonly string[], base: T) => {
    const v = q.get(nome);
    return v !== null && ammessi.includes(v) ? (v as T) : base;
  };
  return {
    tipo: scelto('tipo', FAMIGLIE, FILTRI_BASE.tipo),
    periodo: scelto('periodo', Object.keys(PERIODI), FILTRI_BASE.periodo),
    esito: scelto('esito', Object.keys(ESITI), FILTRI_BASE.esito),
    ordine: scelto('ordine', Object.keys(ORDINI), FILTRI_BASE.ordine),
  };
}

/** Indirizzo dei filtri, senza quelli lasciati al valore di base. */
export function queryFiltri(f: Filtri): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(FILTRI_BASE) as (keyof Filtri)[]) if (f[k] !== FILTRI_BASE[k]) q.set(k, f[k]);
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const nelPeriodo = (creata: string, periodo: Filtri['periodo'], adesso = Date.now()) =>
  periodo === 'sempre' || new Date(creata).getTime() >= adesso - Number(periodo) * 86_400_000;

/** Elenco: filtro sull'esito e ordine. Chi non ha voto va in fondo quando si ordina per voto. */
export function elenca<T extends ProvaBase>(prove: T[], esito: Filtri['esito'], ordine: Filtri['ordine']): T[] {
  const scelte = prove.filter((p) =>
    esito === 'insufficienti' ? p.voto !== null && p.voto < SUFFICIENZA : esito === 'da-finire' ? p.stato === 'in_corso' : true,
  );
  const recenti = (a: T, b: T) => b.creata.localeCompare(a.creata);
  if (ordine === 'recenti') return scelte.sort(recenti);
  const verso = ordine === 'migliori' ? -1 : 1;
  return scelte.sort((a, b) => {
    if (a.voto === null || b.voto === null) return a.voto === b.voto ? recenti(a, b) : a.voto === null ? 1 : -1;
    return (a.voto - b.voto) * verso || recenti(a, b);
  });
}

/** Altezza nel grafico, in trentesimi: il voto, o la quota di crocette giuste se la prova non ha voto. */
export function altezza(p: ProvaBase): { valore: number; conVoto: boolean } | null {
  if (p.stato !== 'corretta') return null;
  if (p.voto !== null) return { valore: p.voto, conVoto: true };
  return p.massimo ? { valore: ((p.punti ?? 0) / p.massimo) * 30, conVoto: false } : null;
}

/** Media dei soli voti in trentesimi; null se non ce ne sono. */
export function media(prove: ProvaBase[]): number | null {
  const voti = prove.flatMap((p) => (p.stato === 'corretta' && p.voto !== null ? [p.voto] : []));
  return voti.length ? voti.reduce((a, b) => a + b, 0) / voti.length : null;
}

export interface RigaRisposta {
  simulazione: string;
  nucleo: string;
  file: string;
  capitoloBeck: number | null;
  punti: number;
  massimo: number;
}
/** Dove sta una domanda: capitolo del manuale, capitolo di Beck o capitolo degli appunti del kit. */
export type Luogo = { tipo: 'manuale' | 'beck' | 'appunti'; valore: string };

export function luogo(r: Pick<RigaRisposta, 'nucleo' | 'file' | 'capitoloBeck'>, manuale: Record<string, string[]>): Luogo | null {
  const capitolo = Object.keys(manuale).find((f) => manuale[f].includes(r.nucleo));
  if (capitolo) return { tipo: 'manuale', valore: capitolo };
  if (r.capitoloBeck) return { tipo: 'beck', valore: String(r.capitoloBeck) };
  const file = r.file.split(';')[0].trim();
  return file ? { tipo: 'appunti', valore: file } : null;
}

export interface PuntiPersi extends Luogo {
  persi: number;
  massimo: number;
  domande: number;
}
/** Capitoli in cui si perdono punti, dal più costoso: conta quanto pesano le domande, non quante sono. */
export function puntiPersi(risposte: RigaRisposta[], manuale: Record<string, string[]>): PuntiPersi[] {
  const per = new Map<string, PuntiPersi>();
  for (const r of risposte) {
    const l = luogo(r, manuale);
    if (!l) continue;
    const chiave = `${l.tipo}:${l.valore}`;
    const x = per.get(chiave) ?? { ...l, persi: 0, massimo: 0, domande: 0 };
    x.persi += r.massimo - r.punti;
    x.massimo += r.massimo;
    x.domande += 1;
    per.set(chiave, x);
  }
  return [...per.values()].filter((x) => x.persi > 0).sort((a, b) => b.persi - a.persi || b.persi / b.massimo - a.persi / a.massimo);
}
