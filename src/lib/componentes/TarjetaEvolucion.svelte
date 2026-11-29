<script lang="ts">
	import Grafica from './Grafica.svelte';
	import type { Punto } from '#lib/evolucion.ts';
	import { conSigno, puestoTexto } from '#lib/grafica.ts';
	import { variacion } from '#lib/evolucion.ts';

	// Una tarjeta de evolución (2.12): el valor de hoy en grande, cuánto ha cambiado
	// desde el primer punto y la gráfica.
	type Props = {
		titulo: string;
		puntos: readonly Punto[];
		tipo: 'rating' | 'puesto' | 'porcentaje';
		alto?: number;
		/** Texto si todavía no hay ningún punto. */
		vacio: string;
	};

	let { titulo, puntos, tipo, alto = 72, vacio }: Props = $props();

	const actual = $derived(puntos.at(-1)?.valor ?? null);
	const cambio = $derived(variacion(puntos));
	// En un puesto, bajar de número es subir en la clasificación.
	const mejora = $derived(cambio === null ? 0 : tipo === 'puesto' ? -cambio : cambio);

	function formato(valor: number): string {
		if (tipo === 'puesto') return puestoTexto(valor);
		if (tipo === 'porcentaje') return `${valor} %`;
		return String(valor);
	}

	/**
	 * "+155" o "3 places": cuánto ha cambiado desde el primer punto. En el % no se
	 * muestra: tras el primer partido siempre es 0 o 100 %, y comparar con eso engaña.
	 */
	const textoCambio = $derived.by(() => {
		if (cambio === null || cambio === 0 || tipo === 'porcentaje') return null;
		if (tipo === 'puesto') {
			const n = Math.abs(cambio);
			return `${n} place${n > 1 ? 's' : ''}`;
		}
		return conSigno(cambio);
	});

	const descripcion = $derived(
		actual === null
			? vacio
			: `${titulo} : ${formato(actual)} aujourd’hui` +
					(puntos.length > 1 ? `, ${formato(puntos[0].valor)} au début.` : '.')
	);
</script>

<section class="tarjeta evolucion">
	<header class="cabeza">
		<h3 class="etiqueta">{titulo}</h3>
		{#if textoCambio}
			<span class={['cambio', mejora > 0 ? 'sube' : 'baja']}>
				<span aria-hidden="true">{mejora > 0 ? '▲' : '▼'}</span>
				<span class="solo-lector">{mejora > 0 ? 'en hausse de' : 'en baisse de'}</span>
				{textoCambio}
			</span>
		{/if}
	</header>
	{#if actual === null}
		<p class="vacio">{vacio}</p>
	{:else}
		<p class="valor">{formato(actual)}</p>
		<Grafica
			{puntos}
			{descripcion}
			{alto}
			invertido={tipo === 'puesto'}
			suave={tipo !== 'puesto'}
			escala={tipo === 'porcentaje' ? [0, 100] : undefined}
		/>
	{/if}
</section>

<style>
	.evolucion {
		display: grid;
		gap: var(--espacio-2);
		align-content: start;
		min-width: 0;
	}

	.cabeza {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--espacio-2);
	}

	h3.etiqueta {
		font-family: var(--fuente-texto);
		font-size: var(--texto-pequeno);
		font-weight: 400;
		line-height: 1.5;
	}

	.cambio {
		font-size: var(--texto-pequeno);
		font-weight: 600;
		white-space: nowrap;
	}

	.sube {
		color: var(--color-victoria);
	}

	.baja {
		color: var(--color-derrota);
	}

	.valor {
		font-family: var(--fuente-titulo);
		font-size: var(--texto-titulo);
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.vacio {
		font-size: var(--texto-pequeno);
		color: var(--color-texto-suave);
	}
</style>
