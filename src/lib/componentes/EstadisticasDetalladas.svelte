<script lang="ts">
	import TarjetaEstadisticas from './TarjetaEstadisticas.svelte';
	import TarjetaEvolucion from './TarjetaEvolucion.svelte';
	import type { Estadisticas } from '#lib/estadisticas.ts';
	import type { Evolucion } from '#lib/evolucion.ts';
	import type { Resultado } from '#lib/resultado.ts';

	// Vista detallada de un jugador (2.12): la tuya en /statistiques y la de cualquier
	// jugador en /statistiques/[id]. Las gráficas y, debajo, las jauges de siempre.
	type Props = { estadisticas: Estadisticas; evolucion: Resultado<Evolucion> };

	let { estadisticas, evolucion }: Props = $props();
</script>

<div class="detalle">
	{#if !evolucion.ok}
		<p class="aviso" role="alert">{evolucion.error}</p>
	{:else}
		<TarjetaEvolucion
			titulo="Rating"
			tipo="rating"
			alto={88}
			puntos={evolucion.datos.rating}
			vacio="Pas encore de match confirmé."
		/>
		<div class="dos">
			<TarjetaEvolucion
				titulo="Classement niveau"
				tipo="puesto"
				alto={48}
				puntos={evolucion.datos.nivel}
				vacio="Pas encore classé."
			/>
			<TarjetaEvolucion
				titulo="Classement tournois"
				tipo="puesto"
				alto={48}
				puntos={evolucion.datos.torneos}
				vacio="Aucun tournoi cette saison."
			/>
		</div>
		<TarjetaEvolucion
			titulo="% de victoires"
			tipo="porcentaje"
			alto={48}
			puntos={evolucion.datos.porcentaje}
			vacio="Pas encore de match confirmé."
		/>
	{/if}
	<div class="tarjeta">
		<TarjetaEstadisticas {estadisticas} />
	</div>
</div>

<style>
	.detalle {
		display: grid;
		gap: var(--espacio-2);
	}

	.dos {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--espacio-2);
	}
</style>
