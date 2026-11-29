<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { NombreIcono } from '#lib/iconos.ts';
	import Icono from './Icono.svelte';

	type Props = {
		titulo: string;
		/** Qué pasa y cuándo dejará de estar vacía. */
		texto: string;
		icono?: NombreIcono;
		/** Acción opcional, p. ej. un enlace « Enregistrer un match ». */
		children?: Snippet;
	};

	let { titulo, texto, icono = 'pelota', children }: Props = $props();
</script>

<div class="vacia">
	<span class="dibujo"><Icono nombre={icono} tamano={28} /></span>
	<p class="titulo">{titulo}</p>
	<p class="texto">{texto}</p>
	{#if children}{@render children()}{/if}
</div>

<style>
	.vacia {
		display: grid;
		justify-items: center;
		gap: var(--espacio-1);
		padding: var(--espacio-3) var(--espacio-2);
		text-align: center;
	}

	.dibujo {
		color: var(--color-texto-suave);
		margin-bottom: var(--espacio-1);
	}

	.titulo {
		font-weight: 600;
	}

	.texto {
		max-width: 34ch;
		color: var(--color-texto-suave);
	}

	.vacia :global(a) {
		margin-top: var(--espacio-2);
	}
</style>
