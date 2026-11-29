<script lang="ts">
	import Avatar from '#lib/componentes/Avatar.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import TarjetaEstadisticas from '#lib/componentes/TarjetaEstadisticas.svelte';
	import { resolve } from '$app/paths';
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
	<div class="tarjeta">
		<ListaVacia
			icono="estadisticas"
			titulo="Aucun match confirmé"
			texto="Les statistiques apparaîtront dès que le premier match sera confirmé."
		>
			<a class="boton-enlace" href={resolve('/matchs/nouveau')}>Enregistrer un match</a>
		</ListaVacia>
	</div>
{:else}
	<ul class="lista">
		{#each data.jugadores.datos as jugador (jugador.id)}
			{@const soyYo = jugador.id === data.idUsuario}
			<li class={['tarjeta', 'jugador', { yo: soyYo }]} aria-current={soyYo ? 'true' : undefined}>
				<div class="quien">
					<Avatar nombre={jugador.nombre} destacado={soyYo} />
					<h2 class="nombre">
						{jugador.nombre}
						{#if soyYo}<span class="tu">(toi)</span>{/if}
					</h2>
				</div>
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
		gap: var(--espacio-3);
	}

	.quien {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-width: 0;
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
