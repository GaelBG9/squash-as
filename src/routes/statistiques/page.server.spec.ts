import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import type { FilaPartidoEstadisticas } from '#lib/estadisticas.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

const PARTIDOS: FilaPartidoEstadisticas[] = [
	{ jugador_a: ID_YO, jugador_b: 'r', ganador: ID_YO, juegos: [{ puntos_a: 11, puntos_b: 5 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: ID_YO, juegos: [{ puntos_a: 9, puntos_b: 11 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: 'r', juegos: [{ puntos_a: 11, puntos_b: 3 }] }
];

const NOMBRES = [
	{ id: ID_YO, nombre: 'Zoé' },
	{ id: 'r', nombre: 'Bruno' },
	{ id: 'sin-partidos', nombre: 'Aline' }
];

/** Cliente falso: cada tabla devuelve su respuesta; apunta qué se pide a Supabase. */
function clienteFalso(respuestas: Record<string, RespuestaConsulta>) {
	const llamadas: unknown[][] = [];
	const cliente = {
		from(tabla: string) {
			llamadas.push(['from', tabla]);
			const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
			for (const metodo of ['select', 'eq', 'or']) {
				consulta[metodo] = (...argumentos) => {
					llamadas.push([metodo, ...argumentos]);
					return consulta;
				};
			}
			consulta.overrideTypes = () => Promise.resolve(respuestas[tabla]);
			return consulta;
		}
	};
	return { cliente: cliente as unknown as ClienteSupabase, llamadas };
}

const BIEN = {
	partidos: { data: PARTIDOS, error: null },
	jugadores: { data: NOMBRES, error: null }
};

function cargar(cliente = clienteFalso(BIEN), conectado = true) {
	const evento = {
		url: new URL('http://localhost/statistiques'),
		locals: {
			supabase: cliente.cliente,
			errorConfig: null,
			obtenerUsuario: () => Promise.resolve(conectado ? ({ id: ID_YO } as User) : null)
		}
	};
	return load(evento as unknown as Parameters<typeof load>[0]);
}

describe('load de las estadísticas', () => {
	it('criterio de la 2.6: cada jugador con partidos confirmados, por nombre', async () => {
		const cliente = clienteFalso(BIEN);
		expect(await cargar(cliente)).toMatchObject({
			idUsuario: ID_YO,
			jugadores: {
				ok: true,
				datos: [
					{ id: 'r', nombre: 'Bruno', estadisticas: { partidos: 3, victorias: 1, derrotas: 2 } },
					{ id: ID_YO, nombre: 'Zoé', estadisticas: { partidos: 3, victorias: 2, derrotas: 1 } }
				]
			}
		});
		// Solo los confirmados (R1), de todos los jugadores.
		expect(cliente.llamadas).toContainEqual(['eq', 'estado', 'confirmado']);
		expect(cliente.llamadas.some(([metodo]) => metodo === 'or')).toBe(false);
	});

	it('muestra el error de los partidos', async () => {
		const cliente = clienteFalso({
			...BIEN,
			partidos: { data: null, error: { message: 'caído' } }
		});
		expect(await cargar(cliente)).toMatchObject({
			jugadores: { ok: false, error: 'Impossible de lire les statistiques : caído' }
		});
	});

	it('muestra el error de los jugadores', async () => {
		const cliente = clienteFalso({
			...BIEN,
			jugadores: { data: null, error: { message: 'caído' } }
		});
		expect(await cargar(cliente)).toMatchObject({
			jugadores: { ok: false, error: 'Impossible de lire les joueurs : caído' }
		});
	});

	it('sin sesión vuelve al inicio', async () => {
		await expect(cargar(clienteFalso(BIEN), false)).rejects.toMatchObject({
			status: 303,
			location: '/'
		});
	});
});
