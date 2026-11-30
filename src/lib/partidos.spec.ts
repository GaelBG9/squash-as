import { describe, it, expect } from 'vitest';
import {
	aLaLista,
	anularPartido,
	desdeMiPunto,
	leerPartidosConfirmados,
	diaEnFrancia,
	fechaCorta,
	fechaValidacionAutomatica,
	leerJugadoresArbitrables,
	leerMisPartidos,
	leerRespuestaAccion,
	registrarPartidoArbitrado,
	leerRivales,
	esRespuesta,
	registrarPartido,
	responderPartido,
	textoEstado,
	textoFormato,
	textoMarcador,
	textoResultado,
	type FilaPartido
} from './partidos.ts';
import type { ClienteSupabase } from './supabase.ts';

const ID_YO = '00000000-0000-4000-8000-0000000011c1';
const ID_RIVAL = '00000000-0000-4000-8000-0000000011c2';
const ID_ARBITRO = '00000000-0000-4000-8000-0000000011c3';

type Respuesta = { data: unknown; error: { message: string } | null };

/**
 * Cliente falso: cada método de consulta (`from`, `select`, `eq`, `order`...) se apunta
 * en `llamadas` y devuelve la misma consulta; `overrideTypes()` y `rpc()` dan la respuesta.
 */
function clienteFalso(respuesta: () => Promise<Respuesta>) {
	const llamadas: { metodo: string; argumentos: unknown[] }[] = [];
	const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
	for (const metodo of ['from', 'select', 'eq', 'neq', 'or', 'order', 'limit']) {
		consulta[metodo] = (...argumentos) => {
			llamadas.push({ metodo, argumentos });
			return consulta;
		};
	}
	consulta.overrideTypes = () => respuesta();
	consulta.rpc = (...argumentos) => {
		llamadas.push({ metodo: 'rpc', argumentos });
		return respuesta();
	};
	return { cliente: consulta as unknown as ClienteSupabase, llamadas };
}

const datos = (data: unknown) => () => Promise.resolve({ data, error: null });
const errorSupabase = () =>
	Promise.resolve({ data: null, error: { message: 'permission denied' } });
const redCaida = () => Promise.reject(new Error('fetch failed'));

describe('registrarPartido', () => {
	const registro = {
		rival: ID_RIVAL,
		fecha: '2026-11-27',
		formato: 'mejor_de_5' as const,
		juegos: [
			{ a: 11, b: 7 },
			{ a: 9, b: 11 },
			{ a: 11, b: 5 },
			{ a: 11, b: 8 }
		]
	};

	it('llama a la función registrar_partido con el marcador', async () => {
		const { cliente, llamadas } = clienteFalso(datos(42));
		expect(await registrarPartido(cliente, registro)).toEqual({ ok: true, datos: 42 });
		expect(llamadas).toEqual([
			{
				metodo: 'rpc',
				argumentos: [
					'registrar_partido',
					{
						p_rival: ID_RIVAL,
						p_fecha: '2026-11-27',
						p_formato: 'mejor_de_5',
						p_juegos: registro.juegos
					}
				]
			}
		]);
	});

	it('con un torneo, envía también p_torneo (R19)', async () => {
		const { cliente, llamadas } = clienteFalso(datos(43));
		expect(await registrarPartido(cliente, { ...registro, torneo: 7 })).toEqual({
			ok: true,
			datos: 43
		});
		expect(llamadas[0].argumentos[1]).toMatchObject({ p_rival: ID_RIVAL, p_torneo: 7 });
	});

	it('devuelve el mensaje de la base de datos si rechaza el partido', async () => {
		const { cliente } = clienteFalso(() =>
			Promise.resolve({ data: null, error: { message: 'Le match n’est pas terminé' } })
		);
		const resultado = await registrarPartido(cliente, registro);
		expect(resultado).toEqual({
			ok: false,
			error: 'Impossible d’enregistrer le match : Le match n’est pas terminé'
		});
	});

	it('no lanza excepción si la red falla', async () => {
		const { cliente } = clienteFalso(redCaida);
		const resultado = await registrarPartido(cliente, registro);
		expect(resultado.ok).toBe(false);
		if (!resultado.ok) expect(resultado.error).toContain('fetch failed');
	});
});

describe('registrarPartidoArbitrado', () => {
	const arbitraje = {
		jugadorA: ID_YO,
		jugadorB: ID_RIVAL,
		formato: 'mejor_de_3' as const,
		juegos: [
			{ a: 12, b: 10 },
			{ a: 11, b: 4 }
		]
	};

	it('llama a la función registrar_partido_arbitrado con los dos jugadores', async () => {
		const { cliente, llamadas } = clienteFalso(datos(44));
		expect(await registrarPartidoArbitrado(cliente, arbitraje)).toEqual({ ok: true, datos: 44 });
		expect(llamadas).toEqual([
			{
				metodo: 'rpc',
				argumentos: [
					'registrar_partido_arbitrado',
					{
						p_jugador_a: ID_YO,
						p_jugador_b: ID_RIVAL,
						p_formato: 'mejor_de_3',
						p_juegos: arbitraje.juegos
					}
				]
			}
		]);
	});

	it('con un torneo, envía también p_torneo (tarea 2.8b)', async () => {
		const { cliente, llamadas } = clienteFalso(datos(45));
		await registrarPartidoArbitrado(cliente, { ...arbitraje, torneo: 7 });
		expect(llamadas[0].argumentos[1]).toMatchObject({ p_jugador_a: ID_YO, p_torneo: 7 });
	});

	it('errores de la base de datos y de red', async () => {
		expect(await registrarPartidoArbitrado(clienteFalso(errorSupabase).cliente, arbitraje)).toEqual(
			{ ok: false, error: 'Impossible d’enregistrer le match : permission denied' }
		);
		expect((await registrarPartidoArbitrado(clienteFalso(redCaida).cliente, arbitraje)).ok).toBe(
			false
		);
	});
});

describe('leerJugadoresArbitrables', () => {
	it('lista a los jugadores activos, yo incluido, por nombre', async () => {
		const jugadores = [{ id: ID_YO, nombre: 'Yo Prueba' }];
		const { cliente, llamadas } = clienteFalso(datos(jugadores));
		expect(await leerJugadoresArbitrables(cliente)).toEqual({ ok: true, datos: jugadores });
		expect(llamadas.some((l) => l.metodo === 'neq')).toBe(false);
		expect(llamadas).toContainEqual({ metodo: 'eq', argumentos: ['activo', true] });
		expect(llamadas).toContainEqual({ metodo: 'order', argumentos: ['nombre'] });
	});

	it('errores de Supabase y de red', async () => {
		expect((await leerJugadoresArbitrables(clienteFalso(errorSupabase).cliente)).ok).toBe(false);
		expect((await leerJugadoresArbitrables(clienteFalso(redCaida).cliente)).ok).toBe(false);
	});
});

describe('responderPartido', () => {
	it('llama a la función responder_partido', async () => {
		const { cliente, llamadas } = clienteFalso(datos(null));
		expect(await responderPartido(cliente, 7, 'confirmado')).toEqual({ ok: true, datos: null });
		expect(llamadas).toEqual([
			{
				metodo: 'rpc',
				argumentos: ['responder_partido', { p_partido: 7, p_respuesta: 'confirmado' }]
			}
		]);
	});

	it('devuelve el mensaje de la base de datos si rechaza la respuesta', async () => {
		const { cliente } = clienteFalso(() =>
			Promise.resolve({ data: null, error: { message: 'Ce match a déjà reçu une réponse.' } })
		);
		expect(await responderPartido(cliente, 7, 'rechazado')).toEqual({
			ok: false,
			error: 'Impossible de répondre au match : Ce match a déjà reçu une réponse.'
		});
	});

	it('no lanza excepción si la red falla', async () => {
		const resultado = await responderPartido(clienteFalso(redCaida).cliente, 7, 'confirmado');
		expect(resultado.ok).toBe(false);
		if (!resultado.ok) expect(resultado.error).toContain('fetch failed');
	});

	it('solo acepta confirmado o rechazado', () => {
		expect(esRespuesta('confirmado')).toBe(true);
		expect(esRespuesta('rechazado')).toBe(true);
		expect(esRespuesta('pendiente')).toBe(false);
		expect(esRespuesta(null)).toBe(false);
	});
});

describe('leerRivales', () => {
	it('lista a los activos menos a mí, por nombre', async () => {
		const rivales = [{ id: ID_RIVAL, nombre: 'Rival Prueba' }];
		const { cliente, llamadas } = clienteFalso(datos(rivales));
		expect(await leerRivales(cliente, ID_YO)).toEqual({ ok: true, datos: rivales });
		expect(llamadas).toContainEqual({ metodo: 'from', argumentos: ['jugadores'] });
		expect(llamadas).toContainEqual({ metodo: 'eq', argumentos: ['activo', true] });
		expect(llamadas).toContainEqual({ metodo: 'neq', argumentos: ['id', ID_YO] });
		expect(llamadas).toContainEqual({ metodo: 'order', argumentos: ['nombre'] });
	});

	it('errores de Supabase y de red', async () => {
		expect((await leerRivales(clienteFalso(errorSupabase).cliente, ID_YO)).ok).toBe(false);
		expect((await leerRivales(clienteFalso(redCaida).cliente, ID_YO)).ok).toBe(false);
	});
});

/** Partido de prueba: el criterio de la 1.1, registrado por mí (A) contra el rival (B). */
function fila(cambios: Partial<FilaPartido> = {}): FilaPartido {
	return {
		id: 7,
		fecha: '2026-11-27',
		tipo: 'entrenamiento',
		formato: 'mejor_de_5',
		jugador_a: ID_YO,
		jugador_b: ID_RIVAL,
		ganador: ID_YO,
		estado: 'pendiente',
		registrado_por: ID_YO,
		registrado_en: '2026-11-27T18:00:00Z',
		respondido_en: null,
		validado_automaticamente: false,
		anulado_en: null,
		// Desordenados a propósito: se ordenan por número.
		juegos: [
			{ numero: 3, puntos_a: 11, puntos_b: 5 },
			{ numero: 1, puntos_a: 11, puntos_b: 7 },
			{ numero: 4, puntos_a: 11, puntos_b: 8 },
			{ numero: 2, puntos_a: 9, puntos_b: 11 }
		],
		nombre_a: { nombre: 'Yo Prueba' },
		nombre_b: { nombre: 'Rival Prueba' },
		...cambios
	};
}

describe('desdeMiPunto', () => {
	it('si registré yo: mis puntos primero, victoria, pendiente', () => {
		expect(desdeMiPunto(fila(), ID_YO)).toEqual({
			id: 7,
			fecha: '2026-11-27',
			formato: 'mejor_de_5',
			estado: 'pendiente',
			rival: 'Rival Prueba',
			resultado: 'victoria',
			juegos: [
				{ a: 11, b: 7 },
				{ a: 9, b: 11 },
				{ a: 11, b: 5 },
				{ a: 11, b: 8 }
			],
			registradoPorMi: true,
			arbitrado: false,
			puedoResponder: false,
			validadoAutomaticamente: false,
			// Registrado el 27 nov. a las 18:00 UTC: se valida solo 15 días después.
			validacionAutomaticaEl: '2026-12-12T18:00:00.000Z'
		});
	});

	it('el mismo partido visto por el rival: le dan la vuelta al marcador', () => {
		const visto = desdeMiPunto(fila(), ID_RIVAL);
		expect(visto.rival).toBe('Yo Prueba');
		expect(visto.resultado).toBe('derrota');
		expect(visto.registradoPorMi).toBe(false);
		expect(visto.puedoResponder).toBe(true);
		expect(textoMarcador(visto.juegos)).toBe('1-3 · 7-11, 11-9, 5-11, 8-11');
	});

	it('criterio de la 1.2: quien registró no puede responder', () => {
		// Aunque fuera jugador B (no debería pasar, R13), si lo registré no respondo (R2).
		const registradoPorB = fila({ registrado_por: ID_RIVAL });
		expect(desdeMiPunto(registradoPorB, ID_RIVAL).puedoResponder).toBe(false);
		expect(desdeMiPunto(fila(), ID_YO).puedoResponder).toBe(false);
	});

	it('criterio de la 2.8: si arbitró un tercero, cualquiera de los dos jugadores responde', () => {
		const arbitrado = fila({ registrado_por: ID_ARBITRO });
		expect(desdeMiPunto(arbitrado, ID_YO).puedoResponder).toBe(true);
		expect(desdeMiPunto(arbitrado, ID_RIVAL).puedoResponder).toBe(true);
		expect(desdeMiPunto(arbitrado, ID_YO).registradoPorMi).toBe(false);
		expect(desdeMiPunto(arbitrado, ID_YO).arbitrado).toBe(true);
		// El árbitro no juega: el partido no es suyo y no puede responder.
		expect(desdeMiPunto(arbitrado, ID_ARBITRO).puedoResponder).toBe(false);
	});

	it('un partido ya confirmado o rechazado no se puede responder', () => {
		for (const estado of ['confirmado', 'rechazado'] as const) {
			const respondido = fila({ estado, respondido_en: '2026-11-28T10:00:00Z' });
			expect(desdeMiPunto(respondido, ID_RIVAL).puedoResponder).toBe(false);
		}
	});

	it('criterio de la 1.4: un partido validado solo se marca como automático', () => {
		const automatico = fila({
			estado: 'confirmado',
			respondido_en: '2026-12-12T19:00:00Z',
			validado_automaticamente: true
		});
		const visto = desdeMiPunto(automatico, ID_RIVAL);
		expect(visto.validadoAutomaticamente).toBe(true);
		expect(visto.puedoResponder).toBe(false);
		expect(visto.validacionAutomaticaEl).toBeNull();
		expect(textoEstado(visto.estado, visto.validadoAutomaticamente)).toBe(
			'Confirmé automatiquement'
		);
	});

	it('solo un partido pendiente tiene fecha de validación automática', () => {
		for (const estado of ['confirmado', 'rechazado'] as const) {
			const respondido = fila({ estado, respondido_en: '2026-11-28T10:00:00Z' });
			expect(desdeMiPunto(respondido, ID_YO).validacionAutomaticaEl).toBeNull();
		}
	});

	it('empate en formato libre', () => {
		const empate = fila({
			formato: 'libre',
			ganador: null,
			juegos: [
				{ numero: 1, puntos_a: 11, puntos_b: 9 },
				{ numero: 2, puntos_a: 4, puntos_b: 11 }
			]
		});
		expect(desdeMiPunto(empate, ID_YO).resultado).toBe('empate');
	});

	it('si no se puede leer el nombre del rival', () => {
		expect(desdeMiPunto(fila({ nombre_b: null }), ID_YO).rival).toBe('Joueur inconnu');
	});
});

describe('leerMisPartidos', () => {
	it('busca mis partidos como A o como B, los más recientes primero', async () => {
		const { cliente, llamadas } = clienteFalso(datos([fila()]));
		const resultado = await leerMisPartidos(cliente, ID_YO);
		expect(resultado.ok && resultado.datos.map((p) => p.id)).toEqual([7]);
		expect(llamadas).toContainEqual({ metodo: 'from', argumentos: ['partidos'] });
		expect(llamadas).toContainEqual({
			metodo: 'or',
			argumentos: [`jugador_a.eq.${ID_YO},jugador_b.eq.${ID_YO}`]
		});
		expect(llamadas).toContainEqual({
			metodo: 'order',
			argumentos: ['fecha', { ascending: false }]
		});
	});

	it('sin partidos devuelve una lista vacía', async () => {
		expect(await leerMisPartidos(clienteFalso(datos(null)).cliente, ID_YO)).toEqual({
			ok: true,
			datos: []
		});
	});

	it('errores de Supabase y de red', async () => {
		expect((await leerMisPartidos(clienteFalso(errorSupabase).cliente, ID_YO)).ok).toBe(false);
		expect((await leerMisPartidos(clienteFalso(redCaida).cliente, ID_YO)).ok).toBe(false);
	});
});

describe('partidos de todos para el admin (2.9)', () => {
	it('aLaLista: nombres, juegos en orden desde el jugador A y quién ganó', () => {
		expect(aLaLista(fila({ estado: 'confirmado', respondido_en: '2026-11-28T10:00:00Z' }))).toEqual(
			{
				id: 7,
				fecha: '2026-11-27',
				deTorneo: false,
				nombreA: 'Yo Prueba',
				nombreB: 'Rival Prueba',
				juegos: [
					{ a: 11, b: 7 },
					{ a: 9, b: 11 },
					{ a: 11, b: 5 },
					{ a: 11, b: 8 }
				],
				ganador: 'a',
				validadoAutomaticamente: false
			}
		);
		expect(aLaLista(fila({ ganador: ID_RIVAL, tipo: 'torneo' }))).toMatchObject({
			ganador: 'b',
			deTorneo: true
		});
		expect(aLaLista(fila({ ganador: null, nombre_a: null })).ganador).toBeNull();
		expect(aLaLista(fila({ nombre_a: null })).nombreA).toBe('Joueur inconnu');
	});

	it('leerPartidosConfirmados: solo los confirmados, los más recientes primero', async () => {
		const { cliente, llamadas } = clienteFalso(datos([fila({ estado: 'confirmado' })]));
		const leido = await leerPartidosConfirmados(cliente);
		expect(leido.ok && leido.datos.map((p) => p.id)).toEqual([7]);
		expect(llamadas).toContainEqual({ metodo: 'eq', argumentos: ['estado', 'confirmado'] });
		expect(llamadas).toContainEqual({
			metodo: 'order',
			argumentos: ['fecha', { ascending: false }]
		});
		expect(llamadas).toContainEqual({ metodo: 'limit', argumentos: [200] });
	});

	it('leerPartidosConfirmados: errores de Supabase y de red', async () => {
		expect((await leerPartidosConfirmados(clienteFalso(errorSupabase).cliente)).ok).toBe(false);
		expect((await leerPartidosConfirmados(clienteFalso(redCaida).cliente)).ok).toBe(false);
	});

	it('anularPartido llama a la función anular_partido', async () => {
		const { cliente, llamadas } = clienteFalso(datos(null));
		expect(await anularPartido(cliente, 7)).toEqual({ ok: true, datos: null });
		expect(llamadas).toEqual([{ metodo: 'rpc', argumentos: ['anular_partido', { p_partido: 7 }] }]);
	});

	it('anularPartido devuelve el mensaje de la base de datos', async () => {
		const { cliente } = clienteFalso(() =>
			Promise.resolve({
				data: null,
				error: { message: 'Seul un match confirmé peut être annulé.' }
			})
		);
		expect(await anularPartido(cliente, 7)).toEqual({
			ok: false,
			error: 'Impossible d’annuler le match : Seul un match confirmé peut être annulé.'
		});
		expect((await anularPartido(clienteFalso(redCaida).cliente, 7)).ok).toBe(false);
	});
});

describe('textos de los partidos', () => {
	it('criterio de la 1.1: el partido se muestra pendiente', () => {
		expect(textoEstado('pendiente')).toBe('En attente de confirmation');
		expect(textoEstado('confirmado')).toBe('Confirmé');
		expect(textoEstado('rechazado')).toBe('Refusé');
		expect(textoEstado('anulado')).toBe('Annulé');
	});

	it('"automático" solo cambia el texto de un partido confirmado', () => {
		expect(textoEstado('confirmado', false)).toBe('Confirmé');
		expect(textoEstado('confirmado', true)).toBe('Confirmé automatiquement');
		// No debería pasar (la base de datos lo impide), pero no mentimos.
		expect(textoEstado('pendiente', true)).toBe('En attente de confirmation');
	});

	it('marcador del criterio', () => {
		const juegos = [
			{ a: 11, b: 7 },
			{ a: 9, b: 11 },
			{ a: 11, b: 5 },
			{ a: 11, b: 8 }
		];
		expect(textoMarcador(juegos)).toBe('3-1 · 11-7, 9-11, 11-5, 11-8');
	});

	it('formatos, resultados y fecha', () => {
		expect(textoFormato('libre')).toContain('libres');
		expect(textoFormato('mejor_de_3')).toBe('Au meilleur des 3 jeux');
		expect(textoResultado('empate')).toBe('Égalité');
		expect(fechaCorta('2026-11-27')).toBe('27 nov. 2026');
	});
});

describe('validación automática (R8)', () => {
	it('criterio de la 1.4: registrado el 1 de marzo → se valida el 16 de marzo', () => {
		// 10:00 en París = 9:00 UTC (hora de invierno).
		const limite = fechaValidacionAutomatica('2026-03-01T09:00:00Z');
		expect(limite.toISOString()).toBe('2026-03-16T09:00:00.000Z');
		expect(diaEnFrancia(limite.toISOString())).toBe('16 mars 2026');
	});

	it('acepta el formato de fecha que devuelve Supabase (+00:00)', () => {
		expect(fechaValidacionAutomatica('2026-11-27T18:00:00.123456+00:00').toISOString()).toBe(
			'2026-12-12T18:00:00.123Z'
		);
	});

	it('el día se cuenta en la hora de Francia, no en UTC', () => {
		// 23:30 UTC del 15 de marzo = 0:30 del 16 en París.
		expect(diaEnFrancia('2026-03-15T23:30:00Z')).toBe('16 mars 2026');
	});
});

describe('leerRespuestaAccion', () => {
	it('lee una respuesta correcta', () => {
		expect(leerRespuestaAccion({ respondido: 'confirmado' })).toEqual({
			respondido: 'confirmado',
			error: null
		});
	});

	it('lee un error con su partido o general', () => {
		expect(leerRespuestaAccion({ error: 'Match introuvable.', partido: 4 }).error).toEqual({
			mensaje: 'Match introuvable.',
			partido: 4
		});
		expect(leerRespuestaAccion({ error: 'Match introuvable.', partido: null }).error).toEqual({
			mensaje: 'Match introuvable.',
			partido: null
		});
	});

	it('ignora lo que no viene de `repondre` (otra acción, nada, valores raros)', () => {
		const nada = { respondido: null, error: null };
		expect(leerRespuestaAccion(null)).toEqual(nada);
		expect(leerRespuestaAccion(undefined)).toEqual(nada);
		expect(leerRespuestaAccion({ errores: { nombre: 'x' } })).toEqual(nada);
		expect(leerRespuestaAccion({ respondido: 'anulado' })).toEqual(nada);
	});
});
