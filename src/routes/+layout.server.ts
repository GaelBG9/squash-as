import { redirect } from '@sveltejs/kit';
import { leerPerfil } from '#lib/perfil.ts';
import type { LayoutServerLoad } from './$types';

// Se ejecuta en todas las páginas: la cabecera necesita saber quién está conectado.
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.supabase) {
		return {
			errorConfig: locals.errorConfig ?? 'Supabase n’est pas configuré.',
			perfil: { estado: 'sin-sesion' as const }
		};
	}

	// Sin sesión, `leerPerfil` no consulta `jugadores` (R10: solo para usuarios conectados).
	const usuario = await locals.obtenerUsuario();
	const perfil = await leerPerfil(locals.supabase, usuario?.id ?? null);

	// Cuenta desactivada con una sesión todavía abierta (R27): se cierra. Supabase ya
	// no deja volver a conectarse, así que en la siguiente petición no hay sesión.
	if (perfil.estado === 'desactivado') {
		await locals.supabase.auth.signOut();
		redirect(303, '/?error=desactive');
	}
	return { errorConfig: null, perfil };
};
