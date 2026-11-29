import { error, redirect } from '@sveltejs/kit';
import { hoyEnFrancia } from '#lib/clasificacion.ts';
import { estadisticasDe, leerNombres, leerPartidosConfirmados } from '#lib/estadisticas.ts';
import { esIdJugador, evolucionJugador, leerDatosEvolucion } from '#lib/evolucion.ts';
import { temporadaDe } from '#lib/torneos.ts';
import type { PageServerLoad } from './$types';

// Estadísticas detalladas de otro jugador (2.12), las mismas que ves de ti en
// /statistiques. Solo con sesión (R10).
export const load: PageServerLoad = async ({ locals, params }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	// El id viene de la URL: se comprueba antes de usarlo en una consulta.
	if (!esIdJugador(params.id)) error(404, 'Joueur introuvable');
	// Tu propia página ya es /statistiques.
	if (params.id === usuario.id) redirect(303, '/statistiques');

	const [filas, nombres, lecturas] = await Promise.all([
		leerPartidosConfirmados(locals.supabase, params.id),
		leerNombres(locals.supabase),
		leerDatosEvolucion(locals.supabase)
	]);
	if (!nombres.ok) return { jugador: nombres };
	const nombre = nombres.datos.find((j) => j.id === params.id)?.nombre;
	if (nombre === undefined) error(404, 'Joueur introuvable');
	if (!filas.ok) return { jugador: filas };

	const evolucion = lecturas.ok
		? {
				ok: true as const,
				datos: evolucionJugador(
					{
						...lecturas.datos,
						nombres: new Map(nombres.datos.map((j) => [j.id, j.nombre])),
						partidos: filas.datos,
						temporada: temporadaDe(hoyEnFrancia())
					},
					params.id
				)
			}
		: lecturas;

	return {
		jugador: {
			ok: true as const,
			datos: { nombre, estadisticas: estadisticasDe(filas.datos, params.id), evolucion }
		}
	};
};
