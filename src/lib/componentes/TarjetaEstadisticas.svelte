<script lang="ts">
	import { jauges, type Estadisticas } from '#lib/estadisticas.ts';

	// Las tres jauges « gagnés contre perdus » de /statistiques (historia 7): la parte
	// ganada en verde sobre un fondo rojo suave, que es la parte perdida.
	let { estadisticas }: { estadisticas: Estadisticas } = $props();
</script>

<dl class="jauges">
	{#each jauges(estadisticas) as jauge (jauge.etiqueta)}
		<div class="jauge">
			<dt class="etiqueta">{jauge.etiqueta}</dt>
			<dd class="barra" aria-hidden="true">
				<span style:width="{jauge.porcentaje ?? 0}%"></span>
			</dd>
			<dd class="pct">{jauge.porcentaje === null ? '-' : `${jauge.porcentaje} %`}</dd>
			<dd class="detalle">{jauge.detalle}</dd>
		</div>
	{/each}
</dl>

<style>
	.jauges {
		display: grid;
		gap: var(--espacio-3);
		margin: 0;
	}

	.jauge {
		display: grid;
		grid-template-columns: 4.5rem 1fr 3.5rem;
		align-items: center;
		column-gap: var(--espacio-3);
	}

	dd {
		margin: 0;
	}

	.barra {
		height: 10px;
		overflow: hidden;
		border-radius: var(--radio-boton);
		background: var(--color-derrota-suave);
	}

	.barra span {
		display: block;
		height: 100%;
		background: var(--color-victoria);
	}

	.pct {
		text-align: right;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.detalle {
		grid-column: 2 / -1;
		font-size: var(--texto-pequeno);
		color: var(--color-texto-suave);
		font-variant-numeric: tabular-nums;
	}
</style>
