import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import type { FilaPartidoEstadisticas } from '#lib/estadisticas.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

const FILAS: FilaPartidoEstadisticas[] = [
	{ jugador_a: ID_YO, jugador_b: 'r', ganador: ID_YO, juegos: [{ puntos_a: 11, puntos_b: 5 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: ID_YO, juegos: [{ puntos_a: 9, puntos_b: 11 }] },
	{ jugador_a: 'r', jugador_b: ID_YO, ganador: 'r', juegos: [{ puntos_a: 11, puntos_b: 3 }] }
];

/** Cliente falso: apunta qué se pide a Supabase y devuelve `respuesta`. */
function clienteFalso(respuesta: RespuestaConsulta = { data: FILAS, error: null }) {
	const llamadas: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'eq', 'or']) {
		consulta[metodo] = (...argumentos) => {
			llamadas.push([metodo, ...argumentos]);
			return consulta;
		};
	}
	consulta.overrideTypes = () => Promise.resolve(respuesta);
	return { cliente: consulta as unknown as ClienteSupabase, llamadas };
}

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
		estadisticas: unknown;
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

	it('sin sesión no hay estadísticas ni consulta', async () => {
		expect((await cargar('http://localhost/')).estadisticas).toBeNull();
	});

	it('con sesión, mis estadísticas de partidos confirmados', async () => {
		const cliente = clienteFalso();
		const datos = await cargar('http://localhost/', cliente);
		expect(datos.estadisticas).toMatchObject({
			ok: true,
			datos: { partidos: 3, victorias: 2, derrotas: 1, juegosGanados: 2, puntosGanados: 25 }
		});
		// Solo confirmados (R1) y solo mis partidos.
		expect(cliente.llamadas).toContainEqual(['eq', 'estado', 'confirmado']);
		expect(cliente.llamadas).toContainEqual(['or', `jugador_a.eq.${ID_YO},jugador_b.eq.${ID_YO}`]);
	});

	it('muestra el error de Supabase', async () => {
		const cliente = clienteFalso({ data: null, error: { message: 'permission denied' } });
		expect((await cargar('http://localhost/', cliente)).estadisticas).toEqual({
			ok: false,
			error: 'Impossible de lire les statistiques : permission denied'
		});
	});
});
