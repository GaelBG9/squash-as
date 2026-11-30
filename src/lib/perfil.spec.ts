import { describe, it, expect } from 'vitest';
import {
	esAdmin,
	leerPerfil,
	textoGrupo,
	textoNivel,
	textoRol,
	type DatosPerfil
} from './perfil.ts';
import type { ClienteSupabase } from './supabase.ts';

type Respuesta = { data: DatosPerfil | null; error: { message: string } | null };

const ID_PRUEBA = '00000000-0000-4000-8000-0000000000c1';

/** Cliente falso: imita `from().select().eq().maybeSingle().overrideTypes()` sin red. */
function clienteFalso(respuesta: () => Promise<Respuesta>) {
	const llamadas: { tabla?: string; columna?: string; valor?: string } = {};
	const falso = {
		from: (tabla: string) => {
			llamadas.tabla = tabla;
			return {
				select: () => ({
					eq: (columna: string, valor: string) => {
						llamadas.columna = columna;
						llamadas.valor = valor;
						return { maybeSingle: () => ({ overrideTypes: respuesta }) };
					}
				})
			};
		}
	};
	return { cliente: falso as unknown as ClienteSupabase, llamadas };
}

describe('leerPerfil', () => {
	it('sin sesión no consulta nada', async () => {
		const { cliente, llamadas } = clienteFalso(() =>
			Promise.reject(new Error('no debería llamarse'))
		);
		expect(await leerPerfil(cliente, null)).toEqual({ estado: 'sin-sesion' });
		expect(llamadas.tabla).toBeUndefined();
	});

	it('devuelve el perfil del jugador conectado', async () => {
		const jugador: DatosPerfil = {
			nombre: 'Jugadora Prueba',
			grupo: null,
			rol: 'jugador',
			rating: 1500,
			rd: 350
		};
		const { cliente, llamadas } = clienteFalso(() =>
			Promise.resolve({ data: jugador, error: null })
		);
		expect(await leerPerfil(cliente, ID_PRUEBA)).toEqual({ estado: 'conectado', jugador });
		expect(llamadas).toEqual({ tabla: 'jugadores', columna: 'id', valor: ID_PRUEBA });
	});

	it('una cuenta desactivada no da el perfil (R27)', async () => {
		const { cliente } = clienteFalso(() =>
			Promise.resolve({
				data: {
					nombre: 'Jugadora Prueba',
					grupo: null,
					rol: 'jugador',
					rating: 1500,
					rd: 350,
					activo: false
				} as DatosPerfil,
				error: null
			})
		);
		expect(await leerPerfil(cliente, ID_PRUEBA)).toEqual({ estado: 'desactivado' });
	});

	it('avisa si el usuario está conectado pero no tiene perfil', async () => {
		const { cliente } = clienteFalso(() => Promise.resolve({ data: null, error: null }));
		expect(await leerPerfil(cliente, ID_PRUEBA)).toEqual({ estado: 'sin-perfil' });
	});

	it('devuelve el error de Supabase', async () => {
		const { cliente } = clienteFalso(() =>
			Promise.resolve({ data: null, error: { message: 'permission denied' } })
		);
		const resultado = await leerPerfil(cliente, ID_PRUEBA);
		expect(resultado.estado).toBe('error');
		if (resultado.estado === 'error') expect(resultado.error).toContain('permission denied');
	});

	it('no lanza excepción si la red falla', async () => {
		const { cliente } = clienteFalso(() => Promise.reject(new Error('fetch failed')));
		const resultado = await leerPerfil(cliente, ID_PRUEBA);
		expect(resultado.estado).toBe('error');
		if (resultado.estado === 'error') expect(resultado.error).toContain('fetch failed');
	});
});

describe('textos del perfil', () => {
	it('muestra el grupo o "sin asignar"', () => {
		expect(textoGrupo(1)).toBe('Groupe 1');
		expect(textoGrupo(null)).toContain('Non attribué');
	});

	it('traduce el rol', () => {
		expect(textoRol('admin')).toBe('Administrateur');
		expect(textoRol('jugador')).toBe('Joueur');
	});

	it('muestra el nivel redondeado con su incertidumbre', () => {
		expect(textoNivel(1500, 350)).toBe('1500 ± 350');
		expect(textoNivel(1662.3108, 290.3189)).toBe('1662 ± 290');
		expect(textoNivel(1337.5, 49.5)).toBe('1338 ± 50');
	});
});

describe('esAdmin', () => {
	const jugador: DatosPerfil = {
		nombre: 'Prueba',
		grupo: 1,
		rol: 'jugador',
		rating: 1500,
		rd: 350
	};

	it('solo el administrador conectado', () => {
		expect(esAdmin({ estado: 'conectado', jugador: { ...jugador, rol: 'admin' } })).toBe(true);
		expect(esAdmin({ estado: 'conectado', jugador })).toBe(false);
		expect(esAdmin({ estado: 'sin-sesion' })).toBe(false);
		expect(esAdmin({ estado: 'sin-perfil' })).toBe(false);
		expect(esAdmin({ estado: 'error', error: 'x' })).toBe(false);
	});
});
