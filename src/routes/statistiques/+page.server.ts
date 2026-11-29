import { redirect } from '@sveltejs/kit';
import { construirEstadisticas, leerNombres, leerPartidosConfirmados } from '#lib/estadisticas.ts';
import type { PageServerLoad } from './$types';

// Estadísticas de todos los jugadores (historia 7). Solo con sesión (R10).
export const load: PageServerLoad = async ({ locals }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	// Las dos consultas no dependen la una de la otra: se lanzan a la vez.
	const [filas, nombres] = await Promise.all([
		leerPartidosConfirmados(locals.supabase),
		leerNombres(locals.supabase)
	]);
	if (!filas.ok) return { idUsuario: usuario.id, jugadores: filas };
	if (!nombres.ok) return { idUsuario: usuario.id, jugadores: nombres };
	return {
		idUsuario: usuario.id,
		jugadores: { ok: true as const, datos: construirEstadisticas(filas.datos, nombres.datos) }
	};
};
