import type { Formato, Juego } from './marcador.ts';
import type { Jugador } from './jugadores.ts';
import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';

/**
 * Estado de un partido: solo cuenta en las clasificaciones cuando está confirmado (R1).
 * "anulado": confirmado y después anulado por el admin (R24).
 */
export type EstadoPartido = 'pendiente' | 'confirmado' | 'rechazado' | 'anulado';

/** Fila de la tabla `partidos` (ver supabase/sql/0006_partidos.sql). */
export type Partido = {
	id: number;
	fecha: string;
	tipo: 'entrenamiento' | 'torneo';
	formato: Formato;
	/** Quien registró el partido (R13), o el jugador A elegido por el árbitro (R23). */
	jugador_a: string;
	/** El rival, que lo confirma o rechaza (R2). Si arbitró un tercero, vale cualquiera de los dos. */
	jugador_b: string;
	/** `null` = empate (solo en formato libre). */
	ganador: string | null;
	estado: EstadoPartido;
	registrado_por: string;
	registrado_en: string;
	/** Cuándo respondió el rival (o se validó solo); `null` mientras está pendiente. */
	respondido_en: string | null;
	/** Confirmado sin respuesta del rival a los 15 días (R8, tarea 1.4). */
	validado_automaticamente: boolean;
	/** Cuándo lo anuló el admin (R24, tarea 2.9); `null` si no está anulado. */
	anulado_en: string | null;
};

/** Días sin respuesta tras los que un partido se confirma solo (R8). */
export const DIAS_VALIDACION_AUTOMATICA = 15;

/**
 * Cuándo se valida solo un partido pendiente: 15 días después de su registro.
 * La base de datos lo comprueba cada hora (supabase/sql/0009_validacion_automatica.sql),
 * así que puede pasar hasta una hora más tarde.
 */
export function fechaValidacionAutomatica(registradoEn: string): Date {
	return new Date(Date.parse(registradoEn) + DIAS_VALIDACION_AUTOMATICA * 24 * 60 * 60 * 1000);
}

/** Fila de la tabla `juegos`. */
export type JuegoGuardado = { partido: number; numero: number; puntos_a: number; puntos_b: number };

export type Rival = Pick<Jugador, 'id' | 'nombre'>;

/** Jugadores contra los que puedo registrar un partido: los activos menos yo, por nombre. */
export async function leerRivales(
	cliente: ClienteSupabase,
	idUsuario: string
): Promise<Resultado<Rival[]>> {
	try {
		const { data, error } = await cliente
			.from('jugadores')
			.select('id, nombre')
			// Un jugador desactivado no puede jugar partidos nuevos (R27).
			.eq('activo', true)
			.neq('id', idUsuario)
			.order('nombre')
			.overrideTypes<Rival[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire les joueurs : ${error.message}` };
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

export type DatosRegistro = {
	rival: string;
	fecha: string;
	formato: Formato;
	juegos: Juego[];
	/** Solo para un partido de torneo (R19); sin él, es un entrenamiento. */
	torneo?: number;
};

/**
 * Registra un partido con la función `registrar_partido` de la base de datos,
 * que vuelve a comprobar el marcador y lo deja "pendiente". Devuelve su id.
 */
export async function registrarPartido(
	cliente: ClienteSupabase,
	{ rival, fecha, formato, juegos, torneo }: DatosRegistro
): Promise<Resultado<number>> {
	try {
		// Sin tipos generados de la base de datos, `rpc` no sabe qué devuelve: se lo decimos.
		const { data, error } = (await cliente.rpc('registrar_partido', {
			p_rival: rival,
			p_fecha: fecha,
			p_formato: formato,
			p_juegos: juegos.map(({ a, b }) => ({ a, b })),
			// Sin torneo no se envía: la base de datos usa `null` (entrenamiento).
			...(torneo === undefined ? {} : { p_torneo: torneo })
		})) as { data: number | null; error: { message: string } | null };
		if (error) return { ok: false, error: `Impossible d’enregistrer le match : ${error.message}` };
		return { ok: true, datos: Number(data) };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Jugadores entre los que se puede arbitrar un partido: los activos, yo incluido, por nombre. */
export async function leerJugadoresArbitrables(
	cliente: ClienteSupabase
): Promise<Resultado<Rival[]>> {
	try {
		const { data, error } = await cliente
			.from('jugadores')
			.select('id, nombre')
			.eq('activo', true)
			.order('nombre')
			.overrideTypes<Rival[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire les joueurs : ${error.message}` };
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

export type DatosArbitraje = {
	jugadorA: string;
	jugadorB: string;
	formato: Formato;
	juegos: Juego[];
	/** Partido de un cuadro (R19, tarea 2.8b); sin él, es un entrenamiento. */
	torneo?: number;
};

/**
 * Registra un partido arbitrado (R23) con la función `registrar_partido_arbitrado`,
 * que comprueba el marcador y lo deja "pendiente", con la fecha de hoy. Devuelve su id.
 */
export async function registrarPartidoArbitrado(
	cliente: ClienteSupabase,
	{ jugadorA, jugadorB, formato, juegos, torneo }: DatosArbitraje
): Promise<Resultado<number>> {
	try {
		const { data, error } = (await cliente.rpc('registrar_partido_arbitrado', {
			p_jugador_a: jugadorA,
			p_jugador_b: jugadorB,
			p_formato: formato,
			p_juegos: juegos.map(({ a, b }) => ({ a, b })),
			...(torneo === undefined ? {} : { p_torneo: torneo })
		})) as { data: number | null; error: { message: string } | null };
		if (error) return { ok: false, error: `Impossible d’enregistrer le match : ${error.message}` };
		return { ok: true, datos: Number(data) };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Lo que el rival puede contestar a un partido pendiente. */
export type Respuesta = Extract<EstadoPartido, 'confirmado' | 'rechazado'>;

export function esRespuesta(valor: unknown): valor is Respuesta {
	return valor === 'confirmado' || valor === 'rechazado';
}

/**
 * Confirma o rechaza un partido con la función `responder_partido` de la base de
 * datos, que comprueba que soy el rival y que el partido sigue pendiente.
 */
export async function responderPartido(
	cliente: ClienteSupabase,
	partido: number,
	respuesta: Respuesta
): Promise<Resultado<null>> {
	try {
		const { error } = (await cliente.rpc('responder_partido', {
			p_partido: partido,
			p_respuesta: respuesta
		})) as { error: { message: string } | null };
		if (error) return { ok: false, error: `Impossible de répondre au match : ${error.message}` };
		return { ok: true, datos: null };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Lo que devuelve la consulta de `leerMisPartidos`. */
export type FilaPartido = Partido & {
	juegos: Omit<JuegoGuardado, 'partido'>[];
	nombre_a: { nombre: string } | null;
	nombre_b: { nombre: string } | null;
};

/** Un partido contado desde mi punto de vista: "mis puntos - sus puntos". */
export type MiPartido = {
	id: number;
	fecha: string;
	formato: Formato;
	estado: EstadoPartido;
	rival: string;
	resultado: 'victoria' | 'derrota' | 'empate';
	/** Juegos en orden: `a` son mis puntos y `b` los del rival. */
	juegos: Juego[];
	registradoPorMi: boolean;
	/** Lo registró un árbitro que no juega (R23). */
	arbitrado: boolean;
	/**
	 * Puedo confirmarlo o rechazarlo: está pendiente, lo juego y no lo registré yo.
	 * Normalmente es el rival (R2, R13); si arbitró un tercero, cualquiera de los dos (R23).
	 */
	puedoResponder: boolean;
	/** Confirmado solo, sin respuesta del rival (R8). */
	validadoAutomaticamente: boolean;
	/** Si está pendiente: cuándo se validará solo (ISO). Si no, `null`. */
	validacionAutomaticaEl: string | null;
};

/** Pasa una fila de la base de datos a mi punto de vista. */
export function desdeMiPunto(fila: FilaPartido, idUsuario: string): MiPartido {
	const soyA = fila.jugador_a === idUsuario;
	const juegos = [...fila.juegos]
		.sort((x, y) => x.numero - y.numero)
		.map(({ puntos_a, puntos_b }) =>
			soyA ? { a: puntos_a, b: puntos_b } : { a: puntos_b, b: puntos_a }
		);
	const rival = (soyA ? fila.nombre_b : fila.nombre_a)?.nombre ?? 'Joueur inconnu';
	const resultado =
		fila.ganador === null ? 'empate' : fila.ganador === idUsuario ? 'victoria' : 'derrota';
	return {
		id: fila.id,
		fecha: fila.fecha,
		formato: fila.formato,
		estado: fila.estado,
		rival,
		resultado,
		juegos,
		registradoPorMi: fila.registrado_por === idUsuario,
		arbitrado: fila.registrado_por !== fila.jugador_a && fila.registrado_por !== fila.jugador_b,
		puedoResponder:
			fila.estado === 'pendiente' &&
			(fila.jugador_a === idUsuario || fila.jugador_b === idUsuario) &&
			fila.registrado_por !== idUsuario,
		validadoAutomaticamente: fila.validado_automaticamente,
		validacionAutomaticaEl:
			fila.estado === 'pendiente'
				? fechaValidacionAutomatica(fila.registrado_en).toISOString()
				: null
	};
}

/** Mis partidos (como A o como B), del más reciente al más antiguo. */
export async function leerMisPartidos(
	cliente: ClienteSupabase,
	idUsuario: string
): Promise<Resultado<MiPartido[]>> {
	try {
		const { data, error } = await cliente
			.from('partidos')
			// `nombre_a:jugadores!partidos_jugador_a_fkey(nombre)`: trae el nombre del jugador A
			// siguiendo la clave foránea; hay que decir cuál porque hay varias hacia `jugadores`.
			.select(
				'*, juegos(numero, puntos_a, puntos_b), ' +
					'nombre_a:jugadores!partidos_jugador_a_fkey(nombre), ' +
					'nombre_b:jugadores!partidos_jugador_b_fkey(nombre)'
			)
			.or(`jugador_a.eq.${idUsuario},jugador_b.eq.${idUsuario}`)
			.order('fecha', { ascending: false })
			.order('registrado_en', { ascending: false })
			.overrideTypes<FilaPartido[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire tes matchs : ${error.message}` };
		return { ok: true, datos: (data ?? []).map((fila) => desdeMiPunto(fila, idUsuario)) };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Cuántos partidos confirmados enseña la página del admin (los más recientes). */
export const LIMITE_TODOS_LOS_PARTIDOS = 200;

/** Un partido confirmado visto por el admin en `/matchs/tous` (tarea 2.9). */
export type PartidoDeLaLista = {
	id: number;
	fecha: string;
	deTorneo: boolean;
	nombreA: string;
	nombreB: string;
	/** Juegos en orden: `a` son los puntos del jugador A. */
	juegos: Juego[];
	/** Quién ganó: el jugador A, el B o nadie (empate, solo en formato libre). */
	ganador: 'a' | 'b' | null;
	validadoAutomaticamente: boolean;
};

/** Pasa una fila de la base de datos a la lista del admin. */
export function aLaLista(fila: FilaPartido): PartidoDeLaLista {
	return {
		id: fila.id,
		fecha: fila.fecha,
		deTorneo: fila.tipo === 'torneo',
		nombreA: fila.nombre_a?.nombre ?? 'Joueur inconnu',
		nombreB: fila.nombre_b?.nombre ?? 'Joueur inconnu',
		juegos: [...fila.juegos]
			.sort((x, y) => x.numero - y.numero)
			.map(({ puntos_a, puntos_b }) => ({ a: puntos_a, b: puntos_b })),
		ganador: fila.ganador === null ? null : fila.ganador === fila.jugador_a ? 'a' : 'b',
		validadoAutomaticamente: fila.validado_automaticamente
	};
}

/** Los partidos confirmados de todos, del más reciente al más antiguo (para el admin). */
export async function leerPartidosConfirmados(
	cliente: ClienteSupabase
): Promise<Resultado<PartidoDeLaLista[]>> {
	try {
		const { data, error } = await cliente
			.from('partidos')
			.select(
				'*, juegos(numero, puntos_a, puntos_b), ' +
					'nombre_a:jugadores!partidos_jugador_a_fkey(nombre), ' +
					'nombre_b:jugadores!partidos_jugador_b_fkey(nombre)'
			)
			.eq('estado', 'confirmado')
			.order('fecha', { ascending: false })
			.order('respondido_en', { ascending: false })
			.limit(LIMITE_TODOS_LOS_PARTIDOS)
			.overrideTypes<FilaPartido[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire les matchs : ${error.message}` };
		return { ok: true, datos: (data ?? []).map(aLaLista) };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/**
 * Anula un partido confirmado con la función `anular_partido` (solo el admin, R24):
 * la base de datos comprueba que soy admin, quita sus plazas del cuadro si es de
 * torneo y recalcula todos los ratings.
 */
export async function anularPartido(
	cliente: ClienteSupabase,
	partido: number
): Promise<Resultado<null>> {
	try {
		const { error } = (await cliente.rpc('anular_partido', { p_partido: partido })) as {
			error: { message: string } | null;
		};
		if (error) return { ok: false, error: `Impossible d’annuler le match : ${error.message}` };
		return { ok: true, datos: null };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

export function textoEstado(estado: EstadoPartido, automatico = false): string {
	if (estado === 'confirmado' && automatico) return 'Confirmé automatiquement';
	const textos: Record<EstadoPartido, string> = {
		pendiente: 'En attente de confirmation',
		confirmado: 'Confirmé',
		rechazado: 'Refusé',
		anulado: 'Annulé'
	};
	return textos[estado];
}

export function textoFormato(formato: Formato): string {
	const textos: Record<Formato, string> = {
		libre: 'Jeux libres (1 ou 2)',
		mejor_de_3: 'Au meilleur des 3 jeux',
		mejor_de_5: 'Au meilleur des 5 jeux'
	};
	return textos[formato];
}

export function textoResultado(resultado: MiPartido['resultado']): string {
	const textos: Record<MiPartido['resultado'], string> = {
		victoria: 'Victoire',
		derrota: 'Défaite',
		empate: 'Égalité'
	};
	return textos[resultado];
}

/** "3-1 · 11-7, 9-11, 11-5, 11-8" (mis juegos ganados primero). */
export function textoMarcador(juegos: readonly Juego[]): string {
	const ganados = juegos.filter(({ a, b }) => a > b).length;
	const detalle = juegos.map(({ a, b }) => `${a}-${b}`).join(', ');
	return `${ganados}-${juegos.length - ganados} · ${detalle}`;
}

/** "2026-11-27" → "27 nov. 2026". */
export function fechaCorta(fecha: string): string {
	const [anio, mes, dia] = fecha.split('-').map(Number);
	return new Date(Date.UTC(anio, mes - 1, dia, 12)).toLocaleDateString('fr', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

/** Un instante (ISO) → "16 mars 2026", en la hora de Francia. */
export function diaEnFrancia(instante: string): string {
	return new Date(instante).toLocaleDateString('fr', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'Europe/Paris'
	});
}

/** Lo que devuelve la acción `repondre` de /matchs, leído de forma segura. */
export type RespuestaAccion = {
	/** "confirmado" o "rechazado" si fue bien. */
	respondido: Respuesta | null;
	/** Mensaje de error y partido al que se refiere (`null` = error general). */
	error: { mensaje: string; partido: number | null } | null;
};

/**
 * `page.form` (el resultado de la última acción) no tiene tipo: puede venir de
 * cualquier formulario. Esta función solo se queda con lo que es de `repondre`.
 */
export function leerRespuestaAccion(form: unknown): RespuestaAccion {
	const datos: Record<string, unknown> =
		typeof form === 'object' && form !== null ? { ...form } : {};
	const respondido = esRespuesta(datos.respondido) ? datos.respondido : null;
	const error =
		typeof datos.error === 'string'
			? {
					mensaje: datos.error,
					partido: typeof datos.partido === 'number' ? datos.partido : null
				}
			: null;
	return { respondido, error };
}
