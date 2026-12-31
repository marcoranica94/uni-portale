import { getCollection, type CollectionEntry } from 'astro:content';
import configMaterie from '../data/materie.json';
import appuntiGenerati from '../data/appunti.generated.json';
import { nomeLeggibile, testoLeggibile, slugDa } from './calcoli';
export { nomeLeggibile, testoLeggibile, slugDa, statoDidattico } from './calcoli';

type Voce = CollectionEntry<'insegnamenti'>['data'];
type Colore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
type ConfigMateria = { slug: string; breve?: string; colore?: Colore; appunti?: string; pdf?: string };
type Pdf = { file: string; bytes: number };

/** Appunti di uno stesso libro, divisi per capitolo. Con capitoli = null sono i capitoli principali della materia (quelli del kit). */
export interface Raccolta {
  id: string;
  titolo: string;
  nota: string | null;
  pdf: Pdf | null;
  capitoli:
    | {
        file: string;
        /** "Capitolo 3", "Parte II"; null per indice e ripasso. */
        etichetta: string | null;
        titolo: string;
        pagine: { da: number; a: number } | null;
        sezioni: { id: string; titolo: string }[];
      }[]
    | null;
}
type Appunti = { slug: string; capitoli: { file: string; titolo: string }[]; pdf: Pdf | null; raccolte: Raccolta[]; impronta: string };

export type Periodo = 'I semestre' | 'II semestre' | 'Annuale' | 'Da definire';
export type TipoEsame = 'Scritto' | 'Orale' | 'Relazione e discussione' | 'Da definire';

export interface Materia {
  id: string;
  codice: string | null;
  slug: string;
  nome: string;
  breve: string;
  anno: number;
  periodo: Periodo;
  date: string | null;
  cfu: number;
  colore: Colore;
  docenti: string[];
  sceltaVincolata: boolean;
  alternative: string[];
  esame: { tipo: TipoEsame; dalCatalogo: boolean; dettagli: string | null };
  programma: string[];
  obiettivi: string | null;
  url: string | null;
  appunti: Appunti | null;
}

function periodo(semestre: string | null): { periodo: Periodo; date: string | null } {
  if (!semestre) return { periodo: 'Da definire', date: null };
  const date = semestre.match(/\(([^)]+)\)/)?.[1] ?? null;
  if (/^primo/i.test(semestre)) return { periodo: 'I semestre', date };
  if (/^secondo/i.test(semestre)) return { periodo: 'II semestre', date };
  if (/^annuale/i.test(semestre)) return { periodo: 'Annuale', date };
  return { periodo: 'Da definire', date };
}

function tipoEsame(esame: Voce['esame']): Materia['esame'] {
  const tipo = esame?.tipo ?? '';
  const dalCatalogo = /solo campo del catalogo/i.test(tipo);
  let t: TipoEsame = 'Da definire';
  if (/^scritto/i.test(tipo)) t = 'Scritto';
  else if (/^orale/i.test(tipo)) t = 'Orale';
  else if (/^relazione/i.test(tipo)) t = 'Relazione e discussione';
  return { tipo: t, dalCatalogo, dettagli: esame?.dettagli ? testoLeggibile(esame.dettagli) : null };
}

let cache: Materia[] | null = null;

export async function getMaterie(): Promise<Materia[]> {
  if (cache) return cache;
  const voci = (await getCollection('insegnamenti')).sort((a, b) => a.data.ordine - b.data.ordine);
  const config = configMaterie as unknown as Record<string, ConfigMateria>;
  const appunti = appuntiGenerati as Record<string, Appunti>;
  cache = voci.map((voce, i) => {
    const d = voce.data;
    const cfg = (d.codice && config[d.codice]) || undefined;
    const nome = nomeLeggibile(d.nome);
    const { periodo: p, date } = periodo(d.semestre);
    return {
      id: voce.id,
      codice: d.codice,
      slug: cfg?.slug ?? slugDa(nome),
      nome,
      breve: cfg?.breve ?? nome,
      anno: d.anno,
      periodo: p,
      date,
      cfu: d.cfu,
      colore: cfg?.colore ?? (((i % 8) + 1) as Colore),
      docenti: (d.docenti ?? []).map((n) => n.replace(/\s*\(.*\)$/, '')),
      sceltaVincolata: /scelta vincolata/i.test(d.tipologia ?? ''),
      alternative: Array.isArray(d.alternative) ? d.alternative : [],
      esame: tipoEsame(d.esame),
      programma: (d.programma ?? []).map(testoLeggibile),
      obiettivi: d.obiettivi ? testoLeggibile(d.obiettivi) : null,
      url: d.url ?? null,
      appunti: (d.codice && appunti[d.codice]) || null,
    };
  });
  return cache;
}

/** Titolo di un documento degli appunti citato da una domanda o da una prova: un capitolo, anche di una raccolta, o il PDF di una raccolta. */
export function titoloDocumento(materia: Materia | null | undefined, file: string): string {
  const pdf = materia?.appunti?.raccolte.find((r) => r.pdf?.file === file);
  if (pdf) return `${pdf.titolo} (PDF)`;
  const c = materia?.appunti?.raccolte.flatMap((r) => r.capitoli ?? []).find((x) => x.file === file);
  if (c) return c.etichetta ? `${c.etichetta}: ${c.titolo}` : c.titolo;
  return materia?.appunti?.capitoli.find((c) => c.file === file)?.titolo ?? file;
}

/** Quanti documenti di appunti ha la materia, raccolte comprese. */
export function contaDocumenti(appunti: Appunti): number {
  return appunti.capitoli.length + appunti.raccolte.reduce((n, r) => n + (r.capitoli?.length ?? 0), 0);
}

export const ORDINE_PERIODI: Periodo[] = ['I semestre', 'II semestre', 'Annuale', 'Da definire'];

export const CFU_TOTALI = 180;
