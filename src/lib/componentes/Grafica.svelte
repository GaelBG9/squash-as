<script lang="ts">
	import type { Punto } from '#lib/evolucion.ts';
	import { fechaEje, trazado } from '#lib/grafica.ts';

	// Gráfica de línea en SVG, sin librería (2.12). El SVG se estira al ancho de la
	// tarjeta (`preserveAspectRatio="none"`); la línea mantiene su grosor gracias a
	// `vector-effect`, y el punto final es un `span` encima para que no se deforme.
	type Props = {
		puntos: readonly Punto[];
		/** Texto para lectores de pantalla: la gráfica en sí es solo un dibujo. */
		descripcion: string;
		/** Alto en px. */
		alto?: number;
		/** Puestos: el 1.º arriba. */
		invertido?: boolean;
		suave?: boolean;
		/** Escala fija [mínimo, máximo] (el % de 0 a 100). */
		escala?: readonly [number, number];
		/** Versión pequeña (lista de jugadores): sin fechas ni texto de espera. */
		mini?: boolean;
	};

	let {
		puntos,
		descripcion,
		alto = 72,
		invertido = false,
		suave = true,
		escala,
		mini = false
	}: Props = $props();

	const ANCHO = 300;
	const t = $derived(
		trazado(
			puntos.map((p) => p.valor),
			{ ancho: ANCHO, alto, invertido, suave, escala, margen: mini ? 3 : 8 }
		)
	);
</script>

{#if t}
	<figure class={['grafica', { mini }]} role="img" aria-label={descripcion}>
		<div class="lienzo" style:height="{alto}px">
			<svg viewBox="0 0 {ANCHO} {alto}" preserveAspectRatio="none" aria-hidden="true">
				<path class="area" d={t.area} />
				<path class="linea" d={t.linea} />
			</svg>
			<span class="ultimo" style:left="{t.ultimo.x}%" style:top="{t.ultimo.y}%"></span>
		</div>
		{#if !mini}
			<figcaption class="fechas" aria-hidden="true">
				<span>{fechaEje(puntos[0].fecha)}</span>
				<span>{fechaEje(puntos[puntos.length - 1].fecha)}</span>
			</figcaption>
		{/if}
	</figure>
{:else if !mini}
	<p class="espera">La courbe apparaîtra après le 2<sup>e</sup> point.</p>
{/if}

<style>
	.grafica {
		display: grid;
		gap: var(--espacio-1);
		margin: 0;
	}

	.lienzo {
		position: relative;
		border-bottom: 1px solid var(--color-borde);
	}

	.mini .lienzo {
		border-bottom: none;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.area {
		fill: var(--color-acento);
		opacity: 0.14;
	}

	.linea {
		fill: none;
		stroke: var(--color-acento);
		stroke-width: 2.25;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.mini .linea {
		stroke-width: 1.75;
	}

	/* El último partido: un punto amarillo, como la pelota. */
	.ultimo {
		position: absolute;
		width: 11px;
		height: 11px;
		border: 2px solid var(--color-superficie);
		border-radius: 50%;
		background: var(--color-punto);
		transform: translate(-50%, -50%);
	}

	.mini .ultimo {
		width: 7px;
		height: 7px;
		border-width: 1px;
	}

	.fechas {
		display: flex;
		justify-content: space-between;
		font-size: var(--texto-pequeno);
		color: var(--color-texto-suave);
	}

	.espera {
		font-size: var(--texto-pequeno);
		color: var(--color-texto-suave);
	}
</style>
