import { fail, redirect } from '@sveltejs/kit';
import { calcularMarcador, puntosDesdeTexto } from '#lib/arbitraje.ts';
import { esFormato, textoDelFormulario } from '#lib/marcador.ts';
import { leerJugadoresArbitrables, registrarPartidoArbitrado } from '#lib/partidos.ts';
import type { Actions, PageServerLoad } from './$types';

// Arbitrar un partido (R23). Los puntos se cuentan en el móvil, sin hablar con el
// servidor; al terminar, el formulario envía aquí la lista de puntos.
export const load: PageServerLoad = async ({ locals, url }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	return {
		jugadores: await leerJugadoresArbitrables(locals.supabase),
		// `/arbitrage?enregistre` tras registrar: muestra "Match enregistré".
		recienRegistrado: url.searchParams.has('enregistre')
	};
};

export const actions = {
	default: async ({ request, locals }) => {
		const usuario = await locals.obtenerUsuario();
		if (!locals.supabase || !usuario) redirect(303, '/');

		const formulario = await request.formData();
		const jugadorA = textoDelFormulario(formulario, 'jugador_a');
		const jugadorB = textoDelFormulario(formulario, 'jugador_b');
		const formato = textoDelFormulario(formulario, 'formato');
		const puntos = puntosDesdeTexto(textoDelFormulario(formulario, 'puntos'));

		if (!jugadorA || !jugadorB || jugadorA === jugadorB) {
			return fail(400, { error: 'Choisis deux joueurs différents.' });
		}
		if (!esFormato(formato)) return fail(400, { error: 'Choisis le format du match.' });
		if (puntos === null) return fail(400, { error: 'Le score envoyé est illisible.' });

		// El marcador se vuelve a calcular aquí a partir de los puntos: el servidor no se
		// fía de un marcador ya hecho que venga del navegador.
		const marcador = calcularMarcador(formato, puntos);
		if (!marcador.terminado && !marcador.puedeTerminar) {
			return fail(400, { error: 'Le match n’est pas terminé.' });
		}

		const resultado = await registrarPartidoArbitrado(locals.supabase, {
			jugadorA,
			jugadorB,
			formato,
			juegos: marcador.juegos
		});
		if (!resultado.ok) return fail(400, { error: resultado.error });

		redirect(303, '/arbitrage?enregistre');
	}
} satisfies Actions;
