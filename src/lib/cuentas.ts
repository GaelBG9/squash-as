import type { Jugador } from './jugadores.ts';
import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';

/**
 * Cuentas de los jugadores para la página de administración `/joueurs` (tarea 2.10):
 * el admin desactiva, reactiva o elimina una cuenta (R27, R28). Quien protege los datos
 * es la base de datos: las funciones `cambiar_activo` y `eliminar_jugador` vuelven a
 * comprobar que quien llama es el admin (ver supabase/sql/0016_cuentas.sql).
 */

export type Cuenta = Pick<Jugador, 'id' | 'nombre' | 'grupo' | 'rol'> & {
	activo: boolean;
	/** Solo lo lee el admin (R11); `null` si falta. */
	email: string | null;
};

/** Lo que devuelve la consulta: el email viene de `jugadores_privado`. */
type FilaCuenta = Omit<Cuenta, 'email'> & { jugadores_privado: { email: string } | null };

/** Lee las cuentas que no se han eliminado, por nombre. */
export async function leerCuentas(cliente: ClienteSupabase): Promise<Resultado<Cuenta[]>> {
	try {
		const { data, error } = await cliente
			.from('jugadores')
			.select('id, nombre, grupo, rol, activo, jugadores_privado(email)')
			// Una cuenta eliminada (anonimizada) ya no se puede tocar: no sale.
			.is('eliminado_en', null)
			.order('nombre')
			.overrideTypes<FilaCuenta[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire les joueurs : ${error.message}` };
		return {
			ok: true,
			datos: (data ?? []).map(({ jugadores_privado, ...cuenta }) => ({
				...cuenta,
				email: jugadores_privado?.email ?? null
			}))
		};
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Separa las cuentas activas de las desactivadas, conservando el orden. */
export function separarCuentas(cuentas: readonly Cuenta[]) {
	return {
		activas: cuentas.filter((c) => c.activo),
		desactivadas: cuentas.filter((c) => !c.activo)
	};
}

type RespuestaRpc<T> = { data: T | null; error: { message: string } | null };

/** Desactiva (`activo = false`) o reactiva una cuenta (R27). */
export async function cambiarActivo(
	cliente: ClienteSupabase,
	jugador: string,
	activo: boolean
): Promise<Resultado<null>> {
	try {
		const { error } = (await cliente.rpc('cambiar_activo', {
			p_jugador: jugador,
			p_activo: activo
		})) as RespuestaRpc<null>;
		if (error) {
			const accion = activo ? 'réactiver' : 'désactiver';
			return { ok: false, error: `Impossible de ${accion} le compte : ${error.message}` };
		}
		return { ok: true, datos: null };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/**
 * Elimina una cuenta (R28). La base de datos dice qué ha hecho: `borrado` si el jugador
 * nunca había jugado, `anonimizado` si tenía partidos y se ha quedado como
 * « Joueur supprimé ».
 */
export async function eliminarCuenta(
	cliente: ClienteSupabase,
	jugador: string
): Promise<Resultado<'borrado' | 'anonimizado'>> {
	try {
		const { data, error } = (await cliente.rpc('eliminar_jugador', {
			p_jugador: jugador
		})) as RespuestaRpc<string>;
		if (error) return { ok: false, error: `Impossible de supprimer le compte : ${error.message}` };
		return { ok: true, datos: data === 'borrado' ? 'borrado' : 'anonimizado' };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Mensaje tras eliminar una cuenta. */
export function textoEliminada(nombre: string, resultado: 'borrado' | 'anonimizado'): string {
	return resultado === 'borrado'
		? `Le compte de ${nombre} a été supprimé.`
		: `Le compte de ${nombre} a été supprimé. Ses matchs restent, au nom de « Joueur supprimé ».`;
}

/*
 * Grupo y rol (tarea 2.13, R9): el admin los cambia desde `/joueurs` con la función
 * `cambiar_grupo_y_rol`, que no deja a un admin quitarse su propio rol
 * (ver supabase/sql/0017_grupo_y_rol.sql).
 */

/** Valor del formulario para « sin grupo » (una lista no puede enviar `null`). */
export const SIN_GRUPO = 'aucun';

export const OPCIONES_GRUPO = [
	{ valor: '1', texto: 'Groupe 1' },
	{ valor: '2', texto: 'Groupe 2' },
	{ valor: SIN_GRUPO, texto: 'Sans groupe' }
] as const;

export const OPCIONES_ROL = [
	{ valor: 'jugador', texto: 'Joueur' },
	{ valor: 'admin', texto: 'Administrateur' }
] as const;

/** Valor de la lista de grupos para un jugador. */
export function valorGrupo(grupo: Cuenta['grupo']): string {
	return grupo === null ? SIN_GRUPO : String(grupo);
}

/** Lee el grupo enviado por el formulario; `undefined` si no es válido. */
export function leerGrupo(texto: string): Cuenta['grupo'] | undefined {
	if (texto === '1') return 1;
	if (texto === '2') return 2;
	if (texto === SIN_GRUPO) return null;
	return undefined;
}

/** Lee el rol enviado por el formulario; `undefined` si no es válido. */
export function leerRol(texto: string): Cuenta['rol'] | undefined {
	return texto === 'jugador' || texto === 'admin' ? texto : undefined;
}

/** Cambia el grupo y el rol de un jugador (R9). */
export async function cambiarGrupoYRol(
	cliente: ClienteSupabase,
	jugador: string,
	grupo: Cuenta['grupo'],
	rol: Cuenta['rol']
): Promise<Resultado<null>> {
	try {
		const { error } = (await cliente.rpc('cambiar_grupo_y_rol', {
			p_jugador: jugador,
			p_grupo: grupo,
			p_rol: rol
		})) as RespuestaRpc<null>;
		if (error) return { ok: false, error: `Impossible de modifier le joueur : ${error.message}` };
		return { ok: true, datos: null };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}
