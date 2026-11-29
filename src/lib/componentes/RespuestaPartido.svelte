<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { leerRespuestaAccion } from '#lib/partidos.ts';
	import Boton from './Boton.svelte';

	// Botones « Confirmer » / « Refuser » de un partido pendiente (tarea 1.2). Se usan en
	// /matchs y en Accueil; los dos envían a la misma acción `repondre` de /matchs.
	type Props = { partido: number };

	let { partido }: Props = $props();

	// Mientras se envía, los dos botones se desactivan (evita el doble clic) y el pulsado
	// muestra que trabaja. `submitter` es el botón que se pulsó.
	let enviando = $state<string | null>(null);

	// `page.form` es lo que devolvió la última acción: si falló con este partido, su error.
	const error = $derived.by(() => {
		const { error } = leerRespuestaAccion(page.form);
		return error?.partido === partido ? error.mensaje : null;
	});
</script>

{#if error}
	<p class="aviso" role="alert">{error}</p>
{/if}
<form
	method="POST"
	action="/matchs?/repondre"
	class="respuesta"
	use:enhance={({ submitter }) => {
		enviando = submitter?.getAttribute('value') ?? '';
		return async ({ update }) => {
			await update();
			enviando = null;
		};
	}}
>
	<input type="hidden" name="partido" value={partido} />
	<Boton
		type="submit"
		name="respuesta"
		value="confirmado"
		disabled={enviando !== null}
		cargando={enviando === 'confirmado'}
	>
		Confirmer
	</Boton>
	<Boton
		type="submit"
		name="respuesta"
		value="rechazado"
		variante="secundario"
		disabled={enviando !== null}
		cargando={enviando === 'rechazado'}
	>
		Refuser
	</Boton>
</form>

<style>
	/* Dos botones lado a lado; en pantallas muy estrechas, uno debajo del otro. */
	.respuesta {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: var(--espacio-2);
	}
</style>
