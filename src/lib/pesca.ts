/**
 * Query che pesca le domande di una prova. Modulo puro, senza dipendenze da Cloudflare:
 * si prova con node:sqlite sulle migrazioni vere (tests/pesca.test.ts).
 */

export interface Pesca {
  /** Condizione in più sulle domande (es. un capitolo), con un solo segnaposto. */
  filtro?: string;
  /** Limita a un lotto di domande. */
  lotto?: boolean;
  /** Alterna i capitoli: una domanda per file prima di tornare sullo stesso. */
  alternaCapitoli?: boolean;
  /** Come `alternaCapitoli`, ma per capitolo del libro di Beck. */
  alternaBeck?: boolean;
}

/**
 * Prima le domande uscite meno volte, poi a caso: finché ce ne sono di mai uscite, nessuna si ripete.
 * A parità di uscite passano avanti quelle date da chi insegna.
 * Parametri, nell'ordine: codice, tipo, [filtro], [lotto], quante.
 */
export function sqlPesca({ filtro, lotto = false, alternaCapitoli = false, alternaBeck = false }: Pesca = {}): string {
  const condizioni = `codice = ? AND tipo = ? AND archiviata = 0 AND nucleo != 'APERTURA'${filtro ? ` AND ${filtro}` : ''}${lotto ? ' AND lotto = ?' : ''}`;
  const gruppo = alternaBeck ? 'capitolo_beck' : alternaCapitoli ? 'file' : null;
  return gruppo
    ? `SELECT id FROM (
         SELECT id, usata, docente, ROW_NUMBER() OVER (PARTITION BY ${gruppo} ORDER BY usata, docente DESC, RANDOM()) AS giro
         FROM domande WHERE ${condizioni}
       ) ORDER BY usata, giro, docente DESC, RANDOM() LIMIT ?`
    : `SELECT id FROM domande WHERE ${condizioni} ORDER BY usata, docente DESC, RANDOM() LIMIT ?`;
}

/** Crocette del manuale per capitolo: file pubblicato degli schemi -> nuclei delle domande. */
export const CROCETTE_CAPITOLO: Record<string, string[]> = {
  'manuale-schemi/capitolo-1.html': ['M01A', 'M01B', 'M01'],
  'manuale-schemi/capitolo-2.html': ['M02'],
  'manuale-schemi/capitolo-3.html': ['M03'],
  'manuale-schemi/capitolo-4.html': ['M04'],
  'manuale-schemi/capitolo-5.html': ['M05'],
  'manuale-schemi/capitolo-6.html': ['M06'],
  'manuale-schemi/capitolo-7.html': ['M07'],
  'manuale-schemi/capitolo-8.html': ['M08'],
  'manuale-schemi/capitolo-13.html': ['M13'],
  'manuale-schemi/ripasso-trasversale.html': ['M99'],
};

/** Filtro sui nuclei di un capitolo: un solo segnaposto, l'elenco in JSON. */
export const FILTRO_NUCLEI = 'nucleo IN (SELECT value FROM json_each(?))';
