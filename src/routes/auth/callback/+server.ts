import { redirect } from '@sveltejs/kit';
import { rutaInternaSegura } from '#lib/rutas.ts';
import type { RequestHandler } from './$types';

/** Código de error de Supabase Auth para una cuenta bloqueada (`banned_until`). */
const CUENTA_BLOQUEADA = 'user_banned';

// Google -> Supabase -> aquí, con un código de un solo uso en la URL.
// Si cancelas en Google, no llega código sino un parámetro `error`. Si el admin ha
// desactivado la cuenta (R27), Supabase la rechaza con `error_code=user_banned`.
export const GET: RequestHandler = async ({ locals, url }) => {
	const codigo = url.searchParams.get('code');
	const destino = rutaInternaSegura(url.searchParams.get('next'));

	if (url.searchParams.get('error_code') === CUENTA_BLOQUEADA) {
		redirect(303, '/?error=desactive');
	}

	if (codigo && locals.supabase) {
		// Cambia el código por una sesión y la guarda en cookies.
		const { error } = await locals.supabase.auth.exchangeCodeForSession(codigo);
		if (!error) redirect(303, destino);
		if (error.code === CUENTA_BLOQUEADA) redirect(303, '/?error=desactive');
	}

	redirect(303, '/?error=login');
};
