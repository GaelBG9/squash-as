<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { navigating } from '$app/state';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import PestanasClasificacion from '#lib/componentes/PestanasClasificacion.svelte';
	import { leerFiltroTemporada } from '#lib/clasificacion-torneos.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Mientras carga la temporada pulsada, ya se marca como elegida: respuesta inmediata.
	const temporadaMostrada = $derived(
		navigating.to?.route.id === '/classement/tournois'
			? leerFiltroTemporada(navigating.to.url.searchParams.get('saison'), data.temporada)
			: data.temporada
	);

	/** "2026-2027" → "2026-27": cabe mejor en una pastilla del móvil. */
	function corta(temporada: string): string {
		return `${temporada.slice(0, 5)}${temporada.slice(7)}`;
	}
</script>

<svelte:head>
	<title>{tituloPagina('Classement des tournois')}</title>
</svelte:head>

<PestanasClasificacion actual="torneos" />

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Saison {data.temporada}</p>
	<h1 id="titulo">Classement des tournois</h1>
	<p class="texto-suave">
		Points du tableau principal : vainqueur 100, finaliste 70, demi-finale 50, quart de finale 30,
		premier tour 10. Les matchs d’entraînement et la consolante ne rapportent pas de points.
	</p>
</section>

<!-- Formulario GET, como el filtro por grupo: cada botón añade `?saison=...` a la URL. -->
<form method="GET" class="filtros" aria-label="Choisir la saison">
	{#each data.temporadas as temporada (temporada)}
		<button
			class="filtro"
			name="saison"
			value={temporada}
			aria-pressed={temporadaMostrada === temporada}
			aria-label="Saison {temporada}"
		>
			{corta(temporada)}
		</button>
	{/each}
</form>

{#if !data.clasificacion.ok}
	<p class="aviso" role="alert">{data.clasificacion.error}</p>
{:else if data.clasificacion.datos.length === 0}
	<div class="tarjeta">
		<ListaVacia
			icono="torneos"
			titulo="Pas encore de points"
			texto="Aucun tableau de tournoi n’a encore été généré pour la saison {data.temporada}."
		/>
	</div>
{:else}
	<ol class="lista">
		{#each data.clasificacion.datos as jugador (jugador.id)}
			{@const soyYo = jugador.id === data.idUsuario}
			<li class={['tarjeta', 'puesto', { yo: soyYo }]} aria-current={soyYo ? 'true' : undefined}>
				<span class="numero" aria-label="Position {jugador.puesto}">{jugador.puesto}</span>
				<div class="con-avatar">
					<Avatar nombre={jugador.nombre} destacado={soyYo} />
					<div class="jugador">
						<span class="nombre">
							{jugador.nombre}
							{#if soyYo}<span class="tu">(toi)</span>{/if}
						</span>
						<span class="detalle">
							{jugador.torneos} tournoi{jugador.torneos > 1 ? 's' : ''}
						</span>
					</div>
				</div>
				<span class="puntos">
					<span class="cifra">{jugador.puntos}</span>
					<span class="detalle">pts</span>
				</span>
			</li>
		{/each}
	</ol>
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

	/* Pastillas que pasan a la línea siguiente cuando hay muchas temporadas. */
	.filtros {
		display: flex;
		flex-wrap: wrap;
		gap: var(--espacio-2);
	}

	.filtro {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--altura-toque);
		padding: 0 var(--espacio-3);
		border: 1px solid var(--color-borde);
		border-radius: var(--radio-boton);
		background: var(--color-superficie);
		color: var(--color-texto);
		font: inherit;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s,
			transform 0.1s;
	}

	.filtro:active {
		transform: scale(0.96);
	}

	.filtro[aria-pressed='true'] {
		border-color: var(--color-acento);
		background: var(--color-acento);
		color: var(--color-acento-texto);
	}

	.lista {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.puesto {
		display: grid;
		grid-template-columns: 2.25rem 1fr auto;
		align-items: center;
		gap: var(--espacio-3);
	}

	.puesto.yo {
		box-shadow: inset 4px 0 0 var(--color-punto);
	}

	.numero {
		font-family: var(--fuente-titulo);
		font-size: var(--texto-grande);
		font-weight: 700;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.jugador {
		display: grid;
		min-width: 0;
	}

	.nombre {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.tu {
		font-weight: 400;
		color: var(--color-texto-suave);
	}

	.detalle {
		font-size: var(--texto-pequeno);
	}

	.puntos {
		display: grid;
		justify-items: end;
		font-variant-numeric: tabular-nums;
	}

	.cifra {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--color-acento);
	}
	.con-avatar {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-width: 0;
	}
</style>
