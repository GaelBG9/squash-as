import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { actions, load } from './+page.server.ts';

const ID_ARBITRO = '00000000-0000-4000-8000-0000000011e1';
const ID_A = '00000000-0000-4000-8000-0000000011e2';
const ID_B = '00000000-0000-4000-8000-0000000011e3';

/** Cliente falso: apunta las llamadas a `rpc` y responde con `respuestaRpc`. */
function clienteFalso(respuestaRpc: { data: unknown; error: { message: string } | null }) {
	const llamadasRpc: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'order']) consulta[metodo] = () => consulta;
	consulta.overrideTypes = () =>
		Promise.resolve({
			data: [
				{ id: ID_A, nombre: 'Jugador Prueba A' },
				{ id: ID_B, nombre: 'Jugador Prueba B' }
			],
			error: null
		});
	consulta.rpc = (...argumentos) => {
		llamadasRpc.push(argumentos);
		return Promise.resolve(respuestaRpc);
	};
	return { cliente: consulta as unknown as ClienteSupabase, llamadasRpc };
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
