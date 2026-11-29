<script lang="ts">
	import { iniciales } from '#lib/navegacion.ts';

	type Props = {
		nombre: string;
		tamano?: 'pequeno' | 'grande';
		/** El jugador conectado: amarillo, como los puntos de la pelota. */
		destacado?: boolean;
	};

	let { nombre, tamano = 'pequeno', destacado = false }: Props = $props();
</script>

<!-- Decorativo: el nombre siempre está escrito al lado. -->
<span class={['avatar', tamano, { destacado }]} aria-hidden="true">{iniciales(nombre)}</span>

<style>
	.avatar {
		display: inline-grid;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--color-acento-suave);
		color: var(--color-acento);
		font-weight: 700;
		line-height: 1;
	}

	.pequeno {
		width: 36px;
		height: 36px;
		font-size: 0.8rem;
	}

	.grande {
		width: 56px;
		height: 56px;
		font-size: 1.15rem;
	}

	.destacado {
		background: var(--color-punto);
		color: var(--color-punto-texto);
	}
</style>
