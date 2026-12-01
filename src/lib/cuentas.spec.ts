import { describe, it, expect } from 'vitest';
import {
	cambiarActivo,
	cambiarGrupoYRol,
	eliminarCuenta,
	leerCuentas,
	leerGrupo,
	leerRol,
	OPCIONES_GRUPO,
	separarCuentas,
	textoEliminada,
	valorGrupo,
	type Cuenta
} from './cuentas.ts';
import type { ClienteSupabase } from './supabase.ts';

const ID_A = '00000000-0000-4000-8000-0000000021a1';
const ID_B = '00000000-0000-4000-8000-0000000021a2';

type Respuesta = { data: unknown; error: { message: string } | null };

/** Cliente falso: apunta cada llamada; `overrideTypes()` y `rpc()` dan la respuesta. */
function clienteFalso(respuesta: () => Promise<Respuesta>) {
	const llamadas: unknown[][] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'is', 'order']) {
		consulta[metodo] = (...argumentos) => {
			llamadas.push([metodo, ...argumentos]);
			return consulta;
		};
	}
	consulta.overrideTypes = () => respuesta();
	consulta.rpc = (...argumentos) => {
		llamadas.push(['rpc', ...argumentos]);
		return respuesta();
	};
	return { cliente: consulta as unknown as ClienteSupabase, llamadas };
}

const datos = (d: unknown) => () => Promise.resolve({ data: d, error: null });
const errorSupabase = () =>
	Promise.resolve({ data: null, error: { message: 'permission denied' } });
const redCaida = () => Promise.reject(new Error('fetch failed'));

describe('leerCuentas', () => {
	it('lee las cuentas no eliminadas, por nombre, con su email', async () => {
		const { cliente, llamadas } = clienteFalso(
			datos([
				{
					id: ID_A,
					nombre: 'Ana Prueba',
					grupo: 1,
					rol: 'jugador',
					activo: true,
					jugadores_privado: { email: 'ana@ejemplo.test' }
				},
				{
					id: ID_B,
					nombre: 'Bea Prueba',
					grupo: null,
					rol: 'jugador',
					activo: false,
					jugadores_privado: null
				}
			])
		);
		expect(await leerCuentas(cliente)).toEqual({
			ok: true,
			datos: [
				{
					id: ID_A,
					nombre: 'Ana Prueba',
					grupo: 1,
					rol: 'jugador',
					activo: true,
					email: 'ana@ejemplo.test'
				},
				{ id: ID_B, nombre: 'Bea Prueba', grupo: null, rol: 'jugador', activo: false, email: null }
			]
		});
		expect(llamadas).toContainEqual(['is', 'eliminado_en', null]);
		expect(llamadas).toContainEqual(['order', 'nombre']);
	});

	it('errores de Supabase y de red', async () => {
		expect(await leerCuentas(clienteFalso(errorSupabase).cliente)).toEqual({
			ok: false,
			error: 'Impossible de lire les joueurs : permission denied'
		});
		expect((await leerCuentas(clienteFalso(redCaida).cliente)).ok).toBe(false);
	});
});

describe('separarCuentas', () => {
	it('separa activas y desactivadas sin cambiar el orden', () => {
		const cuenta = (id: string, activo: boolean): Cuenta => ({
			id,
			nombre: id,
			grupo: null,
			rol: 'jugador',
			activo,
			email: null
		});
		const { activas, desactivadas } = separarCuentas([
			cuenta('a', true),
			cuenta('b', false),
			cuenta('c', true)
		]);
		expect(activas.map((c) => c.id)).toEqual(['a', 'c']);
		expect(desactivadas.map((c) => c.id)).toEqual(['b']);
	});
});

describe('cambiarActivo', () => {
	it('llama a cambiar_activo', async () => {
		const { cliente, llamadas } = clienteFalso(datos(null));
		expect(await cambiarActivo(cliente, ID_A, false)).toEqual({ ok: true, datos: null });
		expect(llamadas).toEqual([['rpc', 'cambiar_activo', { p_jugador: ID_A, p_activo: false }]]);
	});

	it('el error dice qué se intentaba', async () => {
		const { cliente } = clienteFalso(errorSupabase);
		expect(await cambiarActivo(cliente, ID_A, false)).toEqual({
			ok: false,
			error: 'Impossible de désactiver le compte : permission denied'
		});
		expect(await cambiarActivo(cliente, ID_A, true)).toEqual({
			ok: false,
			error: 'Impossible de réactiver le compte : permission denied'
		});
		expect((await cambiarActivo(clienteFalso(redCaida).cliente, ID_A, true)).ok).toBe(false);
	});
});

describe('eliminarCuenta', () => {
	it('devuelve lo que ha hecho la base de datos', async () => {
		const { cliente, llamadas } = clienteFalso(datos('borrado'));
		expect(await eliminarCuenta(cliente, ID_A)).toEqual({ ok: true, datos: 'borrado' });
		expect(llamadas).toEqual([['rpc', 'eliminar_jugador', { p_jugador: ID_A }]]);
		expect(await eliminarCuenta(clienteFalso(datos('anonimizado')).cliente, ID_A)).toEqual({
			ok: true,
			datos: 'anonimizado'
		});
	});

	it('errores de Supabase y de red', async () => {
		expect(await eliminarCuenta(clienteFalso(errorSupabase).cliente, ID_A)).toEqual({
			ok: false,
			error: 'Impossible de supprimer le compte : permission denied'
		});
		expect((await eliminarCuenta(clienteFalso(redCaida).cliente, ID_A)).ok).toBe(false);
	});
});

describe('textoEliminada', () => {
	it('explica si los partidos se quedan', () => {
		expect(textoEliminada('Ana', 'borrado')).toBe('Le compte de Ana a été supprimé.');
		expect(textoEliminada('Ana', 'anonimizado')).toContain('« Joueur supprimé »');
	});
});

describe('grupo y rol del formulario', () => {
	it('cada grupo va y vuelve por la lista sin cambiar', () => {
		for (const grupo of [1, 2, null] as const) expect(leerGrupo(valorGrupo(grupo))).toBe(grupo);
		for (const opcion of OPCIONES_GRUPO) expect(leerGrupo(opcion.valor)).not.toBeUndefined();
	});

	it('rechaza grupos y roles que no existen', () => {
		for (const texto of ['', '0', '3', 'null', ' 1']) expect(leerGrupo(texto)).toBeUndefined();
		expect(leerRol('admin')).toBe('admin');
		expect(leerRol('jugador')).toBe('jugador');
		for (const texto of ['', 'Admin', 'entrenador']) expect(leerRol(texto)).toBeUndefined();
	});
});

describe('cambiarGrupoYRol', () => {
	it('llama a cambiar_grupo_y_rol, también sin grupo', async () => {
		const { cliente, llamadas } = clienteFalso(datos(null));
		expect(await cambiarGrupoYRol(cliente, ID_A, null, 'admin')).toEqual({ ok: true, datos: null });
		expect(llamadas).toEqual([
			['rpc', 'cambiar_grupo_y_rol', { p_jugador: ID_A, p_grupo: null, p_rol: 'admin' }]
		]);
	});

	it('errores de Supabase y de red', async () => {
		expect(await cambiarGrupoYRol(clienteFalso(errorSupabase).cliente, ID_A, 1, 'jugador')).toEqual(
			{
				ok: false,
				error: 'Impossible de modifier le joueur : permission denied'
			}
		);
		expect((await cambiarGrupoYRol(clienteFalso(redCaida).cliente, ID_A, 1, 'jugador')).ok).toBe(
			false
		);
	});
});
