<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { resolve } from '$app/paths';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import { fechaCorta } from '#lib/partidos.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{tituloPagina('Tournois')}</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Tournois</p>
	<h1 id="titulo">Tournois</h1>
</section>

{#if data.recienBorrado}
	<p class="confirmacion" role="status">Tournoi supprimé.</p>
{/if}

{#if data.esAdmin}
	<a class="boton-enlace" href={resolve('/tournois/nouveau')}>Créer un tournoi</a>
{/if}

{#if !data.torneos.ok}
	<p class="aviso" role="alert">{data.torneos.error}</p>
{:else if data.torneos.datos.length === 0}
	<div class="tarjeta">
		<ListaVacia
			icono="torneos"
			titulo="Aucun tournoi pour l’instant"
			texto={data.esAdmin
				? 'Crée le premier tournoi avec le bouton ci-dessus.'
				: 'Les tournois du club apparaîtront ici dès qu’ils seront créés.'}
		/>
	</div>
{:else}
	<ul class="lista">
		{#each data.torneos.datos as torneo (torneo.id)}
			<li>
				<a class="tarjeta torneo" href={resolve('/tournois/[id]', { id: String(torneo.id) })}>
					<span class="nombre">{torneo.nombre}</span>
					<span class="detalle">{fechaCorta(torneo.fecha)} · saison {torneo.temporada}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.confirmacion {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	.bloque {
		display: grid;
		gap: var(--espacio-2);
	}

	.detalle {
		color: var(--color-texto-suave);
	}

	.lista {
		display: grid;
		gap: var(--espacio-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.torneo {
		display: grid;
		gap: var(--espacio-1);
		color: inherit;
		text-decoration: none;
	}

	.nombre {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.detalle {
		font-size: var(--texto-pequeno);
	}
</style>
