<script lang="ts">
	import { tituloPagina } from '#lib/sitio.ts';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import Boton from '#lib/componentes/Boton.svelte';
	import Seleccion from '#lib/componentes/Seleccion.svelte';
	import {
		MIN_INSCRITOS,
		campeonDe,
		construirCuadro,
		juegosDesde,
		partidoDeCruce,
		type Cruce,
		type Lado,
		type Ronda,
		type TipoCuadro
	} from '#lib/cuadro.ts';
	import { duracion } from '#lib/movimiento.ts';
	import { fechaCorta, textoMarcador } from '#lib/partidos.ts';
	import { MAX_INSCRITOS } from '#lib/torneos.ts';
	import { fly } from 'svelte/transition';
	import type { SubmitFunction } from './$types';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const torneo = $derived(data.torneo.ok ? data.torneo.datos : null);
	const completo = $derived((torneo?.inscritos.length ?? 0) >= MAX_INSCRITOS);

	const plazas = $derived(data.cuadro.ok ? data.cuadro.datos : []);
	// Con el cuadro generado, las inscripciones están cerradas (R17).
	const generado = $derived(plazas.length > 0);
	/** Rondas de un cuadro, sin los cruces entre dos plazas vacías (nada que enseñar). */
	function rondasDe(cuadro: TipoCuadro) {
		return construirCuadro(plazas, cuadro)
			.map((r) => ({ ...r, cruces: r.cruces.filter((c) => c.estado !== 'vacio') }))
			.filter((r) => r.cruces.length > 0);
	}
	const rondas = $derived(generado ? rondasDe('principal') : []);
	// La consolación (R20) solo existe con al menos 2 partidos de verdad en 1.ª ronda.
	const hayConsolacion = $derived(plazas.some((p) => p.cuadro === 'consolacion'));
	const rondasConsolacion = $derived(hayConsolacion ? rondasDe('consolacion') : []);
	const campeon = $derived(campeonDe(plazas));
	const ganadorConsolacion = $derived(campeonDe(plazas, 'consolacion'));
	const partidos = $derived(data.partidos.ok ? data.partidos.datos : []);

	/**
	 * Qué enseñar en un cruce entre dos jugadores: su partido (confirmado o pendiente),
	 * o "À jouer" con el botón para arbitrarlo (cualquiera, R23) y, si juego yo, el de
	 * registrarlo a mano.
	 */
	function situacion(cruce: Cruce) {
		const { arriba, abajo } = cruce;
		if (arriba.tipo !== 'jugador' || abajo.tipo !== 'jugador') return null;
		const partido = partidoDeCruce(partidos, arriba.jugador.id, abajo.jugador.id);
		if (partido?.estado === 'confirmado' && partido.ganador) {
			const ganador = arriba.jugador.id === partido.ganador ? arriba.jugador : abajo.jugador;
			return {
				tipo: 'jugado' as const,
				ganador: ganador.id,
				texto: `${ganador.nombre} gagne ${textoMarcador(juegosDesde(partido, ganador.id))}`
			};
		}
		if (partido) return { tipo: 'pendiente' as const };
		const rival =
			arriba.jugador.id === data.yo
				? abajo.jugador.id
				: abajo.jugador.id === data.yo
					? arriba.jugador.id
					: null;
		return { tipo: 'por_jugar' as const, rival, a: arriba.jugador.id, b: abajo.jugador.id };
	}

	const puedeGenerar = $derived((torneo?.inscritos.length ?? 0) >= MIN_INSCRITOS);

	// Qué se está enviando: "inscribir", o el id del jugador que se desinscribe.
	// Mientras tanto, los botones afectados se desactivan (evita el doble clic).
	let enviando = $state<string | null>(null);
	function trabajando(clave: string): SubmitFunction {
		return () => {
			enviando = clave;
			return async ({ update }) => {
				await update();
				enviando = null;
			};
		};
	}

	/** Como `trabajando`, pero antes pide confirmación (borrar el cuadro). */
	function conConfirmacion(clave: string, pregunta: string): SubmitFunction {
		const seguir = trabajando(clave);
		return (opciones) => {
			if (!confirm(pregunta)) {
				opciones.cancel();
				return;
			}
			return seguir(opciones);
		};
	}

	function textoLado(lado: Lado): string {
		if (lado.tipo === 'exento') return 'Exempt';
		if (lado.tipo === 'por_decidir') return 'À déterminer';
		return lado.jugador.nombre;
	}
</script>

<svelte:head>
	<title>{tituloPagina(torneo?.nombre ?? 'Tournoi')}</title>
</svelte:head>

<a class="volver" href={resolve('/tournois')}>← Tous les tournois</a>

{#if !data.torneo.ok}
	<p class="aviso" role="alert">{data.torneo.error}</p>
{:else if torneo}
	<section class="bloque" aria-labelledby="titulo">
		<p class="etiqueta">Tournoi · saison {torneo.temporada}</p>
		<h1 id="titulo">{torneo.nombre}</h1>
		<p class="texto-suave">{fechaCorta(torneo.fecha)}</p>
	</section>

	{#if data.recienCreado}
		<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
			Tournoi créé. Tu peux maintenant inscrire les joueurs.
		</p>
	{/if}

	{#if data.recienRegistrado}
		<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
			Match enregistré. Ton adversaire doit maintenant le confirmer.
		</p>
	{/if}

	{#if data.recienArbitrado}
		<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
			Match enregistré. Il attend la confirmation d’un des deux joueurs.
		</p>
	{/if}

	{#if form && 'error' in form}
		<p class="aviso" role="alert">{form.error}</p>
	{:else if form?.accion === 'generar'}
		<p class="confirmacion" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
			Tableau généré. Les inscriptions sont fermées.
		</p>
	{/if}

	{#if data.esAdmin && data.inscribibles}
		<section class="bloque" aria-labelledby="titulo-inscribir">
			<h2 id="titulo-inscribir">Inscrire un joueur</h2>
			{#if !data.inscribibles.ok}
				<p class="aviso" role="alert">{data.inscribibles.error}</p>
			{:else if completo}
				<p class="texto-suave">Le tableau est complet ({MAX_INSCRITOS} joueurs).</p>
			{:else if data.inscribibles.datos.length === 0}
				<p class="texto-suave">Tous les joueurs sont déjà inscrits.</p>
			{:else}
				<form
					method="POST"
					action="?/inscrire"
					class="inscribir"
					use:enhance={trabajando('inscribir')}
				>
					<Seleccion
						id="jugador"
						name="jugador"
						etiqueta="Joueur"
						textoVacio="Choisis un joueur"
						required
						opciones={data.inscribibles.datos.map((j) => ({ valor: j.id, texto: j.nombre }))}
					/>
					<Boton type="submit" cargando={enviando === 'inscribir'} disabled={enviando !== null}>
						Inscrire
					</Boton>
				</form>
			{/if}
		</section>
	{/if}

	<section class="bloque" aria-labelledby="titulo-inscritos">
		<h2 id="titulo-inscritos">
			Inscrits <span class="contador">{torneo.inscritos.length} / {MAX_INSCRITOS}</span>
		</h2>
		{#if torneo.inscritos.length === 0}
			<p class="texto-suave">Personne n’est encore inscrit.</p>
		{:else}
			<ul class="lista">
				{#each torneo.inscritos as jugador (jugador.id)}
					<li class="tarjeta inscrito">
						<span class="con-avatar">
							<Avatar nombre={jugador.nombre} />
							<span class="nombre">{jugador.nombre}</span>
						</span>
						{#if data.esAdmin && !generado}
							<form method="POST" action="?/desinscrire" use:enhance={trabajando(jugador.id)}>
								<input type="hidden" name="jugador" value={jugador.id} />
								<Boton
									type="submit"
									variante="secundario"
									cargando={enviando === jugador.id}
									disabled={enviando !== null}
									aria-label="Retirer {jugador.nombre}"
								>
									Retirer
								</Boton>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="bloque" aria-labelledby="titulo-cuadro">
		<h2 id="titulo-cuadro">Tableau principal</h2>
		{#if !data.cuadro.ok}
			<p class="aviso" role="alert">{data.cuadro.error}</p>
		{:else if !generado}
			<p class="texto-suave">Le tableau n’est pas encore généré.</p>
			{#if data.esAdmin}
				<p class="texto-suave">
					Les têtes de série suivent le classement Glicko-2 du jour ; les places vides sont des
					exemptés.
				</p>
				<form method="POST" action="?/generer" use:enhance={trabajando('generar')}>
					<Boton
						type="submit"
						cargando={enviando === 'generar'}
						disabled={enviando !== null || !puedeGenerar}
					>
						Générer le tableau
					</Boton>
				</form>
				{#if !puedeGenerar}
					<p class="texto-suave">Il faut au moins {MIN_INSCRITOS} inscrits.</p>
				{/if}
			{/if}
		{:else}
			{#if !data.partidos.ok}
				<p class="aviso" role="alert">{data.partidos.error}</p>
			{/if}
			{#if campeon}
				<p class="campeon">🏆 Vainqueur du tournoi : <strong>{campeon.nombre}</strong></p>
			{/if}
			{@render cuadroDe(rondas, torneo.id)}
			{#if data.esAdmin}
				<form
					method="POST"
					action="?/supprimer"
					use:enhance={conConfirmacion(
						'borrar',
						'Supprimer le tableau ? Les inscriptions seront rouvertes.'
					)}
				>
					<Boton
						type="submit"
						variante="secundario"
						cargando={enviando === 'borrar'}
						disabled={enviando !== null}
					>
						Supprimer le tableau
					</Boton>
				</form>
			{/if}
		{/if}
	</section>

	{#if hayConsolacion}
		<section class="bloque" aria-labelledby="titulo-consolacion">
			<h2 id="titulo-consolacion">Tableau de consolation</h2>
			<p class="texto-suave">
				Pour les perdants du premier tour. Les matchs comptent pour le classement Glicko-2, mais ne
				rapportent pas de points au classement des tournois.
			</p>
			{#if ganadorConsolacion}
				<p class="campeon">
					🥇 Vainqueur de la consolante : <strong>{ganadorConsolacion.nombre}</strong>
				</p>
			{/if}
			{@render cuadroDe(rondasConsolacion, torneo.id)}
		</section>
	{/if}
{/if}

<!-- Las rondas de un cuadro (principal o consolación), cruce a cruce. -->
{#snippet cuadroDe(lista: Ronda[], idTorneo: number)}
	{#each lista as ronda (ronda.ronda)}
		<h3>{ronda.nombre}</h3>
		<ul class="lista">
			{#each ronda.cruces as cruce, i (i)}
				{@const s = situacion(cruce)}
				<li class="tarjeta cruce">
					{#each [cruce.arriba, cruce.abajo] as lado, j (j)}
						<p
							class="lado"
							class:texto-suave={lado.tipo !== 'jugador' ||
								(s?.tipo === 'jugado' && s.ganador !== lado.jugador.id)}
						>
							{#if lado.tipo === 'jugador' && lado.cabeza !== null}
								<span class="cabeza">[{lado.cabeza}]</span>
							{/if}
							<span class="nombre-lado">{textoLado(lado)}</span>
						</p>
					{/each}
					{#if s?.tipo === 'jugado'}
						<span class="etiqueta-cruce">{s.texto}</span>
					{:else if s?.tipo === 'pendiente'}
						<span class="etiqueta-cruce">En attente de confirmation</span>
					{:else if s?.tipo === 'por_jugar'}
						<span class="etiqueta-cruce">À jouer</span>
						<div class="acciones-cruce">
							<a
								class="boton-enlace"
								href="{resolve('/arbitrage')}?tournoi={idTorneo}&a={s.a}&b={s.b}"
							>
								Arbitrer
							</a>
							{#if s.rival}
								<a
									class="boton-enlace secundario"
									href="{resolve('/matchs/nouveau')}?tournoi={idTorneo}&adversaire={s.rival}"
								>
									Enregistrer le résultat
								</a>
							{/if}
						</div>
					{:else if cruce.estado === 'exento'}
						<span class="etiqueta-cruce">Qualifié d’office</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/each}
{/snippet}

<style>
	.bloque {
		display: grid;
		gap: var(--espacio-2);
	}

	.texto-suave {
		color: var(--color-texto-suave);
	}

	.volver {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		min-height: var(--altura-toque);
	}

	.confirmacion {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	.inscribir {
		display: grid;
		gap: var(--espacio-3);
	}

	.contador {
		font-variant-numeric: tabular-nums;
		color: var(--color-texto-suave);
		font-weight: 400;
	}

	.lista {
		display: grid;
		gap: var(--espacio-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.inscrito {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--espacio-3);
	}

	.nombre {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	h3 {
		margin: var(--espacio-2) 0 0;
		font-size: 1rem;
	}

	.cruce {
		display: grid;
		gap: var(--espacio-1);
	}

	.lado {
		display: flex;
		gap: var(--espacio-2);
		margin: 0;
	}

	.cabeza {
		min-width: 2.5em;
		font-variant-numeric: tabular-nums;
		color: var(--color-texto-suave);
	}

	.nombre-lado {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.texto-suave .nombre-lado {
		font-weight: 400;
	}

	.campeon {
		padding: var(--espacio-3) var(--espacio-4);
		border-radius: var(--radio-campo);
		border-left: 4px solid var(--color-acento);
		background: var(--color-superficie);
	}

	/* Enlace con aspecto de botón principal (ver Boton.svelte). */
	.boton-enlace {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: var(--altura-toque);
		margin-top: var(--espacio-2);
		padding: 0 var(--espacio-5);
		border-radius: var(--radio-boton);
		background: var(--color-acento);
		color: var(--color-acento-texto);
		font-weight: 600;
		text-decoration: none;
	}

	.acciones-cruce {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--espacio-2);
	}

	.acciones-cruce .boton-enlace {
		margin-top: 0;
		padding: 0 var(--espacio-3);
		text-align: center;
	}

	.boton-enlace.secundario {
		background: var(--color-superficie);
		color: var(--color-texto);
		box-shadow: inset 0 0 0 1px var(--color-borde);
	}

	.etiqueta-cruce {
		justify-self: start;
		font-size: 0.85rem;
		color: var(--color-texto-suave);
	}
	.con-avatar {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
		min-width: 0;
	}
</style>
