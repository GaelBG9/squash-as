<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fly } from 'svelte/transition';
	import Boton from '#lib/componentes/Boton.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import { duracion } from '#lib/movimiento.ts';
	import { LIMITE_TODOS_LOS_PARTIDOS, fechaCorta, type PartidoDeLaLista } from '#lib/partidos.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Id del partido que se está anulando (desactiva los botones mientras tanto).
	let anulando = $state<number | null>(null);

	/** "11-7, 9-11, 11-5" desde el jugador A. */
	const juegos = (p: PartidoDeLaLista) => p.juegos.map(({ a, b }) => `${a}-${b}`).join(', ');

	function confirmar(evento: SubmitEvent, p: PartidoDeLaLista) {
		const aviso =
			`Annuler le match ${p.nombreA} – ${p.nombreB} du ${fechaCorta(p.fecha)} ? ` +
			'Il ne comptera plus et tous les classements seront recalculés.' +
			(p.deTorneo ? ' Le tableau du tournoi reviendra en arrière.' : '');
		if (!confirm(aviso)) evento.preventDefault();
	}
</script>

<svelte:head>
	<title>{tituloPagina('Tous les matchs')}</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">Administration</p>
	<h1 id="titulo">Tous les matchs</h1>
	<p class="texto-suave">
		Les matchs confirmés de tous les joueurs, du plus récent au plus ancien. Annuler un match le
		retire des classements et des statistiques, comme s’il n’avait pas été joué.
	</p>
</section>

<a class="volver" href={resolve('/matchs')}>← Mes matchs</a>

{#if form && 'anulado' in form}
	<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
		Match annulé. Les classements ont été recalculés.
	</p>
{:else if form && 'error' in form && form.partido === null}
	<p class="aviso" role="alert">{form.error}</p>
{/if}

{#if !data.partidos.ok}
	<p class="aviso" role="alert">{data.partidos.error}</p>
{:else if data.partidos.datos.length === 0}
	<div class="tarjeta">
		<ListaVacia
			icono="partidos"
			titulo="Aucun match confirmé"
			texto="Les matchs apparaîtront ici une fois confirmés."
		/>
	</div>
{:else}
	<ul class="lista">
		{#each data.partidos.datos as p (p.id)}
			<li class="tarjeta partido">
				<p class="jugadores">
					<span class:ganador={p.ganador === 'a'}>{p.nombreA}</span>
					<span class="contra">–</span>
					<span class:ganador={p.ganador === 'b'}>{p.nombreB}</span>
				</p>
				<p class="marcador">{juegos(p)}</p>
				<p class="detalle">
					{fechaCorta(p.fecha)}
					{#if p.deTorneo}· Tournoi{/if}
					{#if p.validadoAutomaticamente}· Confirmé automatiquement{/if}
				</p>
				{#if form && 'error' in form && form.partido === p.id}
					<p class="aviso" role="alert">{form.error}</p>
				{/if}
				<form
					method="POST"
					action="?/annuler"
					onsubmit={(evento) => confirmar(evento, p)}
					use:enhance={() => {
						anulando = p.id;
						return async ({ update }) => {
							await update();
							anulando = null;
						};
					}}
				>
					<input type="hidden" name="partido" value={p.id} />
					<Boton
						type="submit"
						variante="secundario"
						cargando={anulando === p.id}
						disabled={anulando !== null}
					>
						{anulando === p.id ? 'Annulation…' : 'Annuler ce match'}
					</Boton>
				</form>
			</li>
		{/each}
	</ul>
	{#if data.partidos.datos.length === LIMITE_TODOS_LOS_PARTIDOS}
		<p class="texto-suave">
			Seuls les {LIMITE_TODOS_LOS_PARTIDOS} matchs les plus récents sont affichés.
		</p>
	{/if}
{/if}

<style>
	.bloque {
		display: grid;
		gap: var(--espacio-4);
	}

	.texto-suave,
	.detalle,
	.contra {
		color: var(--color-texto-suave);
	}

	.confirmacion {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	.volver {
		justify-self: start;
	}

	.lista {
		display: grid;
		gap: var(--espacio-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.partido {
		display: grid;
		gap: var(--espacio-2);
	}

	.partido p {
		margin: 0;
	}

	.jugadores {
		display: flex;
		flex-wrap: wrap;
		gap: var(--espacio-2);
		overflow-wrap: anywhere;
	}

	.ganador {
		font-weight: 700;
	}

	.marcador {
		font-size: 1.15rem;
		font-variant-numeric: tabular-nums;
	}

	.detalle {
		font-size: var(--texto-pequeno);
	}
</style>
