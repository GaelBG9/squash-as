<script lang="ts">
	import { resolve } from '$app/paths';

	// Las dos clasificaciones del cahier: la de nivel (Glicko-2) y la de torneos.
	// Son enlaces normales: funcionan sin JavaScript y el botón "atrás" vuelve.
	let { actual }: { actual: 'nivel' | 'torneos' } = $props();
</script>

<nav class="pestanas" aria-label="Classements">
	<a href={resolve('/classement')} aria-current={actual === 'nivel' ? 'page' : undefined}>Niveau</a>
	<a
		href={resolve('/classement/tournois')}
		aria-current={actual === 'torneos' ? 'page' : undefined}
	>
		Tournois
	</a>
</nav>

<style>
	.pestanas {
		display: grid;
		grid-template-columns: 1fr 1fr;
		padding: 4px;
		border: 1px solid var(--color-borde);
		border-radius: var(--radio-boton);
		background: var(--color-superficie);
	}

	a {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: calc(var(--altura-toque) - 8px);
		border-radius: calc(var(--radio-boton) - 4px);
		color: var(--color-texto);
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color 0.15s,
			color 0.15s;
	}

	a[aria-current='page'] {
		background: var(--color-acento);
		color: var(--color-acento-texto);
	}
</style>
