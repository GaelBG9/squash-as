import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { EstadoPerfil } from '#lib/perfil.ts';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { actions, load } from './+page.server.ts';

const ID_ADMIN = '00000000-0000-4000-8000-0000000022f1';
const ID_JUGADOR = '00000000-0000-4000-8000-0000000022f2';

function perfil(rol: 'jugador' | 'admin'): EstadoPerfil {
	return {
		estado: 'conectado',
		jugador: { nombre: 'Prueba', grupo: 1, rol, rating: 1500, rd: 350 }
	};
}

type Respuesta = { data: unknown; error: { message: string } | null };

/** Cliente falso: la consulta da una cuenta; `rpc` responde con `respuestaRpc`. */
function clienteFalso(respuestaRpc: Respuesta = { data: null, error: null }) {
	const llamadasRpc: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'is', 'order']) consulta[metodo] = () => consulta;
	consulta.overrideTypes = () =>
		Promise.resolve({
			data: [
				{
					id: ID_JUGADOR,
					nombre: 'Jugador Prueba',
					grupo: 2,
					rol: 'jugador',
					activo: true,
					jugadores_privado: { email: 'jugador@ejemplo.test' }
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

type Accion = keyof typeof actions;

async function enviar(accion: Accion, jugador: string, l: App.Locals) {
	const formulario = new FormData();
	formulario.set('jugador', jugador);
	formulario.set('nombre', 'Jugador Prueba');
	const evento = {
		request: new Request(`http://localhost/joueurs?/${accion}`, {
			method: 'POST',
			body: formulario
		}),
		locals: l
	};
	try {
		return await actions[accion](evento as unknown as Parameters<(typeof actions)[Accion]>[0]);
	} catch (lanzado) {
		return lanzado;
	}
}

describe('/joueurs: carga', () => {
	it('el admin ve las cuentas con su email', async () => {
		expect(await cargar('admin', locals(clienteFalso().cliente))).toMatchObject({
			idUsuario: ID_ADMIN,
			cuentas: {
				ok: true,
				datos: [{ id: ID_JUGADOR, activo: true, email: 'jugador@ejemplo.test' }]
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

describe('/joueurs: acciones', () => {
	it('criterio de la 2.10: desactiva y reactiva con cambiar_activo', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await enviar('desactiver', ID_JUGADOR, locals(cliente))).toEqual({
			hecho: 'Le compte de Jugador Prueba est désactivé.'
		});
		expect(await enviar('reactiver', ID_JUGADOR, locals(cliente))).toEqual({
			hecho: 'Le compte de Jugador Prueba est réactivé.'
		});
		expect(llamadasRpc).toEqual([
			['cambiar_activo', { p_jugador: ID_JUGADOR, p_activo: false }],
			['cambiar_activo', { p_jugador: ID_JUGADOR, p_activo: true }]
		]);
	});

	it('criterio de la 2.10: elimina y dice si los partidos se quedan', async () => {
		const { cliente, llamadasRpc } = clienteFalso({ data: 'anonimizado', error: null });
		expect(await enviar('supprimer', ID_JUGADOR, locals(cliente))).toEqual({
			hecho:
				'Le compte de Jugador Prueba a été supprimé. Ses matchs restent, au nom de « Joueur supprimé ».'
		});
		expect(llamadasRpc).toEqual([['eliminar_jugador', { p_jugador: ID_JUGADOR }]]);
	});

	it('muestra el error de la base de datos junto a la cuenta', async () => {
		const { cliente } = clienteFalso({
			data: null,
			error: { message: 'Tu ne peux pas désactiver ton propre compte.' }
		});
		expect(await enviar('desactiver', ID_JUGADOR, locals(cliente))).toMatchObject({
			status: 400,
			data: {
				jugador: ID_JUGADOR,
				error: 'Impossible de désactiver le compte : Tu ne peux pas désactiver ton propre compte.'
			}
		});
	});

	it('un id ilegible no llama a la base de datos', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await enviar('supprimer', 'abc', locals(cliente))).toMatchObject({
			status: 400,
			data: { jugador: null }
		});
		expect(llamadasRpc).toEqual([]);
	});

	it('sin sesión vuelve al inicio sin tocar nada', async () => {
		const { cliente, llamadasRpc } = clienteFalso();
		expect(await enviar('desactiver', ID_JUGADOR, locals(cliente, false))).toMatchObject({
			status: 303,
			location: '/'
		});
		expect(llamadasRpc).toEqual([]);
	});
});
