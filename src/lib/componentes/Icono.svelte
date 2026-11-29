<script lang="ts">
	import { ICONOS, type NombreIcono } from '#lib/iconos.ts';

	type Props = {
		nombre: NombreIcono;
		/** Tamaño en píxeles (ancho = alto). */
		tamano?: number;
	};

	let { nombre, tamano = 20 }: Props = $props();
</script>

<!-- Decorativo: el texto de al lado ya dice lo que es, así que el lector de pantalla lo salta. -->
<svg class="icono" viewBox="0 0 24 24" width={tamano} height={tamano} aria-hidden="true">
	{#each ICONOS[nombre] as trazo, i (i)}
		<path d={trazo} />
	{/each}
</svg>

<style>
	.icono {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
