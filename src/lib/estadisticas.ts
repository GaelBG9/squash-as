import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';

/** Lo que devuelve la consulta de `leerPartidosConfirmados`: un partido con sus juegos. */
export type FilaPartidoEstadisticas = {
	jugador_a: string;
	jugador_b: string;
	/** `null` = empate (solo en formato libre, R12). */
	ganador: string | null;
	/** `puntos_a` son los de `jugador_a` y `puntos_b` los de `jugador_b`. */
	juegos: { puntos_a: number; puntos_b: number }[];
};

/** Un partido confirmado con su id y su fecha (para las gráficas de evolución, 2.12). */
export type FilaPartidoFechada = FilaPartidoEstadisticas & { id: number; fecha: string };

/** Estadísticas de un jugador (historia 7), contando solo partidos confirmados (R1). */
export type Estadisticas = {
	partidos: number;
	victorias: number;
	empates: number;
	derrotas: number;
	juegosGanados: number;
	juegosPerdidos: number;
	puntosGanados: number;
	puntosPerdidos: number;
};

/** Una línea de la página de estadísticas de todos los jugadores. */
export type EstadisticasJugador = { id: string; nombre: string; estadisticas: Estadisticas };

function vacias(): Estadisticas {
	return {
		partidos: 0,
		victorias: 0,
		empates: 0,
		derrotas: 0,
		juegosGanados: 0,
		juegosPerdidos: 0,
		puntosGanados: 0,
		puntosPerdidos: 0
	};
}

/** Suma un partido a las estadísticas de `id`, que es su jugador A o su jugador B. */
function sumarPartido(e: Estadisticas, fila: FilaPartidoEstadisticas, id: string): void {
	const soyA = fila.jugador_a === id;
	e.partidos++;
	if (fila.ganador === null) e.empates++;
	else if (fila.ganador === id) e.victorias++;
	else e.derrotas++;

	for (const juego of fila.juegos) {
		const mios = soyA ? juego.puntos_a : juego.puntos_b;
		const suyos = soyA ? juego.puntos_b : juego.puntos_a;
		e.puntosGanados += mios;
		e.puntosPerdidos += suyos;
		// Cada juego tiene un ganador (R12); un juego igualado no cuenta para nadie.
		if (mios > suyos) e.juegosGanados++;
		else if (suyos > mios) e.juegosPerdidos++;
	}
}

/**
 * Estadísticas de cada jugador que aparece en `filas`. Las filas deben ser partidos
 * confirmados: la consulta ya deja fuera los pendientes, rechazados y anulados (R1).
 */
export function estadisticasPorJugador(
	filas: readonly FilaPartidoEstadisticas[]
): Map<string, Estadisticas> {
	const porJugador = new Map<string, Estadisticas>();
	for (const fila of filas) {
		for (const id of [fila.jugador_a, fila.jugador_b]) {
			const e = porJugador.get(id) ?? vacias();
			sumarPartido(e, fila, id);
			porJugador.set(id, e);
		}
	}
	return porJugador;
}

/** Estadísticas de un solo jugador; todo a cero si no ha jugado. */
export function estadisticasDe(
	filas: readonly FilaPartidoEstadisticas[],
	id: string
): Estadisticas {
	return estadisticasPorJugador(filas).get(id) ?? vacias();
}

/**
 * Estadísticas de todos los jugadores con al menos un partido confirmado, por nombre.
 * `jugadores` da los nombres; un id sin nombre (no debería pasar) no se muestra.
 */
export function construirEstadisticas(
	filas: readonly FilaPartidoEstadisticas[],
	jugadores: readonly { id: string; nombre: string }[]
): EstadisticasJugador[] {
	const porJugador = estadisticasPorJugador(filas);
	return jugadores
		.filter((j) => porJugador.has(j.id))
		.map((j) => ({
			id: j.id,
			nombre: j.nombre,
			estadisticas: porJugador.get(j.id) as Estadisticas
		}))
		.sort((a, b) => a.nombre.localeCompare(b.nombre, 'fr'));
}

/** Porcentaje redondeado (2 de 3 → 67); `null` si no hay nada que contar. */
export function porcentaje(ganados: number, total: number): number | null {
	return total === 0 ? null : Math.round((ganados / total) * 100);
}

/** "1 victoire", "2 victoires", "0 victoire" (en francés el 0 va en singular). */
function cantidad(n: number, palabra: string): string {
	return `${n} ${palabra}${n > 1 ? 's' : ''}`;
}

/** Añade " - 67 %" si hay porcentaje. */
function conPorcentaje(texto: string, ganados: number, total: number): string {
	const p = porcentaje(ganados, total);
	return p === null ? texto : `${texto} - ${p} %`;
}

/**
 * Balance de partidos: "2 victoires / 1 défaite - 67 %". Los empates solo salen si hay
 * alguno ("2 victoires / 1 nul / 1 défaite - 50 %") y cuentan como partido jugado.
 */
export function textoPartidos(e: Estadisticas): string {
	const partes = [cantidad(e.victorias, 'victoire')];
	if (e.empates > 0) partes.push(cantidad(e.empates, 'nul'));
	partes.push(cantidad(e.derrotas, 'défaite'));
	return conPorcentaje(partes.join(' / '), e.victorias, e.partidos);
}

/**
 * Lee los partidos confirmados con sus juegos; con `idJugador`, solo los suyos.
 * Supabase devuelve como mucho 1000 filas por consulta: con unas decenas de jugadores
 * son años de partidos (ver la hoja de ruta).
 */
export async function leerPartidosConfirmados(
	cliente: ClienteSupabase,
	idJugador?: string
): Promise<Resultado<FilaPartidoFechada[]>> {
	try {
		let consulta = cliente
			.from('partidos')
			// Sigue la clave foránea juegos → partidos.
			.select('id, fecha, jugador_a, jugador_b, ganador, juegos(puntos_a, puntos_b)')
			.eq('estado', 'confirmado');
		// El id es un uuid: de la sesión, o de la URL ya comprobado con `esIdJugador`.
		if (idJugador) consulta = consulta.or(`jugador_a.eq.${idJugador},jugador_b.eq.${idJugador}`);
		const { data, error } = await consulta.overrideTypes<FilaPartidoFechada[], { merge: false }>();
		if (error) {
			return { ok: false, error: `Impossible de lire les statistiques : ${error.message}` };
		}
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Nombre de un jugador y si está activo (R27), para la página de estadísticas. */
export type NombreJugador = { id: string; nombre: string; activo: boolean };

/**
 * Nombres de todos los jugadores, también los desactivados: sus partidos pasados
 * siguen contando y sus rivales los ven con su nombre.
 */
export async function leerNombres(cliente: ClienteSupabase): Promise<Resultado<NombreJugador[]>> {
	try {
		const { data, error } = await cliente
			.from('jugadores')
			.select('id, nombre, activo')
			.overrideTypes<NombreJugador[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire les joueurs : ${error.message}` };
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Parte de cada resultado sobre el total de partidos, en % (para la barre V / N / D). */
export type Reparto = { victorias: number; empates: number; derrotas: number };

/** Reparto sin redondear: las tres partes suman 100 (o todo a 0 si no hay partidos). */
export function repartoResultados(e: Estadisticas): Reparto {
	if (e.partidos === 0) return { victorias: 0, empates: 0, derrotas: 0 };
	const parte = (n: number) => (n / e.partidos) * 100;
	return { victorias: parte(e.victorias), empates: parte(e.empates), derrotas: parte(e.derrotas) };
}

/** Una jauge « gagnés contre perdus » de la página Statistiques. */
export type Jauge = {
	etiqueta: 'Matchs' | 'Jeux' | 'Points';
	/** % ganado, redondeado; `null` si no hay nada que contar. */
	porcentaje: number | null;
	/** "7 victoires · 1 nul · 4 défaites" o "25 gagnés · 16 perdus". */
	detalle: string;
};

/** "25 gagnés · 16 perdus". */
function detalleGanadosPerdidos(ganados: number, perdidos: number): string {
	return `${cantidad(ganados, 'gagné')} · ${cantidad(perdidos, 'perdu')}`;
}

/** Las tres jauges: matchs (un nul cuenta como jugado, R12), jeux y points. */
export function jauges(e: Estadisticas): Jauge[] {
	const partidos = [cantidad(e.victorias, 'victoire')];
	if (e.empates > 0) partidos.push(cantidad(e.empates, 'nul'));
	partidos.push(cantidad(e.derrotas, 'défaite'));
	return [
		{
			etiqueta: 'Matchs',
			porcentaje: porcentaje(e.victorias, e.partidos),
			detalle: partidos.join(' · ')
		},
		{
			etiqueta: 'Jeux',
			porcentaje: porcentaje(e.juegosGanados, e.juegosGanados + e.juegosPerdidos),
			detalle: detalleGanadosPerdidos(e.juegosGanados, e.juegosPerdidos)
		},
		{
			etiqueta: 'Points',
			porcentaje: porcentaje(e.puntosGanados, e.puntosGanados + e.puntosPerdidos),
			detalle: detalleGanadosPerdidos(e.puntosGanados, e.puntosPerdidos)
		}
	];
}
