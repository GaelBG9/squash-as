<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { textoPuesto } from '#lib/accueil.ts';
	import Avatar from '#lib/componentes/Avatar.svelte';
	import BarraResultados from '#lib/componentes/BarraResultados.svelte';
	import Boton from '#lib/componentes/Boton.svelte';
	import ListaVacia from '#lib/componentes/ListaVacia.svelte';
	import RespuestaPartido from '#lib/componentes/RespuestaPartido.svelte';
	import { duracion } from '#lib/movimiento.ts';
	import { fechaCorta, leerRespuestaAccion, textoMarcador, textoResultado } from '#lib/partidos.ts';
	import { textoGrupo, textoNivel } from '#lib/perfil.ts';
	import { NOMBRE_SITIO } from '#lib/sitio.ts';
	import { fly } from 'svelte/transition';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let conectando = $state(false);

	// Tras confirmar o rechazar desde Accueil, la acción de /matchs devuelve `respondido`.
	const respondido = $derived(leerRespuestaAccion(page.form).respondido);
</script>

{#snippet puesto(
	resultado: { ok: true; datos: number | null } | { ok: false; error: string },
	nombre: string,
	ruta: '/classement' | '/classement/tournois'
)}
	{#if resultado.ok}
		<a class="pastilla" href={resolve(ruta)}>
			{#if resultado.datos === null}
				<span>{nombre} · pas encore classé</span>
			{:else}
				<strong>{textoPuesto(resultado.datos)}</strong>
				<span>{nombre}</span>
			{/if}
		</a>
	{/if}
{/snippet}

{#if data.errorLogin}
	<p class="aviso" role="alert">{data.errorLogin}</p>
{/if}

{#if data.perfil.estado === 'conectado' && data.panel}
	{@const jugador = data.perfil.jugador}
	{@const panel = data.panel}
	<div class="panel">
		<section class="tarjeta perfil" aria-labelledby="saludo">
			<div class="identidad">
				<Avatar nombre={jugador.nombre} tamano="grande" destacado />
				<div>
					<p class="etiqueta">Bonjour</p>
					<h1 id="saludo">{jugador.nombre}</h1>
					<p class="suave">
						{jugador.grupo === null ? 'Sans groupe' : textoGrupo(jugador.grupo)} · {textoNivel(
							jugador.rating,
							jugador.rd
						)}
						{#if jugador.rol === 'admin'}· Administrateur{/if}
					</p>
				</div>
			</div>
			<div class="pastillas">
				{@render puesto(panel.puestoNivel, 'Niveau', '/classement')}
				{@render puesto(panel.puestoTorneos, 'Tournois', '/classement/tournois')}
			</div>
			{#if !panel.puestoNivel.ok}<p class="aviso" role="alert">{panel.puestoNivel.error}</p>{/if}
			{#if !panel.puestoTorneos.ok}
				<p class="aviso" role="alert">{panel.puestoTorneos.error}</p>
			{/if}
			{#if jugador.rol === 'admin'}
				<!-- Solo el admin: desactivar o eliminar cuentas (tarea 2.10). -->
				<a class="enlace-admin" href={resolve('/joueurs')}>Gérer les joueurs</a>
			{/if}
		</section>

		<section class="tarjeta confirmar" aria-labelledby="titulo-confirmar">
			<h2 id="titulo-confirmar" class="etiqueta">
				À confirmer{#if panel.porConfirmar.ok && panel.porConfirmar.datos.length > 0}
					· {panel.porConfirmar.datos.length}{/if}
			</h2>
			{#if respondido}
				<p class="hecho" role="status" in:fly={{ y: -8, duration: duracion(200) }}>
					{respondido === 'confirmado'
						? 'Match confirmé.'
						: 'Match refusé. Il ne compte pas dans les classements.'}
				</p>
			{/if}
			{#if !panel.porConfirmar.ok}
				<p class="aviso" role="alert">{panel.porConfirmar.error}</p>
			{:else if panel.porConfirmar.datos.length === 0}
				<ListaVacia
					icono="partidos"
					titulo="Aucun match à confirmer"
					texto="Quand un adversaire enregistre un match contre toi, il apparaît ici."
				>
					<a class="boton-enlace" href={resolve('/matchs/nouveau')}>Enregistrer un match</a>
				</ListaVacia>
			{:else}
				<ul class="lista">
					{#each panel.porConfirmar.datos as partido (partido.id)}
						<li class="partido">
							<div class="quien">
								<Avatar nombre={partido.rival} />
								<div>
									<p class="nombre">{partido.rival}</p>
									<p class="marcador">
										<span class={['resultado', partido.resultado]}>
											{textoResultado(partido.resultado)}
										</span>
										{textoMarcador(partido.juegos)}
									</p>
								</div>
							</div>
							<RespuestaPartido partido={partido.id} />
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="tarjeta estadisticas" aria-labelledby="mis-estadisticas">
			<div class="cabecera-bloque">
				<h2 id="mis-estadisticas" class="etiqueta">Mes statistiques</h2>
				<a href={resolve('/statistiques')}>Détails</a>
			</div>
			{#if !panel.estadisticas.ok}
				<p class="aviso" role="alert">{panel.estadisticas.error}</p>
			{:else if panel.estadisticas.datos.partidos === 0}
				<ListaVacia
					icono="estadisticas"
					titulo="Pas encore de statistiques"
					texto="Elles apparaîtront dès qu’un de tes matchs sera confirmé."
				/>
			{:else}
				<BarraResultados estadisticas={panel.estadisticas.datos} />
			{/if}
		</section>

		<section class="tarjeta torneo" aria-labelledby="titulo-torneo">
			<h2 id="titulo-torneo" class="etiqueta">Prochain tournoi</h2>
			{#if !panel.proximoTorneo.ok}
				<p class="aviso" role="alert">{panel.proximoTorneo.error}</p>
			{:else if panel.proximoTorneo.datos === null}
				<ListaVacia
					icono="torneos"
					titulo="Aucun tournoi à venir"
					texto="Le prochain apparaîtra ici dès qu’il sera créé."
				/>
			{:else}
				{@const torneo = panel.proximoTorneo.datos}
				<a class="enlace-torneo" href={resolve('/tournois/[id]', { id: String(torneo.id) })}>
					<span class="nombre">{torneo.nombre}</span>
					<span class="suave">{fechaCorta(torneo.fecha)}</span>
				</a>
			{/if}
		</section>
	</div>
{:else if data.perfil.estado === 'sin-perfil'}
	<p class="aviso" role="alert">Tu es connecté, mais ton profil de joueur n’existe pas encore.</p>
{:else if data.perfil.estado === 'error'}
	<p class="aviso" role="alert">{data.perfil.error}</p>
{:else}
	<section class="bloque" aria-labelledby="bienvenida">
		<p class="etiqueta nombre-sitio">{NOMBRE_SITIO}</p>
		<h1 id="bienvenida">Matchs, classement et tournois</h1>
		<p class="suave">Connecte-toi avec ton compte Google pour voir ton profil.</p>
	</section>
	<!-- Sin `enhance`: el navegador sale hacia Google. Mientras, el botón muestra que trabaja. -->
	<form method="POST" action="/auth/login" onsubmit={() => (conectando = true)}>
		<Boton type="submit" cargando={conectando}>Se connecter avec Google</Boton>
	</form>
{/if}

<style>
	.bloque,
	.tarjeta {
		display: grid;
		gap: var(--espacio-3);
		align-content: start;
	}

	/* Móvil: una columna, en el orden del HTML. */
	.panel {
		display: grid;
		gap: var(--espacio-4);
	}

	/* Pantalla grande: perfil y estadísticas a la izquierda; lo que pide acción a la derecha. */
	@media (min-width: 900px) {
		.panel {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
			grid-template-areas:
				'perfil confirmar'
				'estadisticas torneo';
			align-items: start;
		}

		.perfil {
			grid-area: perfil;
		}

		.confirmar {
			grid-area: confirmar;
		}

		.estadisticas {
			grid-area: estadisticas;
		}

		.torneo {
			grid-area: torneo;
		}
	}

	.suave {
		color: var(--color-texto-suave);
	}

	.identidad {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
	}

	.identidad h1 {
		font-size: 1.6rem;
		overflow-wrap: anywhere;
	}

	.pastillas {
		display: flex;
		flex-wrap: wrap;
		gap: var(--espacio-2);
	}

	.pastilla {
		display: inline-flex;
		align-items: baseline;
		gap: var(--espacio-1);
		min-height: 40px;
		align-content: center;
		padding: var(--espacio-2) var(--espacio-3);
		border-radius: var(--radio-boton);
		background: var(--color-acento-suave);
		color: var(--color-acento);
		font-weight: 600;
		text-decoration: none;
	}

	.pastilla strong {
		font-family: var(--fuente-titulo);
		font-size: 1.3rem;
		line-height: 1;
	}

	.cabecera-bloque {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--espacio-3);
	}

	.cabecera-bloque a {
		color: var(--color-acento);
		font-weight: 600;
	}

	.lista {
		display: grid;
		gap: var(--espacio-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.partido {
		display: grid;
		gap: var(--espacio-2);
	}

	.partido + .partido {
		padding-top: var(--espacio-4);
		border-top: 1px solid var(--color-borde);
	}

	.quien {
		display: flex;
		align-items: center;
		gap: var(--espacio-3);
	}

	.nombre {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.marcador {
		font-variant-numeric: tabular-nums;
	}

	.resultado {
		font-weight: 700;
		margin-right: var(--espacio-1);
	}

	.resultado.victoria {
		color: var(--color-victoria);
	}

	.resultado.derrota {
		color: var(--color-derrota);
	}

	.hecho {
		padding: var(--espacio-2) var(--espacio-3);
		border-left: 4px solid var(--color-acento);
		background: var(--color-acento-suave);
	}

	.enlace-torneo {
		display: grid;
		gap: var(--espacio-1);
		text-decoration: none;
	}

	.enlace-torneo .nombre {
		color: var(--color-acento);
	}

	.enlace-admin {
		justify-self: start;
		display: flex;
		align-items: center;
		min-height: var(--altura-toque);
	}
</style>
