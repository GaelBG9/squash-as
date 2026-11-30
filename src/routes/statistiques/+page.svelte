<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import EstadisticasDetalladas from '#lib/componentes/EstadisticasDetalladas.svelte';
	import Grafica from '#lib/componentes/Grafica.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import { porcentaje } from '#lib/estadisticas.ts';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{tituloPagina('Statistiques')}</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Matchs confirmés</p>
	<h1 id="titulo">Statistiques</h1>
	<p class="texto-suave">Entraînements et tournois.</p>
</section>

{#if !data.jugadores.ok}
	<p class="aviso" role="alert">{data.jugadores.error}</p>
{:else if !data.yo && data.jugadores.datos.length === 0}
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
	<section class="seccion" aria-labelledby="mias">
		<h2 id="mias">Mes statistiques</h2>
		{#if data.yo}
			<EstadisticasDetalladas estadisticas={data.yo.estadisticas} evolucion={data.yo.evolucion} />
		{:else}
			<div class="tarjeta">
				<ListaVacia
					icono="estadisticas"
					titulo="Pas encore de match confirmé"
					texto="Tes courbes apparaîtront dès ton premier match confirmé."
				>
					<a class="boton-enlace" href={resolve('/matchs/nouveau')}>Enregistrer un match</a>
				</ListaVacia>
			</div>
		{/if}
	</section>

	{#if data.jugadores.datos.length > 0}
		<section class="seccion" aria-labelledby="otros">
			<h2 id="otros">Les autres joueurs</h2>
			<ul class="lista">
				{#each data.jugadores.datos as jugador (jugador.id)}
					{@const e = jugador.estadisticas}
					<li>
						<a class="tarjeta fila" href={resolve('/statistiques/[id]', { id: jugador.id })}>
							<Avatar nombre={jugador.nombre} />
							<span class="nombre">{jugador.nombre}</span>
							<span class="curva">
								<Grafica
									puntos={jugador.curva}
									descripcion="Évolution du rating de {jugador.nombre}"
									alto={24}
									mini
								/>
							</span>
							<span class="pct">
								{porcentaje(e.victorias, e.partidos) ?? 0} %
								<span class="solo-lector">de victoires sur {e.partidos} matchs</span>
							</span>
							<span class="flecha" aria-hidden="true">›</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<style>
	.bloque,
	.seccion {
		display: grid;
		gap: var(--espacio-2);
	}

	.seccion h2 {
		font-size: var(--texto-grande);
	}

	.texto-suave {
		color: var(--color-texto-suave);
	}

	.lista {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.fila {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-height: var(--altura-toque);
		padding: var(--espacio-3) var(--espacio-4);
		text-decoration: none;
	}

	.nombre {
		flex: 1;
		min-width: 0;
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.curva {
		flex: none;
		width: 72px;
	}

	.pct {
		flex: none;
		min-width: 3.2rem;
		text-align: right;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.flecha {
		color: var(--color-texto-suave);
		font-size: 1.4rem;
		line-height: 1;
	}
</style>
