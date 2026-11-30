import { error, fail, redirect } from '@sveltejs/kit';
import { anularPartido, leerPartidosConfirmados } from '#lib/partidos.ts';
import { esAdmin } from '#lib/perfil.ts';
import { leerId } from '#lib/torneos.ts';
import type { Actions, PageServerLoad } from './$types';

// Todos los partidos confirmados, solo para el administrador (tarea 2.9): desde aquí
// anula un partido confirmado por error (R24). La base de datos vuelve a comprobar
// que quien anula es el admin.
export const load: PageServerLoad = async ({ locals, parent }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const { perfil } = await parent();
	if (!esAdmin(perfil)) error(403, 'Page réservée à l’administrateur');

	return { partidos: await leerPartidosConfirmados(locals.supabase) };
};

export const actions = {
	annuler: async ({ request, locals }) => {
		const usuario = await locals.obtenerUsuario();
		if (!locals.supabase || !usuario) redirect(303, '/');

		const formulario = await request.formData();
		const partido = leerId(formulario.get('partido'));
		if (partido === null) return fail(400, { error: 'Match introuvable.', partido: null });

		const resultado = await anularPartido(locals.supabase, partido);
		if (!resultado.ok) return fail(400, { error: resultado.error, partido });
		return { anulado: partido };
	}
} satisfies Actions;
