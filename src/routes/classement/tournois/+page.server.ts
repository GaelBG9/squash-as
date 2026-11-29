import { redirect } from '@sveltejs/kit';
import { hoyEnFrancia } from '#lib/clasificacion.ts';
import {
	construirClasificacionTorneos,
	leerFiltroTemporada,
	leerPlazasPrincipales,
	temporadasDisponibles
} from '#lib/clasificacion-torneos.ts';
import { temporadaDe } from '#lib/torneos.ts';
import type { PageServerLoad } from './$types';

// Clasificación general de torneos (historia 6). Solo con sesión, como la de nivel
// (R10). `?saison=2025-2026` elige la temporada; sin él, la actual (R25).
export const load: PageServerLoad = async ({ locals, url }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const actual = temporadaDe(hoyEnFrancia());
	const temporada = leerFiltroTemporada(url.searchParams.get('saison'), actual);
	const filas = await leerPlazasPrincipales(locals.supabase);

	return {
		temporada,
		idUsuario: usuario.id,
		temporadas: temporadasDisponibles(filas.ok ? filas.datos : [], actual),
		clasificacion: filas.ok
			? { ok: true as const, datos: construirClasificacionTorneos(filas.datos, temporada) }
			: filas
	};
};
