import { estadisticasDe, leerPartidosConfirmados } from '#lib/estadisticas.ts';
import type { PageServerLoad } from './$types';

// El perfil lo carga `+layout.server.ts`; aquí el aviso de vuelta del login y, con
// sesión, las estadísticas del jugador conectado (historia 7).
export const load: PageServerLoad = async ({ url, locals }) => {
	const errorLogin =
		url.searchParams.get('error') === 'login'
			? 'La connexion avec Google n’a pas abouti. Réessaie.'
			: null;

	const usuario = locals.supabase ? await locals.obtenerUsuario() : null;
	if (!locals.supabase || !usuario) return { errorLogin, estadisticas: null };

	const filas = await leerPartidosConfirmados(locals.supabase, usuario.id);
	return {
		errorLogin,
		estadisticas: filas.ok
			? { ok: true as const, datos: estadisticasDe(filas.datos, usuario.id) }
			: filas
	};
};
