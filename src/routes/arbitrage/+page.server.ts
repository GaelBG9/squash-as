import { fail, redirect } from '@sveltejs/kit';
import { calcularMarcador, puntosDesdeTexto } from '#lib/arbitraje.ts';
import {
	buscarCruce,
	leerCuadro,
	leerPartidosDeTorneo,
	nombreCruce,
	partidoDeCruce
} from '#lib/cuadro.ts';
import { esFormato, textoDelFormulario } from '#lib/marcador.ts';
import { leerJugadoresArbitrables, registrarPartidoArbitrado } from '#lib/partidos.ts';
import type { Resultado } from '#lib/resultado.ts';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { leerId, leerTorneo, type Inscrito } from '#lib/torneos.ts';
import type { Actions, PageServerLoad } from './$types';

/** Un partido de un cuadro que se va a arbitrar (tarea 2.8b). */
export type PartidoDeCuadro = {
	id: number;
	nombre: string;
	/** "Demi-finale", "Consolante · Quart de finale"... */
	ronda: string;
	jugadorA: Inscrito;
	jugadorB: Inscrito;
};

/**
 * `/arbitrage?tournoi=7&a=…&b=…` (botón « Arbitrer » del cuadro): comprueba que los
 * dos jugadores se enfrentan en el cuadro y que su partido no está ya registrado. La
 * base de datos lo vuelve a comprobar al registrar; aquí sirve para enseñar la ronda,
 * o un error claro antes de empezar a contar puntos.
 */
async function leerPartidoDeCuadro(
	cliente: ClienteSupabase,
	torneo: number | null,
	a: string,
	b: string
): Promise<Resultado<PartidoDeCuadro>> {
	if (torneo === null) return { ok: false, error: 'Tournoi introuvable.' };
	const [leido, plazas, partidos] = await Promise.all([
		leerTorneo(cliente, torneo),
		leerCuadro(cliente, torneo),
		leerPartidosDeTorneo(cliente, torneo)
	]);
	if (!leido.ok) return leido;
	if (!plazas.ok) return plazas;
	if (!partidos.ok) return partidos;
	if (!leido.datos) return { ok: false, error: 'Tournoi introuvable.' };

	const cruce = buscarCruce(plazas.datos, a, b);
	const jugadorA = plazas.datos.find((p) => p.jugador?.id === a)?.jugador;
	const jugadorB = plazas.datos.find((p) => p.jugador?.id === b)?.jugador;
	if (!cruce || !jugadorA || !jugadorB) {
		return { ok: false, error: 'Ces joueurs ne s’affrontent pas dans le tableau de ce tournoi.' };
	}
	if (partidoDeCruce(partidos.datos, a, b)) {
		return { ok: false, error: 'Ce match du tableau est déjà enregistré.' };
	}
	return {
		ok: true,
		datos: {
			id: leido.datos.id,
			nombre: leido.datos.nombre,
			ronda: nombreCruce(cruce.cuadro, cruce.ronda),
			jugadorA,
			jugadorB
		}
	};
}

// Arbitrar un partido (R23). Los puntos se cuentan en el móvil, sin hablar con el
// servidor; al terminar, el formulario envía aquí la lista de puntos.
export const load: PageServerLoad = async ({ locals, url }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	// Partido de torneo: los jugadores ya están decididos por el cuadro.
	if (url.searchParams.has('tournoi')) {
		return {
			torneo: await leerPartidoDeCuadro(
				locals.supabase,
				leerId(url.searchParams.get('tournoi')),
				url.searchParams.get('a') ?? '',
				url.searchParams.get('b') ?? ''
			),
			jugadores: null,
			recienRegistrado: false
		};
	}

	return {
		torneo: null,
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
		// Campo oculto, solo en un partido de torneo.
		const textoTorneo = textoDelFormulario(formulario, 'torneo');
		const torneo = textoTorneo === '' ? undefined : leerId(textoTorneo);

		if (torneo === null) return fail(400, { error: 'Tournoi introuvable.' });
		if (!jugadorA || !jugadorB || jugadorA === jugadorB) {
			return fail(400, { error: 'Choisis deux joueurs différents.' });
		}
		if (!esFormato(formato)) return fail(400, { error: 'Choisis le format du match.' });
		// R19: un partido de torneo es un partido completo, nunca juegos libres.
		if (torneo !== undefined && formato === 'libre') {
			return fail(400, { error: 'Un match de tournoi se joue au meilleur des 3 ou des 5 jeux.' });
		}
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
			juegos: marcador.juegos,
			torneo
		});
		if (!resultado.ok) return fail(400, { error: resultado.error });

		// Un partido de torneo vuelve al cuadro; un entrenamiento, a esta página.
		redirect(303, torneo === undefined ? '/arbitrage?enregistre' : `/tournois/${torneo}?arbitre`);
	}
} satisfies Actions;
