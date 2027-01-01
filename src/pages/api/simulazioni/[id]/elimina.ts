import type { APIRoute } from 'astro';
import { controllaOrigine } from '../../../../lib/origine';
import { env } from 'cloudflare:workers';
import { getMaterie } from '../../../../lib/percorso';
import { eliminaSimulazione } from '../../../../lib/simulazioni';
import { leggiFiltri, queryFiltri } from '../../../../lib/risultati';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, locals, params }) => {
  const bloccata = controllaOrigine({ request, url, locals });
  if (bloccata) return bloccata;
  // Dalla pagina dei risultati si torna lì, con gli stessi filtri.
  const dati = await request.formData().catch(() => null);
  const filtri = dati?.get('risultati');
  const sim = await env.DB.prepare('SELECT codice FROM simulazioni WHERE id = ?').bind(String(params.id)).first<{ codice: string }>();
  if (sim) await eliminaSimulazione(String(params.id));
  const materia = sim ? (await getMaterie()).find((m) => m.codice === sim.codice) : null;
  if (materia && typeof filtri === 'string') {
    const q = new URLSearchParams(queryFiltri(leggiFiltri(new URLSearchParams(filtri))));
    q.set('eliminata', '1');
    return new Response(null, { status: 303, headers: { Location: `/materie/${materia.slug}/risultati?${q}#elenco` } });
  }
  return new Response(null, { status: 303, headers: { Location: materia ? `/materie/${materia.slug}?esito=simulazione-eliminata#simula` : '/' } });
};
