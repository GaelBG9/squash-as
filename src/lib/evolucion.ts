import {
	construirClasificacionTorneos,
	leerPlazasPrincipales,
	type FilaPlaza
} from './clasificacion-torneos.ts';
import type { FilaPartidoFechada } from './estadisticas.ts';
import type { HistorialRating } from './jugadores.ts';
import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';
import { leerTorneos } from './torneos.ts';

/**
 * Evolución de un jugador en el tiempo (tarea 2.12): las series que dibujan las
 * gráficas de `/statistiques`. Todo se calcula aquí, a partir de lo que ya está en
 * la base de datos; nada nuevo se guarda.
 */

/** Forma de un uuid (los ids de los jugadores). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ¿Es `texto` un id de jugador válido? El de `/statistiques/[id]` viene de la URL, que
 * cualquiera puede escribir: se comprueba antes de meterlo en un filtro de Supabase.
 */
export function esIdJugador(texto: string): boolean {
	return UUID.test(texto);
}

/** Un punto de una gráfica: una fecha "AAAA-MM-DD" y su valor. */
export type Punto = { fecha: string; valor: number };

/** Lo que devuelve `leerHistorial`: el rating de un jugador después de un partido. */
export type FilaHistorial = Pick<HistorialRating, 'jugador' | 'partido' | 'fecha' | 'rating'>;

/** Por fecha y, el mismo día, por orden de registro (el id del partido crece). */
function cronologico<T extends { fecha: string }>(clave: (fila: T) => number) {
	return (a: T, b: T) => a.fecha.localeCompare(b.fecha) || clave(a) - clave(b);
}

/** Rating Glicko-2 del jugador después de cada uno de sus partidos confirmados. */
export function evolucionRating(historial: readonly FilaHistorial[], id: string): Punto[] {
	return historial
		.filter((fila) => fila.jugador === id)
		.sort(cronologico((fila) => fila.partido))
		.map(({ fecha, rating }) => ({ fecha, valor: Math.round(rating) }));
}

/**
 * Puesto del jugador en la clasificación de nivel al final de cada día con partidos,
 * desde su primer partido. Se reconstruye repitiendo el historial: cada jugador tiene
 * el rating de su último partido de hasta ese día, y solo cuentan los que ya jugaron
 * (como en `construirClasificacion`). Con el mismo rating, por nombre. Los partidos de
 * los demás también mueven tu puesto, por eso hay un punto por cada día del club.
 */
export function evolucionPuestoNivel(
	historial: readonly FilaHistorial[],
	nombres: ReadonlyMap<string, string>,
	id: string
): Punto[] {
	const filas = [...historial].sort(cronologico((fila) => fila.partido));
	const ratingActual = new Map<string, number>();
	const puntos: Punto[] = [];
	for (let i = 0; i < filas.length; i++) {
		ratingActual.set(filas[i].jugador, filas[i].rating);
		// Se mide al acabar el día: tras la última fila de esa fecha.
		const finDelDia = i === filas.length - 1 || filas[i + 1].fecha !== filas[i].fecha;
		const mio = ratingActual.get(id);
		if (!finDelDia || mio === undefined) continue;
		const nombre = nombres.get(id) ?? '';
		let delante = 0;
		for (const [otro, rating] of ratingActual) {
			if (otro === id) continue;
			const empataYVaAntes =
				rating === mio && (nombres.get(otro) ?? '').localeCompare(nombre, 'fr') < 0;
			if (rating > mio || empataYVaAntes) delante++;
		}
		puntos.push({ fecha: filas[i].fecha, valor: delante + 1 });
	}
	return puntos;
}

/**
 * Puesto del jugador en la clasificación de torneos de la temporada después de cada
 * torneo en el que ya estaba en el cuadro principal. Usa la misma regla que la página
 * de la clasificación (`construirClasificacionTorneos`) con los torneos jugados hasta
 * ese momento.
 */
export function evolucionPuestoTorneos(
	plazas: readonly FilaPlaza[],
	fechas: ReadonlyMap<number, string>,
	temporada: string,
	id: string
): Punto[] {
	const torneos = [...new Set(plazas.map((p) => p.torneo))]
		.filter((torneo) => fechas.has(torneo))
		.map((torneo) => ({ torneo, fecha: fechas.get(torneo) as string }))
		.sort(cronologico((t) => t.torneo));
	const puntos: Punto[] = [];
	const hastaAhora = new Set<number>();
	for (const { torneo, fecha } of torneos) {
		hastaAhora.add(torneo);
		const clasificacion = construirClasificacionTorneos(
			plazas.filter((p) => hastaAhora.has(p.torneo)),
			temporada
		);
		const yo = clasificacion.find((puesto) => puesto.id === id);
		if (yo) puntos.push({ fecha, valor: yo.puesto });
	}
	return puntos;
}

/**
 * % de victorias acumulado después de cada partido del jugador (redondeado).
 * Un empate cuenta como partido jugado, como en el resto de estadísticas (R12).
 */
export function evolucionPorcentaje(partidos: readonly FilaPartidoFechada[], id: string): Punto[] {
	let jugados = 0;
	let ganados = 0;
	return partidos
		.filter((p) => p.jugador_a === id || p.jugador_b === id)
		.sort(cronologico((p) => p.id))
		.map((p) => {
			jugados++;
			if (p.ganador === id) ganados++;
			return { fecha: p.fecha, valor: Math.round((ganados / jugados) * 100) };
		});
}

/** Diferencia entre el último y el primer punto; `null` si hay menos de dos. */
export function variacion(puntos: readonly Punto[]): number | null {
	if (puntos.length < 2) return null;
	return puntos[puntos.length - 1].valor - puntos[0].valor;
}

/**
 * Lee el historial de rating de todos los jugadores (dos filas por partido confirmado).
 * Supabase devuelve como mucho 1000 filas por consulta, es decir, unos 500 partidos:
 * ver la nota de la hoja de ruta.
 */
export async function leerHistorial(cliente: ClienteSupabase): Promise<Resultado<FilaHistorial[]>> {
	try {
		const { data, error } = await cliente
			.from('historial_rating')
			.select('jugador, partido, fecha, rating')
			.overrideTypes<FilaHistorial[], { merge: false }>();
		if (error) {
			return { ok: false, error: `Impossible de lire l’historique : ${error.message}` };
		}
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

/** Las cuatro series de las gráficas de un jugador. */
export type Evolucion = {
	rating: Punto[];
	/** Puesto en la clasificación de nivel (1 = primero). */
	nivel: Punto[];
	/** Puesto en la clasificación de torneos de la temporada actual. */
	torneos: Punto[];
	/** % de victorias acumulado. */
	porcentaje: Punto[];
};

/** Todo lo que hace falta para calcular la evolución de cualquier jugador. */
export type DatosEvolucion = {
	historial: FilaHistorial[];
	nombres: ReadonlyMap<string, string>;
	plazas: FilaPlaza[];
	fechasTorneos: ReadonlyMap<number, string>;
	partidos: readonly FilaPartidoFechada[];
	temporada: string;
};

/** Las cuatro series de un jugador. */
export function evolucionJugador(datos: DatosEvolucion, id: string): Evolucion {
	return {
		rating: evolucionRating(datos.historial, id),
		nivel: evolucionPuestoNivel(datos.historial, datos.nombres, id),
		torneos: evolucionPuestoTorneos(datos.plazas, datos.fechasTorneos, datos.temporada, id),
		porcentaje: evolucionPorcentaje(datos.partidos, id)
	};
}

/** Lo que leen de Supabase las páginas de estadísticas, además de partidos y nombres. */
export type LecturasEvolucion = {
	historial: FilaHistorial[];
	plazas: FilaPlaza[];
	fechasTorneos: Map<number, string>;
};

/** Lee a la vez el historial de rating, las plazas de los cuadros y las fechas de los torneos. */
export async function leerDatosEvolucion(
	cliente: ClienteSupabase
): Promise<Resultado<LecturasEvolucion>> {
	const [historial, plazas, torneos] = await Promise.all([
		leerHistorial(cliente),
		leerPlazasPrincipales(cliente),
		leerTorneos(cliente)
	]);
	if (!historial.ok) return historial;
	if (!plazas.ok) return plazas;
	if (!torneos.ok) return torneos;
	return {
		ok: true,
		datos: {
			historial: historial.datos,
			plazas: plazas.datos,
			fechasTorneos: new Map(torneos.datos.map((t) => [t.id, t.fecha]))
		}
	};
}
