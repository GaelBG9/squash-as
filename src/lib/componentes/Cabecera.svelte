<script lang="ts">
	import { resolve } from '$app/paths';
	import { duracion } from '#lib/movimiento.ts';
	import { iniciales } from '#lib/navegacion.ts';
	import { NOMBRE_SITIO } from '#lib/sitio.ts';
	import { slide } from 'svelte/transition';
	import Icono from './Icono.svelte';
	import Menu from './Menu.svelte';

	type Props = {
		/** Nombre del jugador conectado, o `null` si no hay sesión o perfil. */
		nombre: string | null;
		conectado: boolean;
		rutaActual: string;
	};

	let { nombre, conectado, rutaActual }: Props = $props();
	let menuAbierto = $state(false);

	// Al cambiar de página, el menú se cierra solo.
	$effect(() => {
		void rutaActual;
		menuAbierto = false;
	});
</script>

<header class="cabecera">
	<div class="barra">
		<a class="marca" href={resolve('/')}>
			<span class="pelota" aria-hidden="true"><span></span><span></span></span>
			{NOMBRE_SITIO}
		</a>
		<!-- En pantalla grande el menú cabe en la barra; en el móvil va en el desplegable. -->
		<div class="menu-pc">
			<Menu {rutaActual} {conectado} disposicion="horizontal" />
		</div>
		<div class="sesion">
			{#if nombre}
				<span class="avatar" title={nombre}>
					<span aria-hidden="true">{iniciales(nombre)}</span>
					<span class="solo-lector">Connecté en tant que {nombre}</span>
				</span>
			{/if}
			<button
				class="boton-menu"
				type="button"
				aria-expanded={menuAbierto}
				aria-controls="menu-principal"
				onclick={() => (menuAbierto = !menuAbierto)}
			>
				<Icono nombre={menuAbierto ? 'cerrar' : 'menu'} tamano={24} />
				<span class="solo-lector">{menuAbierto ? 'Fermer le menu' : 'Ouvrir le menu'}</span>
			</button>
		</div>
	</div>
	{#if menuAbierto}
		<!-- El menú se despliega hacia abajo en vez de aparecer de golpe. -->
		<div class="desplegable" transition:slide={{ duration: duracion(200) }}>
			<Menu id="menu-principal" {rutaActual} {conectado} />
		</div>
	{/if}
</header>

<style>
	.barra {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--espacio-3);
		min-height: 60px;
		padding: var(--espacio-2) var(--espacio-4);
		background: var(--color-acento);
		color: var(--color-acento-texto);
	}

	.marca {
		display: flex;
		align-items: center;
		gap: var(--espacio-2);
		min-height: var(--altura-toque);
		font-family: var(--fuente-titulo);
		font-size: 1.45rem;
		font-weight: 700;
		/* Sin `text-transform`: el nombre se ve con sus mayúsculas exactas (AS, INSA). */
		letter-spacing: 0.02em;
		text-decoration: none;
	}

	/* Móviles estrechos (320 px): el nombre cabe en una línea junto al avatar y al menú. */
	@media (max-width: 380px) {
		.marca {
			font-size: 1.2rem;
		}
	}

	/* Pelota de competición: negra con dos puntos amarillos. */
	.pelota {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 3px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--color-pelota);
	}

	.pelota span {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--color-punto);
	}

	.sesion {
		display: flex;
		align-items: center;
		gap: var(--espacio-2);
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--color-punto);
		color: var(--color-punto-texto);
		font-size: 0.85rem;
		font-weight: 700;
	}

	.boton-menu {
		display: grid;
		place-items: center;
		width: var(--altura-toque);
		height: var(--altura-toque);
		border: 0;
		border-radius: var(--radio-campo);
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.menu-pc {
		display: none;
	}

	/* Pantalla grande: menú en la barra, sin botón ☰ ni desplegable. */
	@media (min-width: 900px) {
		.barra {
			padding-inline: var(--espacio-6);
		}

		.menu-pc {
			display: block;
			margin-left: auto;
		}

		.boton-menu,
		.desplegable {
			display: none;
		}
	}
</style>
