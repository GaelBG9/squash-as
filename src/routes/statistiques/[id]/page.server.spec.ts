import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import type { FilaPartidoFechada } from '#lib/estadisticas.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';
const ID_BRUNO = '00000000-0000-4000-8000-00000000b001';

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

const PARTIDOS: FilaPartidoFechada[] = [
	{
		id: 1,
		fecha: '2026-10-01',
		jugador_a: ID_YO,
		jugador_b: ID_BRUNO,
		ganador: ID_BRUNO,
		juegos: [{ puntos_a: 5, puntos_b: 11 }]
	}
];

const BIEN: Record<string, RespuestaConsulta> = {
	partidos: { data: PARTIDOS, error: null },
	jugadores: {
		data: [
			{ id: ID_YO, nombre: 'Zoé', activo: true },
			{ id: ID_BRUNO, nombre: 'Bruno', activo: true }
		],
		error: null
	},
	historial_rating: {
		data: [
			{ jugador: ID_YO, partido: 1, fecha: '2026-10-01', rating: 1337.7 },
			{ jugador: ID_BRUNO, partido: 1, fecha: '2026-10-01', rating: 1662.3 }
		],
		error: null
	},
	cuadros: { data: [], error: null },
	torneos: { data: [], error: null }
};

/** Cliente falso: cada tabla devuelve su respuesta; apunta qué se pide a Supabase. */
function clienteFalso(respuestas: Record<string, RespuestaConsulta>) {
	const llamadas: unknown[][] = [];
	const cliente = {
		from(tabla: string) {
			llamadas.push(['from', tabla]);
			const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
			for (const metodo of ['select', 'eq', 'or', 'not', 'order']) {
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

function cargar(id: string, cliente = clienteFalso(BIEN), conectado = true) {
	const evento = {
		params: { id },
		url: new URL(`http://localhost/statistiques/${id}`),
		locals: {
			supabase: cliente.cliente,
			errorConfig: null,
			obtenerUsuario: () => Promise.resolve(conectado ? ({ id: ID_YO } as User) : null)
		}
	};
	return load(evento as unknown as Parameters<typeof load>[0]);
}

describe('load de las estadísticas de un jugador', () => {
	it('sus estadísticas y sus gráficas, como las tuyas', async () => {
		const cliente = clienteFalso(BIEN);
		expect(await cargar(ID_BRUNO, cliente)).toMatchObject({
			jugador: {
				ok: true,
				datos: {
					nombre: 'Bruno',
					estadisticas: { partidos: 1, victorias: 1, derrotas: 0 },
					evolucion: {
						ok: true,
						datos: {
							rating: [{ fecha: '2026-10-01', valor: 1662 }],
							nivel: [{ fecha: '2026-10-01', valor: 1 }],
							porcentaje: [{ fecha: '2026-10-01', valor: 100 }]
						}
					}
				}
			}
		});
		// Solo sus partidos.
		expect(cliente.llamadas).toContainEqual([
			'or',
			`jugador_a.eq.${ID_BRUNO},jugador_b.eq.${ID_BRUNO}`
		]);
	});

	it('un id que no es un uuid da 404 sin consultar nada', async () => {
		const cliente = clienteFalso(BIEN);
		await expect(cargar('abc,jugador_a.neq.x', cliente)).rejects.toMatchObject({ status: 404 });
		expect(cliente.llamadas).toEqual([]);
	});

	it('un jugador que no existe da 404', async () => {
		await expect(cargar('00000000-0000-4000-8000-00000000dead')).rejects.toMatchObject({
			status: 404
		});
	});

	it('tu propio id te lleva a /statistiques', async () => {
		await expect(cargar(ID_YO)).rejects.toMatchObject({ status: 303, location: '/statistiques' });
	});

	it('muestra el error de los partidos', async () => {
		const cliente = clienteFalso({
			...BIEN,
			partidos: { data: null, error: { message: 'caído' } }
		});
		expect(await cargar(ID_BRUNO, cliente)).toMatchObject({
			jugador: { ok: false, error: 'Impossible de lire les statistiques : caído' }
		});
	});

	it('sin sesión vuelve al inicio', async () => {
		await expect(cargar(ID_BRUNO, clienteFalso(BIEN), false)).rejects.toMatchObject({
			status: 303,
			location: '/'
		});
	});
});
