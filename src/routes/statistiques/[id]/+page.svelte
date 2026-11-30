<script lang="ts">
	import Avatar from '#lib/componentes/Avatar.svelte';
	import EstadisticasDetalladas from '#lib/componentes/EstadisticasDetalladas.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import { tituloPagina } from '#lib/sitio.ts';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title
		>{tituloPagina(
			data.jugador.ok ? `${data.jugador.datos.nombre} · Statistiques` : 'Statistiques'
		)}</title
	>
</svelte:head>

<a class="volver" href={resolve('/statistiques')}>‹ Statistiques</a>

{#if !data.jugador.ok}
	<p class="aviso" role="alert">{data.jugador.error}</p>
{:else}
	{@const jugador = data.jugador.datos}
	<section class="bloque" aria-labelledby="titulo">
		<div class="quien">
			<Avatar nombre={jugador.nombre} tamano="grande" />
			<div>
				<p class="etiqueta">Statistiques</p>
				<h1 id="titulo">{jugador.nombre}</h1>
			</div>
		</div>
	</section>

	{#if jugador.estadisticas.partidos === 0}
		<div class="tarjeta">
			<ListaVacia
				icono="estadisticas"
				titulo="Aucun match confirmé"
				texto="Ses statistiques apparaîtront dès son premier match confirmé."
			/>
		</div>
	{:else}
		<EstadisticasDetalladas estadisticas={jugador.estadisticas} evolucion={jugador.evolucion} />
	{/if}
{/if}

<style>
	.volver {
		align-self: start;
		color: var(--color-texto-suave);
		text-decoration: none;
		font-size: var(--texto-pequeno);
		padding: var(--espacio-2) 0;
	}

	.bloque {
		display: grid;
		gap: var(--espacio-2);
	}

	.quien {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-width: 0;
	}

	h1 {
		overflow-wrap: anywhere;
	}
</style>
