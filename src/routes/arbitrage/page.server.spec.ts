import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { actions, load } from './+page.server.ts';

const ID_ARBITRO = '00000000-0000-4000-8000-0000000011e1';
const ID_A = '00000000-0000-4000-8000-0000000011e2';
const ID_B = '00000000-0000-4000-8000-0000000011e3';

const JUGADOR_A = { id: ID_A, nombre: 'Jugador Prueba A' };
const JUGADOR_B = { id: ID_B, nombre: 'Jugador Prueba B' };
const ID_C = '00000000-0000-4000-8000-0000000011e4';

/** Torneo de prueba: A y B se enfrentan en la primera semifinal; C, en la otra. */
const TORNEO = {
	id: 7,
	nombre: 'Open de printemps',
	fecha: '2027-03-15',
	temporada: '2026-2027',
	inscripciones: []
};
const PLAZAS = [
	{ cuadro: 'principal', ronda: 3, posicion: 1, jugador: JUGADOR_A },
	{ cuadro: 'principal', ronda: 3, posicion: 2, jugador: JUGADOR_B },
	{ cuadro: 'principal', ronda: 3, posicion: 3, jugador: { id: ID_C, nombre: 'Jugador Prueba C' } }
];

type Tablas = { torneos?: unknown; cuadros?: unknown[]; partidos?: unknown[] };

/**
 * Cliente falso: cada tabla responde con sus filas (`jugadores`: A y B; las demás,
 * las de `tablas`). Apunta las llamadas a `rpc` y responde con `respuestaRpc`.
 */
function clienteFalso(
	respuestaRpc: { data: unknown; error: { message: string } | null },
	tablas: Tablas = {}
) {
	const llamadasRpc: unknown[][] = [];
	const filas: Record<string, unknown> = {
		jugadores: [JUGADOR_A, JUGADOR_B],
		torneos: 'torneos' in tablas ? tablas.torneos : TORNEO,
		cuadros: tablas.cuadros ?? PLAZAS,
		partidos: tablas.partidos ?? []
	};
	let tabla = '';
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['select', 'order', 'eq', 'maybeSingle']) consulta[metodo] = () => consulta;
	consulta.from = (nombre) => {
		tabla = String(nombre);
		return consulta;
	};
	consulta.overrideTypes = () => Promise.resolve({ data: filas[tabla], error: null });
	consulta.rpc = (...argumentos) => {
		llamadasRpc.push(argumentos);
		return Promise.resolve(respuestaRpc);
	};
	return { cliente: consulta as unknown as ClienteSupabase, llamadasRpc };
}

/** Llama a `load` con la URL `/arbitrage` + `busqueda`. */
function cargar(cliente: ClienteSupabase, busqueda: string) {
	const evento = { locals: locals(cliente), url: new URL(`http://localhost/arbitrage${busqueda}`) };
	return load(evento as unknown as Parameters<typeof load>[0]);
}

function locals(cliente: ClienteSupabase | null, conectado = true): App.Locals {
	return {
		supabase: cliente,
		errorConfig: null,
		obtenerUsuario: () => Promise.resolve(conectado ? ({ id: ID_ARBITRO } as User) : null)
	};
}

/** `n` puntos seguidos para un jugador, como texto ("aaa..."). */
const seguidos = (lado: 'a' | 'b', n: number) => lado.repeat(n);
/** Un juego que llega a 10-10 y lo gana B 12-10. */
const JUEGO_LARGO_B = 'ab'.repeat(10) + 'bb';

async function enviar(campos: Record<string, string>, l: App.Locals) {
	const formulario = new FormData();
	for (const [campo, valor] of Object.entries(campos)) formulario.set(campo, valor);
	const evento = {
		request: new Request('http://localhost/arbitrage', { method: 'POST', body: formulario }),
		locals: l
	};
	try {
		return await actions.default(evento as unknown as Parameters<typeof actions.default>[0]);
	} catch (lanzado) {
		// `redirect()` de SvelteKit no devuelve: lanza un objeto con `status` y `location`.
		return lanzado;
	}
}

const PARTIDO = {
	jugador_a: ID_A,
	jugador_b: ID_B,
	formato: 'mejor_de_3',
	// 11-0, 10-12, 11-0: gana A 2-1.
	puntos: seguidos('a', 11) + JUEGO_LARGO_B + seguidos('a', 11)
};

describe('página de arbitraje: carga', () => {
	it('sin sesión vuelve al inicio', async () => {
		const evento = { locals: locals(null, false), url: new URL('http://localhost/arbitrage') };
		await expect(load(evento as unknown as Parameters<typeof load>[0])).rejects.toMatchObject({
			status: 303,
			location: '/'
		});
	});

	it('con sesión: todos los jugadores y el aviso de partido registrado', async () => {
		const { cliente } = clienteFalso({ data: null, error: null });
		const evento = {
			locals: locals(cliente),
			url: new URL('http://localhost/arbitrage?enregistre')
		};
		const datos = await load(evento as unknown as Parameters<typeof load>[0]);
		expect(datos).toMatchObject({
			recienRegistrado: true,
			jugadores: { ok: true, datos: [{ id: ID_A }, { id: ID_B }] }
		});
	});
});

describe('página de arbitraje: partido de un cuadro (2.8b)', () => {
	it('los dos jugadores del cruce, el torneo y la ronda', async () => {
		const { cliente } = clienteFalso({ data: null, error: null });
		expect(await cargar(cliente, `?tournoi=7&a=${ID_A}&b=${ID_B}`)).toEqual({
			torneo: {
				ok: true,
				datos: {
					id: 7,
					nombre: 'Open de printemps',
					ronda: 'Demi-finales',
					jugadorA: JUGADOR_A,
					jugadorB: JUGADOR_B
				}
			},
			jugadores: null,
			recienRegistrado: false
		});
	});

	it('dos jugadores que no se enfrentan en el cuadro: error', async () => {
		const { cliente } = clienteFalso({ data: null, error: null });
		expect(await cargar(cliente, `?tournoi=7&a=${ID_A}&b=${ID_C}`)).toMatchObject({
			torneo: {
				ok: false,
				error: 'Ces joueurs ne s’affrontent pas dans le tableau de ce tournoi.'
			}
		});
	});

	it('un cruce ya registrado (pendiente) no se arbitra; uno rechazado sí', async () => {
		const partido = { id: 3, jugador_a: ID_B, jugador_b: ID_A, ganador: ID_B, juegos: [] };
		const pendiente = clienteFalso(
			{ data: null, error: null },
			{ partidos: [{ ...partido, estado: 'pendiente' }] }
		);
		expect(await cargar(pendiente.cliente, `?tournoi=7&a=${ID_A}&b=${ID_B}`)).toMatchObject({
			torneo: { ok: false, error: 'Ce match du tableau est déjà enregistré.' }
		});
		const rechazado = clienteFalso(
			{ data: null, error: null },
			{ partidos: [{ ...partido, estado: 'rechazado' }] }
		);
		expect(await cargar(rechazado.cliente, `?tournoi=7&a=${ID_A}&b=${ID_B}`)).toMatchObject({
			torneo: { ok: true }
		});
	});

	it('torneo que no existe o id ilegible: error', async () => {
		const { cliente } = clienteFalso({ data: null, error: null }, { torneos: null });
		expect(await cargar(cliente, `?tournoi=7&a=${ID_A}&b=${ID_B}`)).toMatchObject({
			torneo: { ok: false, error: 'Tournoi introuvable.' }
		});
		expect(await cargar(cliente, `?tournoi=abc&a=${ID_A}&b=${ID_B}`)).toMatchObject({
			torneo: { ok: false, error: 'Tournoi introuvable.' }
		});
	});

	it('registra el partido en el torneo y vuelve al cuadro', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 11, error: null });
		const respuesta = await enviar({ ...PARTIDO, torneo: '7' }, locals(cliente));
		expect(respuesta).toMatchObject({ status: 303, location: '/tournois/7?arbitre' });
		expect(llamadasRpc[0]).toEqual([
			'registrar_partido_arbitrado',
			expect.objectContaining({ p_jugador_a: ID_A, p_jugador_b: ID_B, p_torneo: 7 })
		]);
	});

	it('un partido de torneo no puede ser en formato libre, ni con un torneo ilegible', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 1, error: null });
		const libre = await enviar(
			{ ...PARTIDO, torneo: '7', formato: 'libre', puntos: seguidos('a', 11) },
			locals(cliente)
		);
		expect(libre).toMatchObject({
			status: 400,
			data: { error: 'Un match de tournoi se joue au meilleur des 3 ou des 5 jeux.' }
		});
		expect(await enviar({ ...PARTIDO, torneo: 'x' }, locals(cliente))).toMatchObject({
			status: 400
		});
		expect(llamadasRpc).toEqual([]);
	});
});

describe('página de arbitraje: registrar', () => {
	it('criterio de la 2.8: registra el partido con todos sus juegos (12-10 incluido)', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 9, error: null });
		const respuesta = await enviar(PARTIDO, locals(cliente));
		expect(respuesta).toMatchObject({ status: 303, location: '/arbitrage?enregistre' });
		expect(llamadasRpc).toEqual([
			[
				'registrar_partido_arbitrado',
				{
					p_jugador_a: ID_A,
					p_jugador_b: ID_B,
					p_formato: 'mejor_de_3',
					p_juegos: [
						{ a: 11, b: 0 },
						{ a: 10, b: 12 },
						{ a: 11, b: 0 }
					]
				}
			]
		]);
	});

	it('formato libre: se puede registrar tras un solo juego', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 10, error: null });
		const respuesta = await enviar(
			{ ...PARTIDO, formato: 'libre', puntos: seguidos('b', 11) },
			locals(cliente)
		);
		expect(respuesta).toMatchObject({ status: 303 });
		expect(llamadasRpc[0][1]).toMatchObject({ p_juegos: [{ a: 0, b: 11 }] });
	});

	it('un partido sin terminar no se registra', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 1, error: null });
		const respuesta = await enviar({ ...PARTIDO, puntos: seguidos('a', 11) }, locals(cliente));
		expect(respuesta).toMatchObject({
			status: 400,
			data: { error: 'Le match n’est pas terminé.' }
		});
		expect(llamadasRpc).toEqual([]);
	});

	it('datos imposibles: mismo jugador dos veces, formato raro, puntos ilegibles', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 1, error: null });
		for (const cambio of [
			{ jugador_b: ID_A },
			{ jugador_a: '' },
			{ formato: 'mejor_de_7' },
			{ puntos: 'abc' }
		]) {
			const respuesta = await enviar({ ...PARTIDO, ...cambio }, locals(cliente));
			expect(respuesta).toMatchObject({ status: 400 });
		}
		expect(llamadasRpc).toEqual([]);
	});

	it('muestra el error de la base de datos', async () => {
		const { cliente } = clienteFalso({ data: null, error: { message: 'permission denied' } });
		const respuesta = await enviar(PARTIDO, locals(cliente));
		expect(respuesta).toMatchObject({
			status: 400,
			data: { error: 'Impossible d’enregistrer le match : permission denied' }
		});
	});

	it('sin sesión vuelve al inicio sin registrar nada', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 1, error: null });
		const respuesta = await enviar(PARTIDO, locals(cliente, false));
		expect(respuesta).toMatchObject({ status: 303, location: '/' });
		expect(llamadasRpc).toEqual([]);
	});
});
