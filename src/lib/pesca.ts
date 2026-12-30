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
