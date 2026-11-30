import { redirect } from '@sveltejs/kit';
import { hoyEnFrancia } from '#lib/clasificacion.ts';
import { construirEstadisticas, leerNombres, leerPartidosConfirmados } from '#lib/estadisticas.ts';
import {
	evolucionJugador,
	evolucionRating,
	leerDatosEvolucion,
	type DatosEvolucion
} from '#lib/evolucion.ts';
import { temporadaDe } from '#lib/torneos.ts';
import type { PageServerLoad } from './$types';

// Estadísticas (historia 7 y tarea 2.12). Solo con sesión (R10). Arriba las tuyas, en
// detalle y con gráficas; debajo los demás jugadores, con su curva de rating en
// pequeño y un enlace a su página (/statistiques/[id]).
export const load: PageServerLoad = async ({ locals }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	// Las consultas no dependen unas de otras: se lanzan a la vez.
	const [filas, nombres, lecturas] = await Promise.all([
		leerPartidosConfirmados(locals.supabase),
		leerNombres(locals.supabase),
		leerDatosEvolucion(locals.supabase)
	]);
	if (!filas.ok) return { idUsuario: usuario.id, yo: null, jugadores: filas };
	if (!nombres.ok) return { idUsuario: usuario.id, yo: null, jugadores: nombres };

	const todos = construirEstadisticas(filas.datos, nombres.datos);
	// Si fallan las lecturas de las gráficas, las cifras se ven igual.
	const datos: DatosEvolucion | null = lecturas.ok
		? {
				...lecturas.datos,
				nombres: new Map(nombres.datos.map((j) => [j.id, j.nombre])),
				partidos: filas.datos,
				temporada: temporadaDe(hoyEnFrancia())
			}
		: null;

	const mias = todos.find((j) => j.id === usuario.id);
	const yo = mias
		? {
				nombre: mias.nombre,
				estadisticas: mias.estadisticas,
				evolucion: lecturas.ok
					? { ok: true as const, datos: evolucionJugador(datos as DatosEvolucion, usuario.id) }
					: lecturas
			}
		: null;

	// Los desactivados no salen en « Les autres joueurs » (R27).
	const inactivos = new Set(nombres.datos.filter((j) => !j.activo).map((j) => j.id));
	const otros = todos
		.filter((j) => j.id !== usuario.id && !inactivos.has(j.id))
		.map((j) => ({ ...j, curva: datos ? evolucionRating(datos.historial, j.id) : [] }));

	return { idUsuario: usuario.id, yo, jugadores: { ok: true as const, datos: otros } };
};
