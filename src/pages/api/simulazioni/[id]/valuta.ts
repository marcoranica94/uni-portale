import type { APIRoute } from 'astro';
import { controllaOrigine } from '../../../../lib/origine';
import { valutaConAgente } from '../../../../lib/simulazioni';

export const prerender = false;

/** Prova consegnata con l'autocorrezione: manda le aperte all'agente, che dà punti e voto. */
export const POST: APIRoute = async ({ request, url, locals, params }) => {
  const bloccata = controllaOrigine({ request, url, locals });
  if (bloccata) return bloccata;
  await valutaConAgente(String(params.id));
  return new Response(null, { status: 303, headers: { Location: `/simulazioni/${params.id}` } });
};
