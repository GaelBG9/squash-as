import { error, fail, redirect } from '@sveltejs/kit';
import { cambiarCuadro, leerCuadro, leerPartidosDeTorneo } from '#lib/cuadro.ts';
import { textoDelFormulario } from '#lib/marcador.ts';
import { esAdmin } from '#lib/perfil.ts';
import {
	borrarTorneo,
	cambiarInscripcion,
	editarTorneo,
	leerId,
	leerJugadores,
	leerTorneo,
	noInscritos,
	validarTorneo,
	type ErroresTorneo
} from '#lib/torneos.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

// Un torneo, sus inscritos (tarea 2.1), su cuadro (tarea 2.2) y sus partidos (tarea
// 2.3). Todos los conectados lo ven; solo el administrador ve los controles para inscribir, desinscribir,
// generar y borrar el cuadro, y para editar y borrar el torneo (tarea 2.11).
export const load: PageServerLoad = async ({ locals, params, parent, url }) => {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const id = leerId(params.id);
	if (id === null) error(404, 'Tournoi introuvable');

	const [{ perfil }, torneo, cuadro, partidos] = await Promise.all([
		parent(),
		leerTorneo(locals.supabase, id),
		leerCuadro(locals.supabase, id),
		leerPartidosDeTorneo(locals.supabase, id)
	]);
	if (torneo.ok && torneo.datos === null) error(404, 'Tournoi introuvable');

	const admin = esAdmin(perfil);
	// Con el cuadro generado, las inscripciones están cerradas (R17).
	const generado = cuadro.ok && cuadro.datos.length > 0;
	// Solo el admin necesita la lista de jugadores para elegir a quién inscribir.
	const jugadores =
		admin && torneo.ok && cuadro.ok && !generado ? await leerJugadores(locals.supabase) : null;

	return {
		torneo,
		cuadro,
		partidos,
		// Para saber en qué cruces juego yo (botón "Enregistrer le résultat").
		yo: usuario.id,
		esAdmin: admin,
		inscribibles:
			jugadores?.ok && torneo.ok && torneo.datos
				? { ok: true as const, datos: noInscritos(jugadores.datos, torneo.datos.inscritos) }
				: jugadores,
		// `/tournois/7?cree` al volver del formulario de creación.
		recienCreado: url.searchParams.has('cree'),
		// `/tournois/7?enregistre` al volver de registrar un partido del cuadro.
		recienRegistrado: url.searchParams.has('enregistre'),
		// `/tournois/7?arbitre` al volver de arbitrar un partido del cuadro (tarea 2.8b).
		recienArbitrado: url.searchParams.has('arbitre')
	};
};

/**
 * Inscribir y desinscribir comparten todo menos la función de la base de datos,
 * que comprueba que quien llama es el admin, el máximo de 16 y los duplicados.
 */
async function cambiar(
	accion: 'inscribir' | 'desinscribir',
	{ request, locals, params }: RequestEvent
) {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const torneo = leerId(params.id);
	if (torneo === null) error(404, 'Tournoi introuvable');

	const jugador = (await request.formData()).get('jugador');
	if (typeof jugador !== 'string' || jugador === '') {
		return fail(400, { accion, error: 'Choisis un joueur.' });
	}

	const resultado = await cambiarInscripcion(locals.supabase, accion, torneo, jugador);
	if (!resultado.ok) return fail(400, { accion, error: resultado.error });
	return { accion, hecho: true as const };
}

/** Generar y borrar el cuadro: la base de datos comprueba que quien llama es el admin. */
async function cambiarElCuadro(accion: 'generar' | 'borrar', { locals, params }: RequestEvent) {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const torneo = leerId(params.id);
	if (torneo === null) error(404, 'Tournoi introuvable');

	const resultado = await cambiarCuadro(locals.supabase, accion, torneo);
	if (!resultado.ok) return fail(400, { accion, error: resultado.error });
	return { accion, hecho: true as const };
}

/** Editar el nombre y la fecha (R29): se comprueba aquí y otra vez en la base de datos. */
async function editar({ request, locals, params }: RequestEvent) {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const torneo = leerId(params.id);
	if (torneo === null) error(404, 'Tournoi introuvable');

	const datos = await request.formData();
	const nombre = textoDelFormulario(datos, 'nombre');
	const fecha = textoDelFormulario(datos, 'fecha');
	const valores = { nombre, fecha };

	const errores: ErroresTorneo = validarTorneo(nombre, fecha);
	if (Object.keys(errores).length > 0) {
		return fail(400, { accion: 'editar' as const, errores, valores });
	}

	const resultado = await editarTorneo(locals.supabase, torneo, nombre, fecha);
	if (!resultado.ok) {
		const deLaBase: ErroresTorneo = { general: resultado.error };
		return fail(400, { accion: 'editar' as const, errores: deLaBase, valores });
	}
	return { accion: 'editar' as const, hecho: true as const };
}

/**
 * Borrar el torneo con todo lo suyo (R30). La página pide tres confirmaciones; aquí
 * llega el nombre escrito, que la base de datos compara con el del torneo.
 */
async function borrarElTorneo({ request, locals, params }: RequestEvent) {
	const usuario = await locals.obtenerUsuario();
	if (!locals.supabase || !usuario) redirect(303, '/');

	const torneo = leerId(params.id);
	if (torneo === null) error(404, 'Tournoi introuvable');

	const datos = await request.formData();
	const confirmacion = datos.get('confirmacion');
	if (datos.get('entiendo') !== 'si' || typeof confirmacion !== 'string' || !confirmacion.trim()) {
		return fail(400, {
			accion: 'borrar_torneo' as const,
			error: 'Coche la case et recopie le nom du tournoi pour confirmer.'
		});
	}

	const resultado = await borrarTorneo(locals.supabase, torneo, confirmacion);
	if (!resultado.ok) return fail(400, { accion: 'borrar_torneo' as const, error: resultado.error });
	redirect(303, '/tournois?supprime');
}

export const actions = {
	inscrire: (evento) => cambiar('inscribir', evento),
	desinscrire: (evento) => cambiar('desinscribir', evento),
	generer: (evento) => cambiarElCuadro('generar', evento),
	supprimer: (evento) => cambiarElCuadro('borrar', evento),
	modifier: editar,
	supprimerTournoi: borrarElTorneo
} satisfies Actions;
