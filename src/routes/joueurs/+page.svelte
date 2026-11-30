<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { enhance } from '$app/forms';
	import { fly } from 'svelte/transition';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import Boton from '#lib/componentes/Boton.svelte';
	import { separarCuentas, type Cuenta } from '#lib/cuentas.ts';
	import { duracion } from '#lib/movimiento.ts';
	import { textoGrupo } from '#lib/perfil.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Id de la cuenta que se está cambiando (desactiva los botones mientras tanto).
	let enCurso = $state<string | null>(null);

	const cuentas = $derived(data.cuentas.ok ? separarCuentas(data.cuentas.datos) : null);

	function confirmar(evento: SubmitEvent, c: Cuenta) {
		// El botón pulsado dice qué acción es: `formaction="?/supprimer"`...
		const accion = (evento.submitter as HTMLButtonElement | null)?.formAction ?? '';
		let aviso: string | null = null;
		if (accion.endsWith('?/supprimer')) {
			aviso =
				`Supprimer définitivement le compte de ${c.nombre} ? Son e-mail est effacé ; ` +
				's’il a joué des matchs, ils restent au nom de « Joueur supprimé ». ' +
				'Impossible de revenir en arrière.';
		} else if (accion.endsWith('?/desactiver')) {
			aviso =
				`Désactiver le compte de ${c.nombre} ? Il ne pourra plus se connecter et ` +
				'disparaîtra des classements. Tu pourras le réactiver.';
		}
		if (aviso !== null && !confirm(aviso)) evento.preventDefault();
	}
</script>

<svelte:head>
	<title>{tituloPagina('Joueurs')}</title>
</svelte:head>

{#snippet tarjeta(c: Cuenta)}
	<li class="tarjeta cuenta" class:inactiva={!c.activo}>
		<div class="identidad">
			<Avatar nombre={c.nombre} />
			<div>
				<p class="nombre">{c.nombre}</p>
				<p class="detalle">
					{c.grupo === null ? 'Sans groupe' : textoGrupo(c.grupo)}
					{#if c.rol === 'admin'}· Administrateur{/if}
				</p>
				{#if c.email}<p class="detalle email">{c.email}</p>{/if}
			</div>
		</div>
		{#if form && 'error' in form && form.jugador === c.id}
			<p class="aviso" role="alert">{form.error}</p>
		{/if}
		{#if c.id === data.idUsuario}
			<p class="detalle">C’est ton compte : tu ne peux pas le désactiver.</p>
		{:else}
			<form
				method="POST"
				class="acciones"
				onsubmit={(evento) => confirmar(evento, c)}
				use:enhance={() => {
					enCurso = c.id;
					return async ({ update }) => {
						await update();
						enCurso = null;
					};
				}}
			>
				<input type="hidden" name="jugador" value={c.id} />
				<input type="hidden" name="nombre" value={c.nombre} />
				{#if c.activo}
					<Boton
						type="submit"
						variante="secundario"
						formaction="?/desactiver"
						cargando={enCurso === c.id}
						disabled={enCurso !== null}
					>
						Désactiver
					</Boton>
				{:else}
					<Boton
						type="submit"
						variante="secundario"
						formaction="?/reactiver"
						cargando={enCurso === c.id}
						disabled={enCurso !== null}
					>
						Réactiver
					</Boton>
				{/if}
				<Boton
					type="submit"
					variante="secundario"
					formaction="?/supprimer"
					disabled={enCurso !== null}
				>
					Supprimer
				</Boton>
			</form>
		{/if}
	</li>
{/snippet}

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Administration</p>
	<h1 id="titulo">Joueurs</h1>
	<p class="texto-suave">
		Un compte désactivé ne peut plus se connecter et n’apparaît plus dans les classements ni dans
		les listes ; ses matchs passés continuent de compter. Supprimer un compte efface son e-mail pour
		toujours.
	</p>
</section>

{#if form && 'hecho' in form}
	<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
		{form.hecho}
	</p>
{:else if form && 'error' in form && form.jugador === null}
	<p class="aviso" role="alert">{form.error}</p>
{/if}

{#if !data.cuentas.ok}
	<p class="aviso" role="alert">{data.cuentas.error}</p>
{:else if cuentas}
	<section class="bloque" aria-labelledby="titulo-activas">
		<h2 id="titulo-activas" class="etiqueta">Actifs · {cuentas.activas.length}</h2>
		<ul class="lista">
			{#each cuentas.activas as c (c.id)}
				{@render tarjeta(c)}
			{/each}
		</ul>
	</section>

	{#if cuentas.desactivadas.length > 0}
		<section class="bloque" aria-labelledby="titulo-desactivadas">
			<h2 id="titulo-desactivadas" class="etiqueta">
				Désactivés · {cuentas.desactivadas.length}
			</h2>
			<ul class="lista">
				{#each cuentas.desactivadas as c (c.id)}
					{@render tarjeta(c)}
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<style>
	.bloque {
		display: grid;
		gap: var(--espacio-4);
	}

	.texto-suave,
	.detalle {
		color: var(--color-texto-suave);
	}

	.confirmacion {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	.lista {
		display: grid;
		gap: var(--espacio-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cuenta {
		display: grid;
		gap: var(--espacio-3);
	}

	.cuenta p {
		margin: 0;
	}

	.inactiva .nombre {
		color: var(--color-texto-suave);
	}

	.identidad {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-width: 0;
	}

	.nombre {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.detalle {
		font-size: var(--texto-pequeno);
	}

	.email {
		overflow-wrap: anywhere;
	}

	.acciones {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--espacio-2);
	}
</style>
