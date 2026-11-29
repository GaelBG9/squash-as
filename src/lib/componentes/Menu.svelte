<script lang="ts">
	import { resolve } from '$app/paths';
	import { entradasMenu, esRutaActual } from '#lib/navegacion.ts';
	import Boton from './Boton.svelte';
	import Icono from './Icono.svelte';

	type Props = {
		id?: string;
		rutaActual: string;
		/** Si hay sesión, el menú incluye "Se déconnecter". */
		conectado: boolean;
		/**
		 * `vertical`: el menú desplegable del móvil.
		 * `horizontal`: dentro de la barra verde, en pantallas grandes.
		 */
		disposicion?: 'vertical' | 'horizontal';
	};

	let { id, rutaActual, conectado, disposicion = 'vertical' }: Props = $props();
</script>

<nav {id} class={['menu', disposicion]} aria-label="Menu principal">
	<ul>
		{#each entradasMenu(conectado) as entrada (entrada.ruta)}
			<li>
				<a
					href={resolve(entrada.ruta)}
					aria-current={esRutaActual(entrada.ruta, rutaActual) ? 'page' : undefined}
				>
					<Icono nombre={entrada.icono} />
					{entrada.texto}
				</a>
			</li>
		{/each}
	</ul>
	{#if conectado}
		<form method="POST" action="/auth/logout">
			{#if disposicion === 'horizontal'}
				<button class="salir" type="submit" title="Se déconnecter">
					<Icono nombre="salir" />
					<span class="solo-lector">Se déconnecter</span>
				</button>
			{:else}
				<Boton type="submit" variante="secundario">Se déconnecter</Boton>
			{/if}
		</form>
	{/if}
</nav>

<style>
	ul {
		display: grid;
		gap: var(--espacio-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-height: var(--altura-toque);
		padding: 0 var(--espacio-3);
		border-radius: var(--radio-campo);
		text-decoration: none;
		font-weight: 500;
	}

	a[aria-current='page'] {
		font-weight: 600;
	}

	/* Móvil: lista bajo la barra verde. */
	.vertical {
		display: grid;
		gap: var(--espacio-3);
		padding: var(--espacio-2) var(--espacio-4) var(--espacio-4);
		background: var(--color-superficie);
		border-bottom: 1px solid var(--color-borde);
	}

	.vertical a[aria-current='page'] {
		background: var(--color-acento-suave);
	}

	.vertical a :global(.icono) {
		color: var(--color-acento);
	}

	/* Pantalla grande: en línea, blanco sobre la barra verde. */
	.horizontal {
		display: flex;
		align-items: center;
		gap: var(--espacio-2);
	}

	.horizontal ul {
		display: flex;
		gap: var(--espacio-1);
	}

	.horizontal a {
		gap: var(--espacio-2);
		min-height: 40px;
		padding: 0 var(--espacio-3);
		font-size: 0.95rem;
	}

	.horizontal a:hover {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}

	.horizontal a[aria-current='page'] {
		background: color-mix(in srgb, currentColor 18%, transparent);
	}

	.salir {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 0;
		border-radius: var(--radio-campo);
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.salir:hover {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}
</style>
