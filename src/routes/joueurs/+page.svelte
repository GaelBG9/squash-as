<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { enhance } from '$app/forms';
	import { fly } from 'svelte/transition';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import Boton from '#lib/componentes/Boton.svelte';
	import Seleccion from '#lib/componentes/Seleccion.svelte';
	import {
		OPCIONES_GRUPO,
		OPCIONES_ROL,
		separarCuentas,
		valorGrupo,
		type Cuenta
	} from '#lib/cuentas.ts';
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

	function confirmarRol(evento: SubmitEvent, c: Cuenta) {
		const formulario = evento.currentTarget as HTMLFormElement;
		const rol = new FormData(formulario).get('rol');
		if (rol === 'admin' && c.rol !== 'admin') {
			const aviso =
				`Faire de ${c.nombre} un administrateur ? Ce compte pourra gérer les joueurs, ` +
				'les tournois et annuler des matchs, comme toi.';
			if (!confirm(aviso)) evento.preventDefault();
		}
	}

	/** Mientras se envía un formulario de una cuenta, los demás esperan. */
	function enviando(id: string) {
		return () => {
			enCurso = id;
			return async ({ update }: { update: () => Promise<void> }) => {
				await update();
				enCurso = null;
			};
		};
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
		<form
			method="POST"
			action="?/modifier"
			class="grupo-rol"
			onsubmit={(evento) => confirmarRol(evento, c)}
			use:enhance={enviando(c.id)}
		>
			<input type="hidden" name="jugador" value={c.id} />
			<input type="hidden" name="nombre" value={c.nombre} />
			<Seleccion
				etiqueta="Groupe"
				id={`grupo-${c.id}`}
				name="grupo"
				opciones={OPCIONES_GRUPO}
				value={valorGrupo(c.grupo)}
				disabled={enCurso !== null}
			/>
			{#if c.id === data.idUsuario}
				<!-- Una lista desactivada no se envía: el rol va aparte, y no cambia. -->
				<input type="hidden" name="rol" value={c.rol} />
				<Seleccion
					etiqueta="Rôle"
					id={`rol-${c.id}`}
					opciones={OPCIONES_ROL}
					value={c.rol}
					disabled
				/>
			{:else}
				<Seleccion
					etiqueta="Rôle"
					id={`rol-${c.id}`}
					name="rol"
					opciones={OPCIONES_ROL}
					value={c.rol}
					disabled={enCurso !== null}
				/>
			{/if}
			<div class="guardar">
				<Boton
					type="submit"
					variante="secundario"
					cargando={enCurso === c.id}
					disabled={enCurso !== null}
				>
					Enregistrer
				</Boton>
			</div>
		</form>
		{#if c.id === data.idUsuario}
			<p class="detalle">
				C’est ton compte : tu ne peux ni le désactiver ni retirer ton rôle d’administrateur.
			</p>
		{:else}
			<form
				method="POST"
				class="acciones"
				onsubmit={(evento) => confirmar(evento, c)}
				use:enhance={enviando(c.id)}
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
		Seul un administrateur attribue le groupe et le rôle. Un compte désactivé ne peut plus se
		connecter et n’apparaît plus dans les classements ni dans les listes ; ses matchs passés
		continuent de compter. Supprimer un compte efface son e-mail pour toujours.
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

	.grupo-rol {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--espacio-2) var(--espacio-3);
	}

	.guardar {
		grid-column: 1 / -1;
	}

	.acciones {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--espacio-2);
	}
</style>
