<script lang="ts">
	import {
		porcentaje,
		repartoResultados,
		textoPartidos,
		type Estadisticas
	} from '#lib/estadisticas.ts';

	// Resumen de Accueil: % de victorias en grande y una barra victorias / nuls / défaites.
	let { estadisticas }: { estadisticas: Estadisticas } = $props();

	const reparto = $derived(repartoResultados(estadisticas));
	const pct = $derived(porcentaje(estadisticas.victorias, estadisticas.partidos));
</script>

<div class="resumen">
	<p class="cifra">
		<span class="grande">{pct ?? 0} %</span>
		<span class="suave">
			de victoires · {estadisticas.partidos} match{estadisticas.partidos > 1 ? 's' : ''}
		</span>
	</p>
	<!-- La barra es solo un dibujo: el lector de pantalla lee el balance en texto. -->
	<div class="barra" role="img" aria-label={textoPartidos(estadisticas)}>
		<span class="victoria" style:width="{reparto.victorias}%"></span>
		<span class="empate" style:width="{reparto.empates}%"></span>
		<span class="derrota" style:width="{reparto.derrotas}%"></span>
	</div>
	<p class="leyenda" aria-hidden="true">
		<span class="texto-victoria">{estadisticas.victorias} V</span>
		{#if estadisticas.empates > 0}<span class="suave">{estadisticas.empates} N</span>{/if}
		<span class="texto-derrota">{estadisticas.derrotas} D</span>
	</p>
</div>

<style>
	.resumen {
		display: grid;
		gap: var(--espacio-2);
	}

	.cifra {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--espacio-2);
	}

	.grande {
		font-family: var(--fuente-titulo);
		font-size: 2.4rem;
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.suave {
		color: var(--color-texto-suave);
	}

	.barra {
		display: flex;
		height: 12px;
		overflow: hidden;
		border-radius: var(--radio-boton);
		background: var(--color-borde);
	}

	.victoria {
		background: var(--color-victoria);
	}

	.empate {
		background: var(--color-empate);
	}

	.derrota {
		background: var(--color-derrota);
	}

	.leyenda {
		display: flex;
		justify-content: space-between;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.texto-victoria {
		color: var(--color-victoria);
	}

	.texto-derrota {
		color: var(--color-derrota);
	}
</style>
