import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { hoyEnFrancia } from '#lib/clasificacion.ts';
import type { FilaPartidoEstadisticas } from '#lib/estadisticas.ts';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { temporadaDe } from '#lib/torneos.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';
const ID_RIVAL = '00000000-0000-4000-8000-00000000ca5e';

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

const CONFIRMADOS: FilaPartidoEstadisticas[] = [
	{ jugador_a: ID_YO, jugador_b: 'r', ganador: ID_YO, juegos: [{ puntos_a: 11, puntos_b: 5 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: ID_YO, juegos: [{ puntos_a: 9, puntos_b: 11 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: 'r', juegos: [{ puntos_a: 11, puntos_b: 3 }] }
];

/** Una fila de `leerMisPartidos`: el rival la registró contra mí. */
function filaPartido(id: number, estado: string) {
	return {
		id,
		fecha: '2026-11-20',
		tipo: 'entrenamiento',
		formato: 'mejor_de_3',
		jugador_a: ID_RIVAL,
		jugador_b: ID_YO,
		ganador: ID_RIVAL,
		estado,
		registrado_por: ID_RIVAL,
		registrado_en: '2026-11-20T18:00:00Z',
		validado_automaticamente: false,
		juegos: [
			{ numero: 1, puntos_a: 11, puntos_b: 7 },
			{ numero: 2, puntos_a: 11, puntos_b: 9 }
		],
		nombre_a: { nombre: 'Lucas Martin' },
		nombre_b: { nombre: 'Camille Bernard' }
	};
}

const RESPUESTAS: Record<string, RespuestaConsulta> = {
	confirmados: { data: CONFIRMADOS, error: null },
	misPartidos: { data: [filaPartido(1, 'pendiente'), filaPartido(2, 'confirmado')], error: null },
	jugadores: {
		data: [
			{
				id: ID_RIVAL,
				nombre: 'Lucas Martin',
				grupo: 1,
				rating: 1700,
				rd: 80,
				volatilidad: 0.06,
				historial_rating: [{ fecha: '2026-11-01' }]
			},
			{
				id: ID_YO,
				nombre: 'Camille Bernard',
				grupo: 1,
				rating: 1600,
				rd: 80,
				volatilidad: 0.06,
				historial_rating: [{ fecha: '2026-11-01' }]
			}
		],
		error: null
	},
	cuadros: {
		data: [
			{
				torneo: 7,
				ronda: 5,
				torneos: { temporada: temporadaDe(hoyEnFrancia()) },
				jugadores: { id: ID_YO, nombre: 'Camille Bernard' }
			}
		],
		error: null
	},
	torneos: {
		data: [
			{ id: 3, nombre: 'Open de printemps', fecha: '2999-03-15', temporada: '2998-2999' },
			{ id: 2, nombre: 'Open d’hiver', fecha: '2000-01-10', temporada: '1999-2000' }
		],
		error: null
	}
};

/**
 * Cliente falso: cada `from(tabla)` empieza una consulta que apunta sus llamadas y
 * devuelve la respuesta de esa tabla. Las dos consultas a `partidos` se distinguen
 * porque la de estadísticas filtra `estado = confirmado`.
 */
function clienteFalso(respuestas: Record<string, RespuestaConsulta> = RESPUESTAS) {
	const llamadas: unknown[][] = [];
	const cliente = {
		from(tabla: string) {
			const propias: unknown[][] = [];
			const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
			for (const metodo of ['select', 'eq', 'or', 'not', 'order']) {
				consulta[metodo] = (...argumentos) => {
					propias.push([metodo, ...argumentos]);
					llamadas.push([tabla, metodo, ...argumentos]);
					return consulta;
				};
			}
			consulta.overrideTypes = () => {
				const confirmados = propias.some(
					([m, c, v]) => m === 'eq' && c === 'estado' && v === 'confirmado'
				);
				const clave = tabla === 'partidos' ? (confirmados ? 'confirmados' : 'misPartidos') : tabla;
				return Promise.resolve(respuestas[clave]);
			};
			return consulta;
		}
	};
	return { cliente: cliente as unknown as ClienteSupabase, llamadas };
}

type Panel = {
	estadisticas: unknown;
	porConfirmar: unknown;
	puestoNivel: unknown;
	puestoTorneos: unknown;
	proximoTorneo: unknown;
};

function cargar(direccion: string, cliente: ReturnType<typeof clienteFalso> | null = null) {
	const evento = {
		url: new URL(direccion),
		locals: {
			supabase: cliente?.cliente ?? null,
			errorConfig: null,
			obtenerUsuario: () => Promise.resolve(cliente ? ({ id: ID_YO } as User) : null)
		}
	};
	return load(evento as unknown as Parameters<typeof load>[0]) as Promise<{
		errorLogin: string | null;
		panel: Panel | null;
	}>;
}

describe('load de la página de inicio', () => {
	it('muestra el error de login si vuelve de Google con ?error=login', async () => {
		expect((await cargar('http://localhost/?error=login')).errorLogin).toContain('Google');
	});

	it('sin ?error=login no hay aviso', async () => {
		expect((await cargar('http://localhost/')).errorLogin).toBeNull();
		expect((await cargar('http://localhost/?error=otro')).errorLogin).toBeNull();
	});

	it('sin sesión no hay panel ni consulta', async () => {
		expect((await cargar('http://localhost/')).panel).toBeNull();
	});

	it('con sesión, mis estadísticas de partidos confirmados', async () => {
		const cliente = clienteFalso();
		const { panel } = await cargar('http://localhost/', cliente);
		expect(panel?.estadisticas).toMatchObject({
			ok: true,
			datos: { partidos: 3, victorias: 2, derrotas: 1, juegosGanados: 2, puntosGanados: 25 }
		});
		// Solo confirmados (R1) y solo mis partidos.
		expect(cliente.llamadas).toContainEqual(['partidos', 'eq', 'estado', 'confirmado']);
		expect(cliente.llamadas).toContainEqual([
			'partidos',
			'or',
			`jugador_a.eq.${ID_YO},jugador_b.eq.${ID_YO}`
		]);
	});

	it('solo los partidos que puedo confirmar, vistos desde mi lado', async () => {
		const { panel } = await cargar('http://localhost/', clienteFalso());
		expect(panel?.porConfirmar).toMatchObject({
			ok: true,
			datos: [{ id: 1, rival: 'Lucas Martin', resultado: 'derrota', puedoResponder: true }]
		});
	});

	it('mi puesto en las dos clasificaciones', async () => {
		const { panel } = await cargar('http://localhost/', clienteFalso());
		// Nivel: 1600 detrás de 1700. Torneos: campeón del único torneo de la temporada.
		expect(panel?.puestoNivel).toEqual({ ok: true, datos: 2 });
		expect(panel?.puestoTorneos).toEqual({ ok: true, datos: 1 });
	});

	it('sin partidos ni torneos, sin puesto (null) y sin próximo torneo', async () => {
		const vacio = { data: [], error: null };
		const respuestas = { ...RESPUESTAS, jugadores: vacio, cuadros: vacio, torneos: vacio };
		const { panel } = await cargar('http://localhost/', clienteFalso(respuestas));
		expect(panel?.puestoNivel).toEqual({ ok: true, datos: null });
		expect(panel?.puestoTorneos).toEqual({ ok: true, datos: null });
		expect(panel?.proximoTorneo).toEqual({ ok: true, datos: null });
	});

	it('el próximo torneo es el futuro más cercano, no uno ya pasado', async () => {
		const { panel } = await cargar('http://localhost/', clienteFalso());
		expect(panel?.proximoTorneo).toMatchObject({ ok: true, datos: { id: 3 } });
	});

	it('un error de Supabase en un bloque no rompe los demás', async () => {
		const respuestas = {
			...RESPUESTAS,
			confirmados: { data: null, error: { message: 'permission denied' } }
		};
		const { panel } = await cargar('http://localhost/', clienteFalso(respuestas));
		expect(panel?.estadisticas).toEqual({
			ok: false,
			error: 'Impossible de lire les statistiques : permission denied'
		});
		expect(panel?.puestoNivel).toEqual({ ok: true, datos: 2 });
	});
});
