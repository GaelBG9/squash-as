<script lang="ts">
	import TarjetaEstadisticas from '#lib/componentes/TarjetaEstadisticas.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Statistiques · Squash AS</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Matchs confirmés</p>
	<h1 id="titulo">Statistiques</h1>
	<p class="texto-suave">
		Entraînements et tournois. Les matchs en attente ou refusés ne comptent pas ; un match nul
		compte comme un match joué.
	</p>
</section>

{#if !data.jugadores.ok}
	<p class="aviso" role="alert">{data.jugadores.error}</p>
{:else if data.jugadores.datos.length === 0}
	<p class="texto-suave">Aucun match confirmé pour l’instant.</p>
{:else}
	<ul class="lista">
		{#each data.jugadores.datos as jugador (jugador.id)}
			{@const soyYo = jugador.id === data.idUsuario}
			<li class={['tarjeta', 'jugador', { yo: soyYo }]} aria-current={soyYo ? 'true' : undefined}>
				<h2 class="nombre">
					{jugador.nombre}
					{#if soyYo}<span class="tu">(toi)</span>{/if}
				</h2>
				<TarjetaEstadisticas estadisticas={jugador.estadisticas} />
			</li>
		{/each}
	</ul>
{/if}

<style>
	.bloque {
		display: grid;
		gap: var(--espacio-2);
	}

	.texto-suave,
	.tu {
		color: var(--color-texto-suave);
	}

	.lista {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.jugador {
		display: grid;
		gap: var(--espacio-2);
	}

	.jugador.yo {
		box-shadow: inset 4px 0 0 var(--color-punto);
	}

	.nombre {
		margin: 0;
		font-size: var(--texto-normal);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.tu {
		font-weight: 400;
	}
</style>
