import { miPuesto, proximoTorneo } from '#lib/accueil.ts';
import { construirClasificacion, hoyEnFrancia, leerClasificacion } from '#lib/clasificacion.ts';
import {
	construirClasificacionTorneos,
	leerPlazasPrincipales
} from '#lib/clasificacion-torneos.ts';
import { estadisticasDe, leerPartidosConfirmados } from '#lib/estadisticas.ts';
import { leerMisPartidos } from '#lib/partidos.ts';
import type { Resultado } from '#lib/resultado.ts';
import { leerTorneos, temporadaDe } from '#lib/torneos.ts';
import type { PageServerLoad } from './$types';

/** Aplica `f` a los datos si la lectura fue bien; si no, deja el error tal cual. */
function mapear<T, U>(resultado: Resultado<T>, f: (datos: T) => U): Resultado<U> {
	return resultado.ok ? { ok: true, datos: f(resultado.datos) } : resultado;
}

// El perfil lo carga `+layout.server.ts`; aquí el aviso de vuelta del login y, con
// sesión, el panel de Accueil (tarea 2.6b): mis puestos, los partidos que esperan mi
// confirmación, mis estadísticas (historia 7) y el próximo torneo.
export const load: PageServerLoad = async ({ url, locals }) => {
	const errorLogin =
		url.searchParams.get('error') === 'login'
			? 'La connexion avec Google n’a pas abouti. Réessaie.'
			: null;

	const usuario = locals.supabase ? await locals.obtenerUsuario() : null;
	if (!locals.supabase || !usuario) return { errorLogin, panel: null };

	const id = usuario.id;
	const hoy = hoyEnFrancia();
	// Las cinco lecturas no dependen unas de otras: se lanzan a la vez.
	const [confirmados, misPartidos, clasificacion, plazas, torneos] = await Promise.all([
		leerPartidosConfirmados(locals.supabase, id),
		leerMisPartidos(locals.supabase, id),
		leerClasificacion(locals.supabase),
		leerPlazasPrincipales(locals.supabase),
		leerTorneos(locals.supabase)
	]);

	return {
		errorLogin,
		panel: {
			estadisticas: mapear(confirmados, (filas) => estadisticasDe(filas, id)),
			porConfirmar: mapear(misPartidos, (partidos) => partidos.filter((p) => p.puedoResponder)),
			// Puesto en la clasificación común a los dos grupos (R15).
			puestoNivel: mapear(clasificacion, (filas) =>
				miPuesto(construirClasificacion(filas, hoy), id)
			),
			// Puesto en la clasificación de torneos de la temporada actual (R21, R25).
			puestoTorneos: mapear(plazas, (filas) =>
				miPuesto(construirClasificacionTorneos(filas, temporadaDe(hoy)), id)
			),
			proximoTorneo: mapear(torneos, (lista) => proximoTorneo(lista, hoy))
		}
	};
};
