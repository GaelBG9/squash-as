<script lang="ts">
	import { textoGanadosPerdidos, textoPartidos, type Estadisticas } from '#lib/estadisticas.ts';

	// Las mismas tres líneas en Accueil y en /statistiques (historia 7).
	let { estadisticas }: { estadisticas: Estadisticas } = $props();
</script>

<dl class="datos">
	<div>
		<dt class="etiqueta">
			{estadisticas.partidos} match{estadisticas.partidos > 1 ? 's' : ''}
		</dt>
		<dd>{textoPartidos(estadisticas)}</dd>
	</div>
	<div>
		<dt class="etiqueta">Jeux</dt>
		<dd>{textoGanadosPerdidos(estadisticas.juegosGanados, estadisticas.juegosPerdidos)}</dd>
	</div>
	<div>
		<dt class="etiqueta">Points</dt>
		<dd>{textoGanadosPerdidos(estadisticas.puntosGanados, estadisticas.puntosPerdidos)}</dd>
	</div>
</dl>

<style>
	.datos {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
	}

	.datos div {
		display: grid;
		gap: var(--espacio-1);
	}

	dd {
		margin: 0;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
</style>
