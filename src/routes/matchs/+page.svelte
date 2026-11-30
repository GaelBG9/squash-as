<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import RespuestaPartido from '#lib/componentes/RespuestaPartido.svelte';
	import { duracion } from '#lib/movimiento.ts';
	import { esAdmin } from '#lib/perfil.ts';
	import { fly } from 'svelte/transition';
	import {
		diaEnFrancia,
		fechaCorta,
		textoEstado,
		textoFormato,
		textoMarcador,
		textoResultado,
		type MiPartido
	} from '#lib/partidos.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Los partidos que esperan mi respuesta van arriba, aparte, para que no se pierdan.
	const porResponder = $derived(
		data.partidos.ok ? data.partidos.datos.filter((p) => p.puedoResponder) : []
	);
	const resto = $derived(
		data.partidos.ok ? data.partidos.datos.filter((p) => !p.puedoResponder) : []
	);
</script>

{#snippet tarjeta(partido: MiPartido)}
	<li class="tarjeta partido">
		<div class="linea">
			<span class="quien">
				<Avatar nombre={partido.rival} />
				<span class="rival">contre {partido.rival}</span>
			</span>
			<span class={['estado', partido.estado]}>
				{textoEstado(partido.estado, partido.validadoAutomaticamente)}
			</span>
		</div>
		<p class="marcador">
			<span class={['resultado', partido.resultado]}>{textoResultado(partido.resultado)}</span>
			{textoMarcador(partido.juegos)}
		</p>
		<p class="detalle">
			{fechaCorta(partido.fecha)} · {textoFormato(partido.formato)}
			{#if partido.arbitrado}· arbitré{:else if !partido.registradoPorMi}· enregistré par
				{partido.rival}{/if}
		</p>
		{#if partido.validacionAutomaticaEl}
			<!-- R8: sin respuesta en 15 días, el partido se confirma solo. -->
			<p class="detalle">
				{partido.puedoResponder ? 'Sans réponse de ta part' : 'Sans réponse de ton adversaire'}, il
				sera confirmé automatiquement le {diaEnFrancia(partido.validacionAutomaticaEl)}.
			</p>
		{/if}
		{#if partido.puedoResponder}
			<RespuestaPartido partido={partido.id} />
		{/if}
	</li>
{/snippet}

<svelte:head>
	<title>{tituloPagina('Mes matchs')}</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Matchs</p>
	<h1 id="titulo">Mes matchs</h1>
</section>

{#if data.recienRegistrado}
	<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
		Match enregistré. Il attend la confirmation de ton adversaire.
	</p>
{/if}

<a class="boton-enlace" href={resolve('/matchs/nouveau')}>Enregistrer un match</a>
{#if esAdmin(data.perfil)}
	<!-- Solo el admin: todos los partidos confirmados, para anular uno (tarea 2.9). -->
	<a class="enlace-admin" href={resolve('/matchs/tous')}>Tous les matchs (annuler un match)</a>
{/if}

{#if form && 'respondido' in form}
	<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
		{form.respondido === 'confirmado'
			? 'Match confirmé.'
			: 'Match refusé. Il ne compte pas dans les classements.'}
	</p>
{:else if form && 'error' in form && form.partido === null}
	<p class="aviso" role="alert">{form.error}</p>
{/if}

{#if !data.partidos.ok}
	<p class="aviso" role="alert">{data.partidos.error}</p>
{:else if data.partidos.datos.length === 0}
	<div class="tarjeta">
		<ListaVacia
			icono="partidos"
			titulo="Aucun match pour l’instant"
			texto="Enregistre ton premier match avec le bouton ci-dessus : ton adversaire le confirmera."
		/>
	</div>
{:else}
	{#if porResponder.length > 0}
		<section class="bloque" aria-labelledby="titulo-responder">
			<h2 id="titulo-responder">À confirmer ({porResponder.length})</h2>
			<p class="texto-suave">
				Vérifie le score : si tu confirmes, le match compte pour le classement.
			</p>
			<ul class="lista">
				{#each porResponder as partido (partido.id)}
					{@render tarjeta(partido)}
				{/each}
			</ul>
		</section>
	{/if}
	{#if resto.length > 0}
		{#if porResponder.length > 0}<h2>Mes autres matchs</h2>{/if}
		<ul class="lista">
			{#each resto as partido (partido.id)}
				{@render tarjeta(partido)}
			{/each}
		</ul>
	{/if}
{/if}

<style>
	.bloque {
		display: grid;
		gap: var(--espacio-2);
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

	.enlace-admin {
		justify-self: center;
		display: flex;
		align-items: center;
		min-height: var(--altura-toque);
	}

	.lista {
		display: grid;
		gap: var(--espacio-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.partido {
		display: grid;
		gap: var(--espacio-2);
	}

	.linea {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--espacio-2);
	}

	.rival {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.estado {
		padding: var(--espacio-1) var(--espacio-3);
		border-radius: var(--radio-boton);
		font-size: var(--texto-pequeno);
		font-weight: 600;
		background: var(--color-acento-suave);
	}

	.estado.rechazado,
	.estado.anulado {
		background: var(--color-superficie);
		color: var(--color-texto-suave);
		box-shadow: inset 0 0 0 1px var(--color-borde);
	}

	.estado.pendiente {
		background: var(--color-punto);
		color: var(--color-punto-texto);
	}

	.marcador {
		font-size: 1.15rem;
		font-variant-numeric: tabular-nums;
	}

	.resultado {
		font-weight: 700;
		margin-right: var(--espacio-2);
	}

	.resultado.victoria {
		color: var(--color-victoria);
	}

	.resultado.derrota {
		color: var(--color-derrota);
	}

	.quien {
		display: flex;
		align-items: center;
		gap: var(--espacio-2);
		min-width: 0;
	}

	.detalle {
		font-size: var(--texto-pequeno);
	}
</style>
