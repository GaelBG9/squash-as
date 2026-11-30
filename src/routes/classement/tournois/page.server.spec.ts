import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { ClienteSupabase } from '#lib/supabase.ts';
import type { FilaPlaza } from '#lib/clasificacion-torneos.ts';
import { hoyEnFrancia } from '#lib/clasificacion.ts';
import { temporadaDe } from '#lib/torneos.ts';
import { load } from './+page.server.ts';

const ID_YO = '00000000-0000-4000-8000-0000000015e1';
const ACTUAL = temporadaDe(hoyEnFrancia());

function plaza(id: string, torneo: number, ronda: number, temporada: string): FilaPlaza {
	return { torneo, ronda, torneos: { temporada }, jugadores: { id, nombre: `Jugador ${id}` } };
}

const FILAS: FilaPlaza[] = [
	// Yo: campeón del torneo 1 y semifinalista del torneo 2, en la temporada actual.
	...[1, 2, 3, 4, 5].map((r) => plaza(ID_YO, 1, r, ACTUAL)),
	...[1, 2, 3].map((r) => plaza(ID_YO, 2, r, ACTUAL)),
	...[1, 2, 3, 4].map((r) => plaza('rival', 1, r, ACTUAL)),
	// Un torneo de otra temporada.
	...[1, 2, 3, 4, 5].map((r) => plaza('antiguo', 3, r, '2020-2021'))
];

type RespuestaConsulta = { data: unknown; error: { message: string } | null };

/** Cliente falso: apunta qué se pide a Supabase y devuelve `respuesta`. */
function clienteFalso(respuesta: RespuestaConsulta = { data: FILAS, error: null }) {
	const llamadas: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'eq', 'not']) {
		consulta[metodo] = (...argumentos) => {
			llamadas.push([metodo, ...argumentos]);
			return consulta;
		};
	}
	consulta.overrideTypes = () => Promise.resolve(respuesta);
	return { cliente: consulta as unknown as ClienteSupabase, llamadas };
}

function cargar(direccion: string, cliente = clienteFalso(), conectado = true) {
	const evento = {
		url: new URL(direccion),
		locals: {
			supabase: cliente.cliente,
			errorConfig: null,
			obtenerUsuario: () => Promise.resolve(conectado ? ({ id: ID_YO } as User) : null)
		}
	};
	return load(evento as unknown as Parameters<typeof load>[0]);
}

describe('load de la clasificación de torneos', () => {
	it('criterio de la 2.5: campeón y semifinalista en la misma temporada = 150 puntos', async () => {
		const cliente = clienteFalso();
		const datos = await cargar('http://localhost/classement/tournois', cliente);
		expect(datos).toMatchObject({
			temporada: ACTUAL,
			idUsuario: ID_YO,
			temporadas: [ACTUAL, '2020-2021'],
			clasificacion: {
				ok: true,
				datos: [
					{ puesto: 1, id: ID_YO, puntos: 150, torneos: 2 },
					{ puesto: 2, id: 'rival', puntos: 70, torneos: 1 }
				]
			}
		});
		// Solo el cuadro principal: la consolación no da puntos (R20).
		expect(cliente.llamadas).toContainEqual(['from', 'cuadros']);
		expect(cliente.llamadas).toContainEqual(['eq', 'cuadro', 'principal']);
		// Los desactivados no salen (R27).
		expect(cliente.llamadas).toContainEqual(['eq', 'jugadores.activo', true]);
	});

	it('?saison= elige otra temporada', async () => {
		const datos = await cargar('http://localhost/classement/tournois?saison=2020-2021');
		expect(datos).toMatchObject({
			temporada: '2020-2021',
			clasificacion: { ok: true, datos: [{ id: 'antiguo', puntos: 100 }] }
		});
	});

	it('una temporada mal escrita muestra la actual', async () => {
		const datos = await cargar('http://localhost/classement/tournois?saison=hola');
		expect(datos).toMatchObject({ temporada: ACTUAL });
	});

	it('muestra el error de Supabase', async () => {
		const cliente = clienteFalso({ data: null, error: { message: 'permission denied' } });
		expect(await cargar('http://localhost/classement/tournois', cliente)).toMatchObject({
			temporadas: [ACTUAL],
			clasificacion: { ok: false, error: 'Impossible de lire le classement : permission denied' }
		});
	});

	it('sin sesión vuelve al inicio', async () => {
		await expect(
			cargar('http://localhost/classement/tournois', clienteFalso(), false)
		).rejects.toMatchObject({ status: 303, location: '/' });
	});
});
