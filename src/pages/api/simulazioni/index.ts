import type { APIRoute } from 'astro';
import { controllaOrigine } from '../../../lib/origine';
import { getMaterie } from '../../../lib/percorso';
import { creaSimulazione, creaEsameBeck, creaCrocetteCapitolo, CAPITOLI_BECK, riforniscoBersaglio, argomentiKit, FORMATI, SOCIOLOGIA, DIRITTO_PUBBLICO, type Allenamento, type Bersaglio, type Formato, type Modalita } from '../../../lib/simulazioni';
import { CROCETTE_CAPITOLO } from '../../../lib/pesca';

export const prerender = false;

/** Avvio con un tocco: crea la simulazione e porta subito alla prima domanda. */
export const POST: APIRoute = async ({ request, url, locals }) => {
  const bloccata = controllaOrigine({ request, url, locals });
  if (bloccata) return bloccata;
  const dati = await request.formData();
  const codice = String(dati.get('codice') ?? '');
  const formato = String(dati.get('formato') ?? 'breve') as Formato;
  const modalita: Modalita = dati.get('modalita') === 'orale' ? 'orale' : 'scritto';
  const materia = (await getMaterie()).find((m) => m.codice === codice);
  if (!materia || !Object.hasOwn(FORMATI, formato)) return new Response('Richiesta non valida', { status: 400 });
  // Esame Beck: a voce, su un capitolo del libro (1-6) o su tutti (0).
  const beck = dati.get('beck');
  if (beck !== null) {
    const n = Number(beck);
    if (codice !== SOCIOLOGIA || beck === '' || (n !== 0 && !CAPITOLI_BECK.some((c) => c.n === n))) return new Response('Capitolo non valido', { status: 400 });
    const prova = await creaEsameBeck(n, dati.get('dal_vivo') === '1');
    return new Response(null, { status: 303, headers: { Location: prova ? `/simulazioni/${prova}` : `/materie/${materia.slug}?esito=senza-domande#simula` } });
  }
  // Crocette su un solo capitolo del manuale di Sociologia.
  const crocette = dati.get('crocette');
  if (crocette !== null) {
    const file = String(crocette);
    if (codice !== SOCIOLOGIA || !Object.hasOwn(CROCETTE_CAPITOLO, file)) return new Response('Capitolo non valido', { status: 400 });
    const prova = await creaCrocetteCapitolo(file);
    return new Response(null, { status: 303, headers: { Location: prova ? `/simulazioni/${prova}` : `/materie/${materia.slug}?esito=senza-domande#simula` } });
  }
  // "Allena": un capitolo degli appunti della materia, oppure un argomento del suo kit.
  const capitolo = String(dati.get('capitolo') ?? '');
  const argomento = String(dati.get('argomento') ?? '');
  let bersaglio: Bersaglio | null = null;
  if (capitolo) {
    if (!materia.appunti?.capitoli.some((c) => c.file === capitolo)) return new Response('Capitolo non valido', { status: 400 });
    bersaglio = { tipo: 'capitolo', valore: capitolo };
  } else if (argomento) {
    if (!(await argomentiKit(codice)).some((a) => a.id === argomento)) return new Response('Argomento non valido', { status: 400 });
    bersaglio = { tipo: 'argomento', valore: argomento };
  }
  const valore = dati.get('allenamento');
  let allenamento: Allenamento | null = null;
  if (valore !== null) {
    if (bersaglio || modalita !== 'scritto') return new Response('Allenamento non valido', { status: 400 });
    if (codice === SOCIOLOGIA && (valore === 'manuale' || valore === 'beck' || (valore === 'autonomo' && formato === 'completo'))) {
      allenamento = valore;
    } else if (codice === DIRITTO_PUBBLICO && valore === 'autonomo') {
      allenamento = valore;
    } else {
      return new Response('Allenamento non valido', { status: 400 });
    }
  }
  const id = await creaSimulazione(codice, formato, modalita, dati.get('dal_vivo') === '1', bersaglio, allenamento);
  if (!id && bersaglio) {
    // Poche domande sul bersaglio: le chiede all'agente e torna alla scheda, che mostra l'attesa.
    await riforniscoBersaglio(codice, bersaglio);
    return new Response(null, { status: 303, headers: { Location: `/materie/${materia.slug}?esito=in-preparazione&${bersaglio.tipo}=${encodeURIComponent(bersaglio.valore)}#aula` } });
  }
  if (!id) return new Response(null, { status: 303, headers: { Location: `/materie/${materia.slug}?esito=senza-domande#simula` } });
  return new Response(null, { status: 303, headers: { Location: `/simulazioni/${id}` } });
};
