import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { controllaOrigine } from '../../../../lib/origine';
import { metricheParlato, type Parola } from '../../../../lib/calcoli';
import { chiediProssima, salvaTrascrizione, SOCIOLOGIA } from '../../../../lib/simulazioni';

export const prerender = false;

const MODELLO = '@cf/openai/whisper-large-v3-turbo';
const MAX_BYTE = 25 * 1024 * 1024;
// Spinge Whisper a trascrivere anche gli intercalari, che altrimenti tende a ripulire.
// Il lessico della materia aiuta a riconoscere i termini tecnici.
const PROMPT = 'Ehm, allora... cioè, diciamo che, uhm, lo Stato è un ordinamento giuridico, insomma.';
const PROMPT_SOCIOLOGIA =
  "Ehm, allora... cioè, diciamo che, uhm, per Ulrich Beck l'individualizzazione, l'effetto boomerang, l'effetto ascensore, la società cetuale, Marx, Weber, Simmel, insomma.";

// Dettatura nello scritto: testo pulito, con i termini della domanda a cui si risponde.
const LESSICO_SOCIOLOGIA =
  'Ulrich Beck, La società del rischio: modernizzazione riflessiva, individualizzazione, effetto boomerang, effetto ascensore, società cetuale, Marx, Weber, Durkheim, Simmel.';

interface UscitaWhisper {
  text?: string;
  transcription_info?: { duration?: number };
  segments?: { words?: Parola[] }[];
  words?: Parola[];
}

/** Base64 a blocchi (piano B se il modello non accetta il corpo binario). */
function base64(buffer: ArrayBuffer): string {
  const byte = new Uint8Array(buffer);
  let binario = '';
  for (let i = 0; i < byte.length; i += 0x8000) binario += String.fromCharCode(...byte.subarray(i, i + 0x8000));
  return btoa(binario);
}

const json = (dati: unknown, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

/**
 * Riceve la registrazione di una risposta orale, la trascrive con Whisper (Workers AI),
 * calcola le metriche del parlato e salva SOLO testo e metriche: l'audio resta in memoria e viene scartato.
 * Con `parte=dettatura` (scritto) restituisce il testo e non salva nulla: finisce nel campo della risposta.
 */
export const POST: APIRoute = async ({ request, url, locals, params }) => {
  const bloccata = controllaOrigine({ request, url, locals });
  if (bloccata) return bloccata;

  const ordine = Number(url.searchParams.get('ordine'));
  const dettatura = url.searchParams.get('parte') === 'dettatura';
  const parte = url.searchParams.get('parte') === 'approfondimento' ? 'approfondimento' : 'principale';
  if (!Number.isInteger(ordine) || ordine < 1) return json({ errore: 'Domanda non indicata.' }, 400);
  const tipo = (request.headers.get('Content-Type') ?? '').split(';')[0].trim() || 'audio/webm';
  if (!/^(audio|video)\//.test(tipo)) return json({ errore: 'Formato non audio.' }, 415);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTE) return json({ errore: 'Registrazione troppo lunga.' }, 413);

  const audio = await request.arrayBuffer();
  if (audio.byteLength < 2000) return json({ errore: 'Registrazione vuota o troppo breve.' }, 400);
  if (audio.byteLength > MAX_BYTE) return json({ errore: 'Registrazione troppo lunga.' }, 413);

  const sim = await env.DB.prepare(
    `SELECT s.codice, s.stato, s.modalita, d.testo FROM simulazioni s
     JOIN risposte r ON r.simulazione = s.id AND r.ordine = ? JOIN domande d ON d.id = r.domanda WHERE s.id = ?`,
  )
    .bind(ordine, String(params.id))
    .first<{ codice: string; stato: string; modalita: string; testo: string }>();
  if (!sim) return json({ errore: 'Domanda non trovata.' }, 404);
  if (dettatura && (sim.stato !== 'in_corso' || sim.modalita !== 'scritto')) return json({ errore: 'Prova non più modificabile.' }, 409);
  const sociologia = sim.codice === SOCIOLOGIA;
  const prompt = dettatura ? `${sociologia ? `${LESSICO_SOCIOLOGIA} ` : ''}${sim.testo}` : sociologia ? PROMPT_SOCIOLOGIA : PROMPT;
  const opzioni = { language: 'it', task: 'transcribe', initial_prompt: prompt };
  let uscita: UscitaWhisper;
  try {
    // Senza conversione in base64: il modello accetta il corpo binario con il tipo.
    uscita = (await env.AI.run(MODELLO, { audio: { body: new Response(audio).body, contentType: tipo }, ...opzioni })) as UscitaWhisper;
  } catch {
    try {
      uscita = (await env.AI.run(MODELLO, { audio: base64(audio), ...opzioni })) as UscitaWhisper;
    } catch (e) {
      return json({ errore: `Trascrizione non riuscita: ${e instanceof Error ? e.message : String(e)}` }, 502);
    }
  }

  const testo = (uscita.text ?? '').trim();
  const parole = uscita.words ?? (uscita.segments ?? []).flatMap((s) => s.words ?? []);
  const metriche = metricheParlato(parole, uscita.transcription_info?.duration ?? null);
  if (!testo) return json({ errore: 'Non ho sentito parole: riprova avvicinandoti al microfono.' }, 422);

  if (dettatura) return json({ trascrizione: testo });

  const salvata = await salvaTrascrizione(String(params.id), ordine, testo, metriche, parte);
  if (!salvata) return json({ errore: 'Simulazione non più modificabile.' }, 409);
  // Orale dal vivo: con la risposta in mano il docente prepara la domanda successiva.
  if (parte === 'principale') await chiediProssima(String(params.id), ordine + 1).catch(() => false);
  return json({ trascrizione: testo, metriche });
};
