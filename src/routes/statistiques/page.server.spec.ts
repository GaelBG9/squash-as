import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import type { FilaPartidoFechada } from '#lib/estadisticas.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

const PARTIDOS: FilaPartidoFechada[] = [
	{
		id: 1,
		fecha: '2026-10-01',
		jugador_a: ID_YO,
		jugador_b: 'r',
		ganador: ID_YO,
		juegos: [{ puntos_a: 11, puntos_b: 5 }]
	},
	{
		id: 2,
		fecha: '2026-10-08',
		jugador_a: 'r',
		jugador_b: ID_YO,
		ganador: ID_YO,
		juegos: [{ puntos_a: 9, puntos_b: 11 }]
	},
	{
		id: 3,
		fecha: '2026-10-15',
		jugador_a: 'r',
		jugador_b: ID_YO,
		ganador: 'r',
		juegos: [{ puntos_a: 11, puntos_b: 3 }]
	}
];

/** Rating de cada uno después de cada partido. */
const HISTORIAL = [
	{ jugador: ID_YO, partido: 1, fecha: '2026-10-01', rating: 1662.3 },
	{ jugador: 'r', partido: 1, fecha: '2026-10-01', rating: 1337.7 },
	{ jugador: ID_YO, partido: 2, fecha: '2026-10-08', rating: 1700 },
	{ jugador: 'r', partido: 2, fecha: '2026-10-08', rating: 1300 },
	{ jugador: ID_YO, partido: 3, fecha: '2026-10-15', rating: 1650 },
	{ jugador: 'r', partido: 3, fecha: '2026-10-15', rating: 1350 }
];

const NOMBRES = [
	{ id: ID_YO, nombre: 'Zoé', activo: true },
	{ id: 'r', nombre: 'Bruno', activo: true },
	{ id: 'sin-partidos', nombre: 'Aline', activo: true }
];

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

const BIEN = {
	partidos: { data: PARTIDOS, error: null },
	jugadores: { data: NOMBRES, error: null },
	historial_rating: { data: HISTORIAL, error: null },
	cuadros: { data: [], error: null },
	torneos: { data: [], error: null }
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
	it('tus estadísticas en detalle, con sus gráficas', async () => {
		expect(await cargar()).toMatchObject({
			idUsuario: ID_YO,
			yo: {
				nombre: 'Zoé',
				estadisticas: { partidos: 3, victorias: 2, derrotas: 1 },
				evolucion: {
					ok: true,
					datos: {
						rating: [
							{ fecha: '2026-10-01', valor: 1662 },
							{ fecha: '2026-10-08', valor: 1700 },
							{ fecha: '2026-10-15', valor: 1650 }
						],
						nivel: [
							{ fecha: '2026-10-01', valor: 1 },
							{ fecha: '2026-10-08', valor: 1 },
							{ fecha: '2026-10-15', valor: 1 }
						],
						torneos: [],
						porcentaje: [
							{ fecha: '2026-10-01', valor: 100 },
							{ fecha: '2026-10-08', valor: 100 },
							{ fecha: '2026-10-15', valor: 67 }
						]
					}
				}
			}
		});
	});

	it('los demás jugadores con partidos confirmados, por nombre y con su curva de rating', async () => {
		const cliente = clienteFalso(BIEN);
		const datos = await cargar(cliente);
		expect(datos).toMatchObject({
			jugadores: {
				ok: true,
				datos: [
					{
						id: 'r',
						nombre: 'Bruno',
						estadisticas: { partidos: 3, victorias: 1, derrotas: 2 },
						curva: [{ valor: 1338 }, { valor: 1300 }, { valor: 1350 }]
					}
				]
			}
		});
		// Tú no sales en la lista de los demás.
		expect((datos as { jugadores: { datos: unknown[] } }).jugadores.datos).toHaveLength(1);
		// Solo los confirmados (R1), de todos los jugadores.
		expect(cliente.llamadas).toContainEqual(['eq', 'estado', 'confirmado']);
		expect(cliente.llamadas.some(([metodo]) => metodo === 'or')).toBe(false);
	});

	it('sin partidos tuyos no hay detalle, pero sí los demás', async () => {
		const cliente = clienteFalso({
			...BIEN,
			partidos: { data: [{ ...PARTIDOS[0], jugador_a: 'r', jugador_b: 'otro' }], error: null },
			jugadores: { data: [...NOMBRES, { id: 'otro', nombre: 'Otto', activo: true }], error: null }
		});
		expect(await cargar(cliente)).toMatchObject({
			yo: null,
			jugadores: { ok: true, datos: [{ id: 'r' }, { id: 'otro' }] }
		});
	});

	it('un jugador desactivado no sale en « Les autres joueurs » (R27)', async () => {
		const cliente = clienteFalso({
			...BIEN,
			jugadores: {
				data: NOMBRES.map((j) => (j.id === 'r' ? { ...j, activo: false } : j)),
				error: null
			}
		});
		const datos = await cargar(cliente);
		expect((datos as { jugadores: { datos: unknown[] } }).jugadores.datos).toEqual([]);
		// Sus partidos siguen contando en tus estadísticas.
		expect(datos).toMatchObject({ yo: { estadisticas: { partidos: 3 } } });
	});

	it('si falla el historial, las cifras se ven igual y las gráficas muestran el error', async () => {
		const cliente = clienteFalso({
			...BIEN,
			historial_rating: { data: null, error: { message: 'caído' } }
		});
		expect(await cargar(cliente)).toMatchObject({
			yo: {
				estadisticas: { partidos: 3 },
				evolucion: { ok: false, error: 'Impossible de lire l’historique : caído' }
			},
			jugadores: { ok: true, datos: [{ id: 'r', curva: [] }] }
		});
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
