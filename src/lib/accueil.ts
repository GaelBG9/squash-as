import type { Torneo } from './torneos.ts';

/**
 * Funciones del panel de Accueil (tarea 2.6b). Son puras (sin Supabase) para poder
 * probarlas solas; `src/routes/+page.server.ts` lee los datos y las llama.
 */

/** Mi puesto en una clasificación ya construida; `null` si no salgo en ella. */
export function miPuesto(
	clasificacion: readonly { id: string; puesto: number }[],
	idJugador: string
): number | null {
	return clasificacion.find((fila) => fila.id === idJugador)?.puesto ?? null;
}

/** "1er", "2e", "3e"... como se escriben los puestos en francés. */
export function textoPuesto(puesto: number): string {
	return puesto === 1 ? '1er' : `${puesto}e`;
}

/**
 * El próximo torneo: el de fecha más cercana a partir de hoy (incluido hoy, por si se
 * está jugando). Las fechas "AAAA-MM-DD" se comparan bien como texto.
 */
export function proximoTorneo(torneos: readonly Torneo[], hoy: string): Torneo | null {
	const futuros = torneos
		.filter((torneo) => torneo.fecha >= hoy)
		.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
	return futuros[0] ?? null;
}
