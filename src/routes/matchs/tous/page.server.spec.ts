import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { EstadoPerfil } from '#lib/perfil.ts';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { actions, load } from './+page.server.ts';

const ID_ADMIN = '00000000-0000-4000-8000-0000000011f1';

function perfil(rol: 'jugador' | 'admin'): EstadoPerfil {
	return {
		estado: 'conectado',
		jugador: { nombre: 'Prueba', grupo: 1, rol, rating: 1500, rd: 350 }
	};
}

/** Cliente falso: la consulta de partidos da una fila; `rpc` responde con `respuestaRpc`. */
function clienteFalso(
	respuestaRpc: { data: unknown; error: { message: string } | null } = { data: null, error: null }
) {
	const llamadasRpc: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'eq', 'order', 'limit'])
		consulta[metodo] = () => consulta;
	consulta.overrideTypes = () =>
		Promise.resolve({
			data: [
				{
					id: 4,
					fecha: '2026-11-20',
					tipo: 'entrenamiento',
					formato: 'libre',
					jugador_a: 'a',
					jugador_b: 'b',
					ganador: 'b',
					estado: 'confirmado',
					registrado_por: 'a',
					registrado_en: '2026-11-20T18:00:00Z',
					respondido_en: '2026-11-21T10:00:00Z',
					validado_automaticamente: false,
					anulado_en: null,
					juegos: [{ numero: 1, puntos_a: 6, puntos_b: 11 }],
					nombre_a: { nombre: 'Jugador Prueba A' },
					nombre_b: { nombre: 'Jugador Prueba B' }
				}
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
		obtenerUsuario: () => Promise.resolve(conectado ? ({ id: ID_ADMIN } as User) : null)
	};
}

function cargar(rol: 'jugador' | 'admin', l: App.Locals) {
	const evento = { locals: l, parent: () => Promise.resolve({ perfil: perfil(rol) }) };
	return load(evento as unknown as Parameters<typeof load>[0]);
}

async function anular(partido: string, l: App.Locals) {
	const formulario = new FormData();
	formulario.set('partido', partido);
	const evento = {
		request: new Request('http://localhost/matchs/tous?/annuler', {
			method: 'POST',
			body: formulario
		}),
		locals: l
	};
	try {
		return await actions.annuler(evento as unknown as Parameters<typeof actions.annuler>[0]);
	} catch (lanzado) {
		return lanzado;
	}
}

describe('/matchs/tous: carga', () => {
	it('el admin ve los partidos confirmados de todos', async () => {
		const datos = await cargar('admin', locals(clienteFalso().cliente));
		expect(datos).toMatchObject({
			partidos: {
				ok: true,
				datos: [{ id: 4, nombreA: 'Jugador Prueba A', nombreB: 'Jugador Prueba B', ganador: 'b' }]
			}
		});
	});

	it('un jugador que no es admin no entra (403)', async () => {
		await expect(cargar('jugador', locals(clienteFalso().cliente))).rejects.toMatchObject({
			status: 403
		});
	});

	it('sin sesión vuelve al inicio', async () => {
		await expect(cargar('admin', locals(null, false))).rejects.toMatchObject({
			status: 303,
			location: '/'
		});
	});
});

describe('/matchs/tous: anular', () => {
	it('criterio de la 2.9: anula el partido con anular_partido', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await anular('4', locals(cliente))).toEqual({ anulado: 4 });
		expect(llamadasRpc).toEqual([['anular_partido', { p_partido: 4 }]]);
	});

	it('muestra el error de la base de datos junto al partido', async () => {
		const { cliente } = clienteFalso({
			data: null,
			error: { message: 'Seul l’administrateur peut annuler un match.' }
		});
		expect(await anular('4', locals(cliente))).toMatchObject({
			status: 400,
			data: {
				partido: 4,
				error: 'Impossible d’annuler le match : Seul l’administrateur peut annuler un match.'
			}
		});
	});

	it('un id ilegible no llama a la base de datos', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await anular('abc', locals(cliente))).toMatchObject({
			status: 400,
			data: { partido: null }
		});
		expect(llamadasRpc).toEqual([]);
	});

	it('sin sesión vuelve al inicio sin anular nada', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await anular('4', locals(cliente, false))).toMatchObject({
			status: 303,
			location: '/'
		});
		expect(llamadasRpc).toEqual([]);
	});
});
