import type { Jugador } from './jugadores.ts';
import type { ClienteSupabase } from './supabase.ts';

export type DatosPerfil = Pick<Jugador, 'nombre' | 'grupo' | 'rol' | 'rating' | 'rd'>;

export type EstadoPerfil =
	| { estado: 'sin-sesion' }
	| { estado: 'conectado'; jugador: DatosPerfil }
	/** Conectado, pero sin fila en `jugadores` (p. ej. falta ejecutar el SQL 0003). */
	| { estado: 'sin-perfil' }
	/** El admin ha desactivado o eliminado la cuenta (R27, R28): hay que cerrar la sesión. */
	| { estado: 'desactivado' }
	| { estado: 'error'; error: string };

/** Lee el perfil del jugador conectado; `idUsuario` es `null` si no hay sesión. */
export async function leerPerfil(
	cliente: ClienteSupabase,
	idUsuario: string | null
): Promise<EstadoPerfil> {
	if (!idUsuario) return { estado: 'sin-sesion' };

	try {
		const { data, error } = await cliente
			.from('jugadores')
			.select('nombre, grupo, rol, rating, rd, activo')
			.eq('id', idUsuario)
			.maybeSingle()
			.overrideTypes<(DatosPerfil & { activo: boolean }) | null, { merge: false }>();

		if (error)
			return { estado: 'error', error: `Impossible de lire ton profil : ${error.message}` };
		if (!data) return { estado: 'sin-perfil' };
		const { activo, ...jugador } = data;
		if (activo === false) return { estado: 'desactivado' };
		return { estado: 'conectado', jugador };
	} catch (e) {
		const detalle = e instanceof Error ? e.message : String(e);
		return { estado: 'error', error: `Impossible de contacter Supabase : ${detalle}` };
	}
}

/**
 * ¿Es el administrador? Solo sirve para enseñar u ocultar botones y páginas:
 * quien protege los datos es la base de datos, que vuelve a comprobarlo con `es_admin()`.
 */
export function esAdmin(perfil: EstadoPerfil): boolean {
	return perfil.estado === 'conectado' && perfil.jugador.rol === 'admin';
}

/** Texto para mostrar el grupo, que puede no estar asignado todavía. */
export function textoGrupo(grupo: DatosPerfil['grupo']): string {
	return grupo === null
		? 'Non attribué (c’est l’administrateur qui l’attribue)'
		: `Groupe ${grupo}`;
}

export function textoRol(rol: DatosPerfil['rol']): string {
	return rol === 'admin' ? 'Administrateur' : 'Joueur';
}

/**
 * Nivel Glicko-2 redondeado, con su incertidumbre (RD): "1662 ± 290".
 * Un RD alto quiere decir que todavía no sabemos bien tu nivel.
 */
export function textoNivel(rating: number, rd: number): string {
	return `${Math.round(rating)} ± ${Math.round(rd)}`;
}
