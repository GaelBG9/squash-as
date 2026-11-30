import { error, fail, redirect } from '@sveltejs/kit';
import { cambiarActivo, eliminarCuenta, leerCuentas, textoEliminada } from '#lib/cuentas.ts';
import { esIdJugador } from '#lib/evolucion.ts';
import { esAdmin } from '#lib/perfil.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

// Cuentas de los jugadores, solo para el administrador (tarea 2.10): desde aquí
// desactiva, reactiva o elimina una cuenta (R27, R28). La base de datos vuelve a
// comprobar que quien lo hace es el admin.
export const load: PageServerLoad = async ({ locals, parent }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const { perfil } = await parent();
	if (!esAdmin(perfil)) error(403, 'Page réservée à l’administrateur');

	return { idUsuario: usuario.id, cuentas: await leerCuentas(locals.supabase) };
};

/** Lee el formulario: el id del jugador (comprobado) y su nombre, para el mensaje. */
async function leerFormulario({ request, locals }: RequestEvent) {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const formulario = await request.formData();
	// `get` devuelve texto, un archivo o `null`: solo vale el texto.
	const texto = (campo: string) => {
		const valor = formulario.get(campo);
		return typeof valor === 'string' ? valor : '';
	};
	const jugador = texto('jugador');
	const nombre = texto('nombre');
	return { cliente: locals.supabase, jugador: esIdJugador(jugador) ? jugador : null, nombre };
}

/** Desactivar y reactivar solo cambian el valor que se envía. */
function accionActivo(activo: boolean) {
	return async (evento: RequestEvent) => {
		const { cliente, jugador, nombre } = await leerFormulario(evento);
		if (jugador === null) return fail(400, { error: 'Joueur introuvable.', jugador: null });

		const resultado = await cambiarActivo(cliente, jugador, activo);
		if (!resultado.ok) return fail(400, { error: resultado.error, jugador });
		return {
			hecho: activo
				? `Le compte de ${nombre} est réactivé.`
				: `Le compte de ${nombre} est désactivé.`
		};
	};
}

export const actions = {
	desactiver: accionActivo(false),
	reactiver: accionActivo(true),
	supprimer: async (evento) => {
		const { cliente, jugador, nombre } = await leerFormulario(evento);
		if (jugador === null) return fail(400, { error: 'Joueur introuvable.', jugador: null });

		const resultado = await eliminarCuenta(cliente, jugador);
		if (!resultado.ok) return fail(400, { error: resultado.error, jugador });
		return { hecho: textoEliminada(nombre, resultado.datos) };
	}
} satisfies Actions;
