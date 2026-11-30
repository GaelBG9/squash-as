<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import Boton from '#lib/componentes/Boton.svelte';
	import Seleccion from '#lib/componentes/Seleccion.svelte';
	import {
		CLAVE_GUARDADO,
		apuntarPunto,
		calcularMarcador,
		deshacerPunto,
		esMismoPartido,
		leerGuardado,
		puntosATexto,
		textoGuardado,
		type Lado,
		type PartidoArbitrado
	} from '#lib/arbitraje.ts';
	import { FORMATOS, type Formato } from '#lib/marcador.ts';
	import { duracion } from '#lib/movimiento.ts';
	import { textoFormato } from '#lib/partidos.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Partido de un cuadro (tarea 2.8b): jugadores fijados y nunca en formato libre (R19).
	const torneo = $derived(data.torneo?.ok ? data.torneo.datos : null);
	const jugadores = $derived(
		torneo ? [torneo.jugadorA, torneo.jugadorB] : data.jugadores?.ok ? data.jugadores.datos : []
	);
	const errorCarga = $derived(
		data.torneo && !data.torneo.ok
			? data.torneo.error
			: data.jugadores && !data.jugadores.ok
				? data.jugadores.error
				: null
	);
	const formatos = $derived(torneo ? FORMATOS.filter((f) => f !== 'libre') : FORMATOS);
	const volverA = $derived(
		torneo ? resolve('/tournois/[id]', { id: String(torneo.id) }) : resolve('/matchs')
	);
	const nombre = (id: string) => jugadores.find((j) => j.id === id)?.nombre ?? 'Joueur inconnu';

	// Paso 1: elección de los jugadores y del formato.
	let eleccionA = $state('');
	let eleccionB = $state('');
	let eleccionFormato = $state<Formato>('mejor_de_3');
	let errorEleccion = $state<string | null>(null);
	/** Otro partido a medias guardado en el navegador (al llegar desde el cuadro). */
	let otroGuardado = $state<PartidoArbitrado | null>(null);

	// Paso 2: el partido que se está arbitrando (`null` mientras se elige).
	let partido = $state<PartidoArbitrado | null>(null);
	const marcador = $derived(partido ? calcularMarcador(partido.formato, partido.puntos) : null);
	/** Una fila por jugador: su lado, su id, sus juegos ganados y sus puntos del juego en curso. */
	const lados = $derived<{ lado: Lado; id: string; juegos: number; puntos: number }[]>(
		partido && marcador
			? [
					{
						lado: 'a',
						id: partido.jugadorA,
						juegos: marcador.ganadosA,
						puntos: marcador.actual.a
					},
					{
						lado: 'b',
						id: partido.jugadorB,
						juegos: marcador.ganadosB,
						puntos: marcador.actual.b
					}
				]
			: []
	);

	let enviando = $state(false);

	/**
	 * El partido se guarda en el navegador (`localStorage`) tras cada punto: si la
	 * página se recarga o el móvil se bloquea, se sigue donde se estaba. El navegador
	 * puede negarse a guardar (navegación privada...): entonces solo se pierde esa ayuda.
	 */
	function guardar(valor: PartidoArbitrado | null) {
		try {
			if (valor) localStorage.setItem(CLAVE_GUARDADO, textoGuardado(valor));
			else localStorage.removeItem(CLAVE_GUARDADO);
		} catch {
			// Sin almacenamiento disponible: el marcador sigue funcionando.
		}
	}

	onMount(() => {
		// Tras registrar, el partido guardado ya no sirve.
		if (data.recienRegistrado) return guardar(null);
		let guardado: PartidoArbitrado | null;
		try {
			guardado = leerGuardado(localStorage.getItem(CLAVE_GUARDADO));
		} catch {
			guardado = null;
		}
		if (!guardado) return;
		if (torneo) {
			// Desde el cuadro: se retoma solo si es este mismo partido.
			const este = {
				jugadorA: torneo.jugadorA.id,
				jugadorB: torneo.jugadorB.id,
				torneo: torneo.id
			};
			if (esMismoPartido(guardado, este)) partido = guardado;
			else if (guardado.puntos.length > 0) otroGuardado = guardado;
			return;
		}
		// Solo se retoma si los dos jugadores siguen existiendo.
		const ids = new Set(jugadores.map((j) => j.id));
		if (ids.has(guardado.jugadorA) && ids.has(guardado.jugadorB)) partido = guardado;
	});

	function empezar() {
		if (torneo) {
			const aviso = 'Un autre match est en cours d’arbitrage. L’abandonner ?';
			if (otroGuardado && !confirm(aviso)) return;
			otroGuardado = null;
			partido = {
				jugadorA: torneo.jugadorA.id,
				jugadorB: torneo.jugadorB.id,
				formato: eleccionFormato === 'libre' ? 'mejor_de_3' : eleccionFormato,
				puntos: [],
				torneo: torneo.id
			};
			guardar(partido);
			return;
		}
		if (!eleccionA || !eleccionB) {
			errorEleccion = 'Choisis les deux joueurs.';
			return;
		}
		if (eleccionA === eleccionB) {
			errorEleccion = 'Choisis deux joueurs différents.';
			return;
		}
		errorEleccion = null;
		partido = { jugadorA: eleccionA, jugadorB: eleccionB, formato: eleccionFormato, puntos: [] };
		guardar(partido);
	}

	function cambiarPuntos(puntos: Lado[]) {
		if (!partido) return;
		partido = { ...partido, puntos };
		guardar(partido);
	}

	function abandonar() {
		const conPuntos = (partido?.puntos.length ?? 0) > 0;
		if (conPuntos && !confirm('Abandonner ce match ? Le score sera perdu.')) return;
		partido = null;
		guardar(null);
	}
</script>

<svelte:head>
	<title>{tituloPagina('Arbitrer un match')}</title>
</svelte:head>

<section class="bloque" aria-labelledby="titulo">
	<p class="etiqueta">{torneo ? `${torneo.nombre} · ${torneo.ronda}` : 'Matchs'}</p>
	<h1 id="titulo">{torneo ? 'Arbitrer un match de tournoi' : 'Arbitrer un match'}</h1>
	{#if !partido}
		<p class="texto-suave">
			Compte les points sur ton téléphone. À la fin, le match est enregistré et l’un des deux
			joueurs devra le confirmer.
		</p>
	{/if}
</section>

{#if data.recienRegistrado && !partido}
	<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
		Match enregistré. Il attend la confirmation d’un des deux joueurs.
	</p>
{/if}

<noscript>
	<p class="aviso">Le tableau de marque a besoin de JavaScript pour fonctionner.</p>
</noscript>

{#if errorCarga}
	<p class="aviso" role="alert">{errorCarga}</p>
	{#if data.torneo}
		<a class="volver" href={resolve('/tournois')}>Voir les tournois</a>
	{/if}
{:else if jugadores.length < 2}
	<p class="aviso" role="alert">Il faut au moins deux joueurs inscrits pour arbitrer un match.</p>
{:else if !partido || !marcador}
	<!-- Paso 1: elegir el partido -->
	<form
		class="formulario"
		onsubmit={(evento) => {
			evento.preventDefault();
			empezar();
		}}
	>
		{#if errorEleccion}
			<p class="aviso" role="alert">{errorEleccion}</p>
		{/if}
		{#if torneo}
			<p class="cara-a-cara">
				<span>{torneo.jugadorA.nombre}</span>
				<span class="contra" aria-label="contre">–</span>
				<span>{torneo.jugadorB.nombre}</span>
			</p>
		{:else}
			<Seleccion
				id="jugador-a"
				etiqueta="Joueur 1"
				textoVacio="Choisis un joueur"
				required
				bind:value={eleccionA}
				opciones={jugadores.map((j) => ({ valor: j.id, texto: j.nombre }))}
			/>
			<Seleccion
				id="jugador-b"
				etiqueta="Joueur 2"
				textoVacio="Choisis un joueur"
				required
				bind:value={eleccionB}
				opciones={jugadores
					.filter((j) => j.id !== eleccionA)
					.map((j) => ({ valor: j.id, texto: j.nombre }))}
			/>
		{/if}
		<fieldset class="formatos">
			<legend>Format</legend>
			{#each formatos as formato (formato)}
				<label class="opcion">
					<input type="radio" name="formato" value={formato} bind:group={eleccionFormato} />
					{textoFormato(formato)}
				</label>
			{/each}
		</fieldset>
		<Boton type="submit">Commencer le match</Boton>
		<a class="volver" href={volverA}>Annuler</a>
	</form>
{:else}
	<!-- Paso 2: el marcador -->
	<div class="marcador">
		<p class="formato">{textoFormato(partido.formato)}</p>

		<div class="tanteo" aria-live="polite">
			{#each lados as fila (fila.lado)}
				<div class="fila-tanteo">
					<span class="nombre">{nombre(fila.id)}</span>
					<span class="juegos-ganados" aria-label="{fila.juegos} jeux gagnés">{fila.juegos}</span>
					<span class="puntos" aria-label="{fila.puntos} points">{fila.puntos}</span>
				</div>
			{/each}
		</div>

		{#if marcador.juegos.length > 0}
			<p class="juegos-terminados">
				Jeux : {marcador.juegos.map((j) => `${j.a}-${j.b}`).join(', ')}
			</p>
		{/if}

		{#if !marcador.terminado}
			<div class="botones-punto">
				{#each lados as boton (boton.lado)}
					<button
						type="button"
						class="punto"
						onclick={() =>
							partido && cambiarPuntos(apuntarPunto(partido.formato, partido.puntos, boton.lado))}
					>
						<span class="mas" aria-hidden="true">+1</span>
						<span class="para">Point {nombre(boton.id)}</span>
					</button>
				{/each}
			</div>
		{/if}

		{#if marcador.terminado || marcador.puedeTerminar}
			<form
				method="POST"
				class="registrar"
				use:enhance={() => {
					enviando = true;
					return async ({ result, update }) => {
						// Registrado: el partido guardado en el navegador ya no sirve.
						if (result.type === 'redirect') {
							guardar(null);
							partido = null;
						}
						await update();
						enviando = false;
					};
				}}
			>
				{#if form?.error}
					<p class="aviso" role="alert">{form.error}</p>
				{/if}
				<p class="fin">
					{marcador.terminado ? 'Match terminé' : 'Tu peux arrêter le match ici'} :
					{marcador.ganadosA}-{marcador.ganadosB}
				</p>
				<input type="hidden" name="jugador_a" value={partido.jugadorA} />
				<input type="hidden" name="jugador_b" value={partido.jugadorB} />
				<input type="hidden" name="formato" value={partido.formato} />
				<input type="hidden" name="puntos" value={puntosATexto(partido.puntos)} />
				{#if partido.torneo !== undefined}
					<input type="hidden" name="torneo" value={partido.torneo} />
				{/if}
				<Boton type="submit" cargando={enviando}>
					{enviando ? 'Enregistrement…' : 'Enregistrer le match'}
				</Boton>
			</form>
		{/if}

		<div class="acciones">
			<Boton
				variante="secundario"
				disabled={partido.puntos.length === 0 || enviando}
				onclick={() => partido && cambiarPuntos(deshacerPunto(partido.puntos))}
			>
				Annuler le dernier point
			</Boton>
			<button type="button" class="abandonar" disabled={enviando} onclick={abandonar}>
				Abandonner le match
			</button>
		</div>
	</div>
{/if}

<style>
	.bloque,
	.formulario,
	.marcador,
	.registrar,
	.acciones {
		display: grid;
		gap: var(--espacio-4);
	}

	.texto-suave,
	.formato,
	.juegos-terminados {
		color: var(--color-texto-suave);
	}

	.confirmacion {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	fieldset {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	legend {
		padding: 0;
		margin-bottom: var(--espacio-2);
		font-weight: 600;
		font-size: 0.95rem;
	}

	.opcion {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-height: var(--altura-toque);
		padding: 0 var(--espacio-4);
		border-radius: var(--radio-campo);
		background: var(--color-superficie);
		box-shadow: inset 0 0 0 1px var(--color-borde);
		cursor: pointer;
	}

	.opcion:has(input:checked) {
		box-shadow: inset 0 0 0 2px var(--color-acento);
		font-weight: 600;
	}

	.opcion input {
		width: 20px;
		height: 20px;
		accent-color: var(--color-acento);
	}

	.cara-a-cara {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--espacio-2);
		margin: 0;
		padding: var(--espacio-4);
		border-radius: var(--radio-tarjeta);
		background: var(--color-superficie);
		box-shadow: inset 0 0 0 1px var(--color-borde);
		font-weight: 600;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.contra {
		color: var(--color-texto-suave);
	}

	.formato,
	.juegos-terminados,
	.fin {
		margin: 0;
		text-align: center;
	}

	/* El tanteo: nombre, juegos ganados y puntos del juego en curso. */
	.tanteo {
		display: grid;
		gap: var(--espacio-2);
		padding: var(--espacio-4);
		border-radius: var(--radio-tarjeta);
		background: var(--color-superficie);
		box-shadow: inset 0 0 0 1px var(--color-borde);
	}

	.fila-tanteo {
		display: grid;
		grid-template-columns: 1fr auto 3.5rem;
		gap: var(--espacio-3);
		align-items: center;
	}

	.nombre {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.juegos-ganados {
		min-width: 2rem;
		padding: var(--espacio-1) var(--espacio-2);
		border-radius: var(--radio-campo);
		background: var(--color-acento-suave);
		font-weight: 700;
		text-align: center;
	}

	.puntos {
		font-family: var(--fuente-titulo);
		font-size: 2.5rem;
		font-weight: 700;
		line-height: 1;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	/* Dos botones grandes: se tocan sin mirar casi la pantalla. */
	.botones-punto {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--espacio-3);
	}

	.punto {
		display: grid;
		place-items: center;
		gap: var(--espacio-1);
		min-height: 9rem;
		padding: var(--espacio-3);
		border: 0;
		border-radius: var(--radio-tarjeta);
		background: var(--color-acento);
		color: var(--color-acento-texto);
		font: inherit;
		cursor: pointer;
		touch-action: manipulation;
		transition: transform 0.1s;
	}

	.punto:active {
		transform: scale(0.97);
	}

	@media (prefers-reduced-motion: reduce) {
		.punto {
			transition: none;
		}

		.punto:active {
			transform: none;
		}
	}

	.mas {
		font-family: var(--fuente-titulo);
		font-size: 2rem;
		font-weight: 700;
		line-height: 1;
	}

	.para {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.fin {
		font-weight: 700;
		font-size: var(--texto-grande);
	}

	.abandonar,
	.volver {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--altura-toque);
	}

	.abandonar {
		border: 0;
		background: none;
		color: var(--color-error);
		font: inherit;
		cursor: pointer;
	}

	.abandonar:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
