import { RONDA_CAMPEON } from './cuadro.ts';
import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';
import type { Inscrito } from './torneos.ts';

/**
 * Puntos de la clasificación general según la ronda más alta a la que llega un
 * jugador en el cuadro principal (R21): la ronda 5 es la plaza del campeón, la 4 la
 * final, la 3 las semifinales, la 2 los cuartos y la 1 la primera ronda. Cuenta la
 * ronda a la que se llega, aunque sea por un exento.
 */
export const PUNTOS_POR_RONDA: Readonly<Record<number, number>> = {
	1: 10,
	2: 30,
	3: 50,
	4: 70,
	[RONDA_CAMPEON]: 100
};

/** Lo que devuelve la consulta de `leerPlazasPrincipales`: una plaza con jugador. */
export type FilaPlaza = {
	torneo: number;
	ronda: number;
	torneos: { temporada: string } | null;
	jugadores: Inscrito | null;
};

/** Una línea de la clasificación general, lista para mostrar. */
export type PuestoTorneos = {
	/** Con los mismos puntos, el mismo puesto: 1, 2, 2, 4... */
	puesto: number;
	id: string;
	nombre: string;
	puntos: number;
	/** Torneos de la temporada en los que el jugador estaba en el cuadro principal. */
	torneos: number;
};

/** Temporadas "2026-2027": dos años seguidos. */
const FORMATO_TEMPORADA = /^(\d{4})-(\d{4})$/;

/** `?saison=2025-2026` → esa temporada; cualquier otro valor (o ninguno) → `actual`. */
export function leerFiltroTemporada(valor: string | null, actual: string): string {
	const partes = valor?.match(FORMATO_TEMPORADA);
	if (!partes || Number(partes[2]) !== Number(partes[1]) + 1) return actual;
	return valor as string;
}

/** Temporadas que se pueden elegir: las que tienen cuadros y la actual, de la más reciente a la más antigua. */
export function temporadasDisponibles(filas: readonly FilaPlaza[], actual: string): string[] {
	const temporadas = new Set([actual]);
	for (const fila of filas) if (fila.torneos) temporadas.add(fila.torneos.temporada);
	// "2026-2027" > "2025-2026" también como texto.
	return [...temporadas].sort().reverse();
}

/**
 * Clasificación general de una temporada (historia 6): por cada torneo, cada jugador
 * suma los puntos de la ronda más alta a la que llegó; luego se suman los torneos.
 * Solo se reciben plazas del cuadro principal, así que la consolación y los partidos
 * de entrenamiento no dan puntos (R4, R20). Con los mismos puntos, por nombre.
 */
export function construirClasificacionTorneos(
	filas: readonly FilaPlaza[],
	temporada: string
): PuestoTorneos[] {
	// Ronda más alta de cada jugador en cada torneo: jugador → (torneo → ronda).
	const rondas = new Map<string, { nombre: string; porTorneo: Map<number, number> }>();
	for (const fila of filas) {
		if (!fila.jugadores || fila.torneos?.temporada !== temporada) continue;
		const { id, nombre } = fila.jugadores;
		const jugador = rondas.get(id) ?? { nombre, porTorneo: new Map<number, number>() };
		jugador.porTorneo.set(
			fila.torneo,
			Math.max(fila.ronda, jugador.porTorneo.get(fila.torneo) ?? 0)
		);
		rondas.set(id, jugador);
	}

	const ordenados = [...rondas]
		.map(([id, { nombre, porTorneo }]) => ({
			id,
			nombre,
			puntos: [...porTorneo.values()].reduce(
				(suma, ronda) => suma + (PUNTOS_POR_RONDA[ronda] ?? 0),
				0
			),
			torneos: porTorneo.size
		}))
		.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'fr'));

	// Puesto "deportivo": quien empata con el anterior comparte su puesto.
	return ordenados.map((jugador, indice) => {
		let primero = indice;
		while (primero > 0 && ordenados[primero - 1].puntos === jugador.puntos) primero--;
		return { puesto: primero + 1, ...jugador };
	});
}

/**
 * Lee las plazas con jugador del cuadro principal de todos los torneos, con su
 * temporada y el nombre del jugador. Son pocas filas (unas 30 por torneo), así que
 * se leen todas y la temporada se filtra en TypeScript.
 */
export async function leerPlazasPrincipales(
	cliente: ClienteSupabase
): Promise<Resultado<FilaPlaza[]>> {
	try {
		const { data, error } = await cliente
			.from('cuadros')
			// Sigue las claves foráneas cuadros → torneos y cuadros → jugadores.
			// `!inner` + el filtro: solo las plazas de jugadores activos (R27).
			.select('torneo, ronda, torneos(temporada), jugadores!inner(id, nombre)')
			.eq('cuadro', 'principal')
			.eq('jugadores.activo', true)
			// Sin jugador es un exento: no da puntos a nadie.
			.not('jugador', 'is', null)
			.overrideTypes<FilaPlaza[], { merge: false }>();
		if (error) {
			return { ok: false, error: `Impossible de lire le classement : ${error.message}` };
		}
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}
