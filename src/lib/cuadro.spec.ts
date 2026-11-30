import { describe, it, expect } from 'vitest';
import {
	ORDEN_CABEZAS,
	RONDA_CAMPEON,
	buscarCruce,
	cabezaDePosicion,
	cambiarCuadro,
	campeonDe,
	colocarConsolacion,
	construirCuadro,
	generarPlazas,
	juegosDesde,
	leerCuadro,
	leerPartidosDeTorneo,
	nombreCruce,
	partidoDeCruce,
	type PartidoTorneo,
	type Plaza
} from './cuadro.ts';
import type { EstadoPartido } from './partidos.ts';
import type { ClienteSupabase } from './supabase.ts';
import type { Inscrito } from './torneos.ts';

/** N jugadores de prueba ya ordenados: el jugador "j1" es el cabeza 1. */
function jugadores(n: number): Inscrito[] {
	return Array.from({ length: n }, (_, i) => ({ id: `j${i + 1}`, nombre: `Joueur ${i + 1}` }));
}

function cuadroCon(n: number) {
	return construirCuadro(generarPlazas(jugadores(n)));
}

/** Ids de los jugadores que ya ocupan una plaza de la ronda dada. */
function enRonda(plazas: Plaza[], ronda: number) {
	return plazas.filter((p) => p.ronda === ronda && p.jugador).map((p) => p.jugador?.id);
}

describe('orden de los cabezas de serie', () => {
	it('contiene cada cabeza del 1 al 16 una vez', () => {
		expect([...ORDEN_CABEZAS].sort((a, b) => a - b)).toEqual(
			Array.from({ length: 16 }, (_, i) => i + 1)
		);
	});

	it('cada cabeza k se enfrenta al 17 - k en primera ronda', () => {
		for (let p = 0; p < 16; p += 2) {
			expect(ORDEN_CABEZAS[p] + ORDEN_CABEZAS[p + 1]).toBe(17);
		}
	});

	it('el 1 está en la mitad de arriba y el 2 en la de abajo: solo se cruzan en la final', () => {
		expect(cabezaDePosicion(1)).toBe(1);
		expect(ORDEN_CABEZAS.indexOf(2)).toBeGreaterThanOrEqual(8);
	});

	it('los cabezas 1 a 4 están en cuartos distintos del cuadro', () => {
		const cuarto = (cabeza: number) => Math.floor(ORDEN_CABEZAS.indexOf(cabeza as 1) / 4);
		expect(new Set([1, 2, 3, 4].map(cuarto)).size).toBe(4);
	});

	it('una posición fuera del cuadro da error', () => {
		expect(() => cabezaDePosicion(17)).toThrow(RangeError);
	});
});

describe('generarPlazas y construirCuadro (R16, R18, historia 5)', () => {
	it('16 inscritos: 8 partidos en primera ronda y nadie pasa solo', () => {
		const plazas = generarPlazas(jugadores(16));
		expect(plazas).toHaveLength(16);
		const [primera, cuartos] = construirCuadro(plazas);
		expect(primera.cruces.filter((c) => c.estado === 'partido')).toHaveLength(8);
		expect(cuartos.cruces.every((c) => c.estado === 'por_decidir')).toBe(true);
	});

	it('16 inscritos: el cabeza 1 juega contra el 16 y el 8 contra el 9', () => {
		const [primera] = cuadroCon(16);
		const cabezas = primera.cruces.map((c) =>
			[c.arriba, c.abajo].map((l) => (l.tipo === 'jugador' ? l.cabeza : null))
		);
		expect(cabezas[0]).toEqual([1, 16]);
		expect(cabezas[1]).toEqual([8, 9]);
		expect(cabezas[7]).toEqual([2, 15]);
	});

	it('12 inscritos: los cabezas 1 a 4 pasan solos a cuartos y hay 4 partidos', () => {
		const plazas = generarPlazas(jugadores(12));
		expect(enRonda(plazas, 2).sort()).toEqual(['j1', 'j2', 'j3', 'j4']);
		const [primera] = construirCuadro(plazas);
		expect(primera.cruces.filter((c) => c.estado === 'partido')).toHaveLength(4);
		expect(primera.cruces.filter((c) => c.estado === 'exento')).toHaveLength(4);
	});

	it('12 inscritos: cada exento pasa a la plaza p de cuartos (como en el SQL)', () => {
		const cuartos = generarPlazas(jugadores(12)).filter((p) => p.ronda === 2);
		expect(cuartos.map((p) => [p.posicion, p.jugador?.id])).toEqual([
			[1, 'j1'],
			[4, 'j4'],
			[5, 'j3'],
			[8, 'j2']
		]);
	});

	it('9 inscritos: un solo partido en primera ronda (8 contra 9)', () => {
		const plazas = generarPlazas(jugadores(9));
		const [primera, cuartos] = construirCuadro(plazas);
		const partidos = primera.cruces.filter((c) => c.estado === 'partido');
		expect(partidos).toHaveLength(1);
		expect(partidos[0].arriba).toMatchObject({ cabeza: 8 });
		expect(partidos[0].abajo).toMatchObject({ cabeza: 9 });
		// El cabeza 1 espera en cuartos al ganador de 8 contra 9.
		expect(cuartos.cruces[0]).toMatchObject({
			arriba: { tipo: 'jugador', cabeza: 1 },
			abajo: { tipo: 'por_decidir' }
		});
	});

	it('2 inscritos: pasan solos hasta la final, uno contra otro', () => {
		const plazas = generarPlazas(jugadores(2));
		expect(plazas).toHaveLength(16 + 8 + 4 + 2);
		const final = construirCuadro(plazas)[3];
		expect(final.nombre).toBe('Finale');
		expect(final.cruces).toEqual([
			{
				arriba: { tipo: 'jugador', jugador: jugadores(2)[0], cabeza: 1 },
				abajo: { tipo: 'jugador', jugador: jugadores(2)[1], cabeza: 2 },
				estado: 'partido'
			}
		]);
	});

	it('5 inscritos: dos plazas vacías juntas dejan vacía la siguiente', () => {
		const [primera, cuartos, semis] = cuadroCon(5);
		// 8 contra 9, 6 contra 11 y 7 contra 10: los seis cabezas no existen.
		expect(primera.cruces.filter((c) => c.estado === 'vacio')).toHaveLength(3);
		// En cuartos, el 1 espera al 8-9 (vacío): pasa solo a semifinales.
		expect(cuartos.cruces[0].estado).toBe('exento');
		// El 4 contra el 5 es el único partido de verdad.
		expect(cuartos.cruces.filter((c) => c.estado === 'partido')).toHaveLength(1);
		expect(semis.cruces[0]).toMatchObject({
			arriba: { tipo: 'jugador', cabeza: 1 },
			abajo: { tipo: 'por_decidir' }
		});
	});

	it('menos de 2 o más de 16 inscritos da error', () => {
		expect(() => generarPlazas(jugadores(1))).toThrow(RangeError);
		expect(() => generarPlazas(jugadores(17))).toThrow(RangeError);
	});

	it('sin plazas (cuadro aún no generado), todo está por decidir', () => {
		const rondas = construirCuadro([]);
		expect(rondas.map((r) => r.cruces.length)).toEqual([8, 4, 2, 1]);
		expect(rondas.every((r) => r.cruces.every((c) => c.estado === 'por_decidir'))).toBe(true);
	});
});

describe('partidos de torneo (R19, tarea 2.3)', () => {
	// Los mismos casos que supabase/tests/0012_partidos_torneo.sql: con 4 inscritos,
	// las semifinales son 1 contra 4 (cruce 1) y 3 contra 2 (cruce 2).
	const plazas4 = generarPlazas(jugadores(4));

	it('buscarCruce: con 4 inscritos, el 1 y el 4 se enfrentan en semifinales', () => {
		expect(buscarCruce(plazas4, 'j1', 'j4')).toEqual({ cuadro: 'principal', ronda: 3, cruce: 1 });
		// El orden de los dos jugadores no importa.
		expect(buscarCruce(plazas4, 'j4', 'j1')).toEqual({ cuadro: 'principal', ronda: 3, cruce: 1 });
		expect(buscarCruce(plazas4, 'j3', 'j2')).toEqual({ cuadro: 'principal', ronda: 3, cruce: 2 });
	});

	it('buscarCruce: dos jugadores que no se enfrentan (todavía) dan null', () => {
		// El 1 y el 2 solo se cruzarían en la final, que aún no tiene plazas.
		expect(buscarCruce(plazas4, 'j1', 'j2')).toBeNull();
		expect(buscarCruce(plazas4, 'j1', 'j1')).toBeNull();
		expect(buscarCruce(plazas4, 'j1', 'nadie')).toBeNull();
	});

	it('buscarCruce: con 16 inscritos, el 8 y el 9 juegan el cruce 2 de primera ronda', () => {
		expect(buscarCruce(generarPlazas(jugadores(16)), 'j8', 'j9')).toEqual({
			cuadro: 'principal',
			ronda: 1,
			cruce: 2
		});
	});

	it('buscarCruce: el ganador de cada semifinal se cruza con el otro en la final', () => {
		const conFinal: Plaza[] = [
			...plazas4,
			{ ronda: 4, posicion: 1, jugador: jugadores(4)[0] },
			{ ronda: 4, posicion: 2, jugador: jugadores(4)[2] }
		];
		expect(buscarCruce(conFinal, 'j3', 'j1')).toEqual({ cuadro: 'principal', ronda: 4, cruce: 1 });
	});

	it('buscarCruce: la plaza del campeón no es un cruce', () => {
		const conCampeon: Plaza[] = [
			{ ronda: RONDA_CAMPEON, posicion: 1, jugador: jugadores(1)[0] },
			{ ronda: RONDA_CAMPEON, posicion: 2, jugador: jugadores(2)[1] }
		];
		expect(buscarCruce(conCampeon, 'j1', 'j2')).toBeNull();
	});

	it('campeonDe: quien ocupa la ronda 5, o nadie si la final no se ha jugado', () => {
		expect(campeonDe(plazas4)).toBeNull();
		const campeon = jugadores(3)[2];
		expect(campeonDe([...plazas4, { ronda: RONDA_CAMPEON, posicion: 1, jugador: campeon }])).toBe(
			campeon
		);
	});

	const partido = (cambios: Partial<PartidoTorneo>): PartidoTorneo => ({
		id: 1,
		jugador_a: 'j1',
		jugador_b: 'j4',
		ganador: 'j1',
		estado: 'pendiente',
		juegos: [],
		...cambios
	});

	it('partidoDeCruce: el pendiente o el confirmado, en cualquier orden de jugadores', () => {
		const pendiente = partido({ id: 2 });
		expect(partidoDeCruce([pendiente], 'j4', 'j1')).toBe(pendiente);
		const confirmado = partido({ id: 3, estado: 'confirmado' });
		expect(partidoDeCruce([pendiente, confirmado], 'j1', 'j4')).toBe(confirmado);
	});

	it('partidoDeCruce: un rechazado o anulado no cuenta, ni un partido de otros jugadores', () => {
		const rechazado = partido({ estado: 'rechazado' });
		const anulado = partido({ id: 5, estado: 'anulado' });
		const otros = partido({ jugador_a: 'j2', jugador_b: 'j3' });
		expect(partidoDeCruce([rechazado, anulado, otros], 'j1', 'j4')).toBeNull();
	});

	it('juegosDesde: los puntos contados desde cada jugador, en orden', () => {
		const jugado = partido({
			juegos: [
				{ numero: 2, puntos_a: 8, puntos_b: 11 },
				{ numero: 1, puntos_a: 11, puntos_b: 5 }
			]
		});
		expect(juegosDesde(jugado, 'j1')).toEqual([
			{ a: 11, b: 5 },
			{ a: 8, b: 11 }
		]);
		expect(juegosDesde(jugado, 'j4')).toEqual([
			{ a: 5, b: 11 },
			{ a: 11, b: 8 }
		]);
	});
});

describe('cuadro de consolación (R20, tarea 2.4)', () => {
	// Los mismos casos que supabase/tests/0013_consolacion.sql. Cabeza que juega
	// arriba en cada cruce de 1.ª ronda; abajo juega el 17 - cabeza.
	const ARRIBA = [1, 8, 5, 4, 3, 6, 7, 2];

	/** Partido confirmado en que `ganador` gana a `perdedor`. */
	function gana(ganador: number, perdedor: number, estado: EstadoPartido = 'confirmado') {
		return { jugador_a: `j${ganador}`, jugador_b: `j${perdedor}`, ganador: `j${ganador}`, estado };
	}

	const deConsolacion = (plazas: Plaza[]) => plazas.filter((p) => p.cuadro === 'consolacion');
	const enConsolacion = (plazas: Plaza[], ronda: number, posicion: number) =>
		deConsolacion(plazas).find((p) => p.ronda === ronda && p.posicion === posicion);

	it('16 inscritos: sin partidos jugados, la consolación está vacía', () => {
		expect(deConsolacion(colocarConsolacion(generarPlazas(jugadores(16)), []))).toEqual([]);
	});

	it('16 inscritos: los 8 perdedores entran, cada uno en la posición de su cruce (historia 10)', () => {
		const partidos = ARRIBA.map((k) => gana(k, 17 - k));
		const plazas = colocarConsolacion(generarPlazas(jugadores(16)), partidos);
		expect(deConsolacion(plazas)).toHaveLength(8);
		ARRIBA.forEach((k, i) => {
			expect(enConsolacion(plazas, 2, i + 1)?.jugador?.id).toBe(`j${17 - k}`);
		});
	});

	it('12 inscritos: los cruces de los cabezas 1 a 4 dejan un exento y nadie más está decidido', () => {
		const plazas = deConsolacion(colocarConsolacion(generarPlazas(jugadores(12)), []));
		expect(plazas.map((p) => [p.ronda, p.posicion, p.jugador])).toEqual([
			[2, 1, null],
			[2, 4, null],
			[2, 5, null],
			[2, 8, null]
		]);
	});

	it('12 inscritos: un partido pendiente no manda a nadie; confirmado, el 9 pasa solo el exento', () => {
		const cuadro = generarPlazas(jugadores(12));
		const pendiente = colocarConsolacion(cuadro, [gana(8, 9, 'pendiente')]);
		expect(deConsolacion(pendiente).every((p) => p.jugador === null)).toBe(true);

		const confirmado = colocarConsolacion(cuadro, [gana(8, 9)]);
		expect(enConsolacion(confirmado, 2, 2)?.jugador?.id).toBe('j9');
		expect(enConsolacion(confirmado, 3, 1)?.jugador?.id).toBe('j9');
		// El ganador (8) sigue en el principal y no entra en la consolación.
		expect(deConsolacion(confirmado).some((p) => p.jugador?.id === 'j8')).toBe(false);
	});

	it('un partido rechazado no manda a nadie a la consolación', () => {
		const plazas = colocarConsolacion(generarPlazas(jugadores(12)), [gana(8, 9, 'rechazado')]);
		expect(enConsolacion(plazas, 2, 2)).toBeUndefined();
	});

	it('10 inscritos: los exentos dobles se resuelven y los 2 perdedores llegan solos a la final', () => {
		const cuadro = generarPlazas(jugadores(10));
		const alGenerar = colocarConsolacion(cuadro, []);
		expect(enConsolacion(alGenerar, 3, 2)?.jugador).toBeNull();
		expect(enConsolacion(alGenerar, 3, 3)?.jugador).toBeNull();
		expect(deConsolacion(alGenerar).some((p) => p.jugador !== null)).toBe(false);

		const plazas = colocarConsolacion(cuadro, [gana(8, 9), gana(7, 10)]);
		expect(enConsolacion(plazas, 4, 1)?.jugador?.id).toBe('j9');
		expect(enConsolacion(plazas, 4, 2)?.jugador?.id).toBe('j10');
		const final = construirCuadro(plazas, 'consolacion').at(-1);
		expect(final?.cruces[0].estado).toBe('partido');
	});

	it('9 inscritos: con un solo perdedor no hay consolación', () => {
		const plazas = colocarConsolacion(generarPlazas(jugadores(9)), [gana(8, 9)]);
		expect(deConsolacion(plazas)).toEqual([]);
	});

	it('colocar la consolación otra vez no cambia nada', () => {
		const partidos = [gana(8, 9), gana(5, 12)];
		const una = colocarConsolacion(generarPlazas(jugadores(12)), partidos);
		expect(colocarConsolacion(una, partidos)).toEqual(una);
	});

	it('buscarCruce: encuentra el cruce de consolación (16 contra 9) y no mezcla cuadros', () => {
		const partidos = ARRIBA.map((k) => gana(k, 17 - k));
		const plazas = colocarConsolacion(generarPlazas(jugadores(16)), partidos);
		expect(buscarCruce(plazas, 'j9', 'j16')).toEqual({ cuadro: 'consolacion', ronda: 2, cruce: 1 });
		// 12 (cruce 3) juega contra 13 (cruce 4), no contra 15 (cruce 8).
		expect(buscarCruce(plazas, 'j12', 'j15')).toBeNull();
		expect(buscarCruce(plazas, 'j8', 'j9')).toEqual({ cuadro: 'principal', ronda: 1, cruce: 2 });
	});

	it('construirCuadro: la consolación empieza en cuartos y enseña los cabezas del principal', () => {
		const plazas = colocarConsolacion(generarPlazas(jugadores(16)), [gana(8, 9)]);
		const rondas = construirCuadro(plazas, 'consolacion');
		expect(rondas.map((r) => r.nombre)).toEqual(['Quarts de finale', 'Demi-finales', 'Finale']);
		expect(rondas[0].cruces[0].abajo).toEqual({
			tipo: 'jugador',
			jugador: jugadores(9)[8],
			cabeza: 9
		});
		expect(rondas[0].cruces[0].arriba).toEqual({ tipo: 'por_decidir' });
	});

	it('campeonDe: el ganador de la consolación no es el campeón del torneo', () => {
		const ganador = jugadores(10)[9];
		const plazas: Plaza[] = [
			{ cuadro: 'consolacion', ronda: RONDA_CAMPEON, posicion: 1, jugador: ganador }
		];
		expect(campeonDe(plazas)).toBeNull();
		expect(campeonDe(plazas, 'consolacion')).toBe(ganador);
	});

	it('nombreCruce: la ronda, con "Consolante" delante en la consolación', () => {
		expect(nombreCruce('principal', 4)).toBe('Finale');
		expect(nombreCruce('consolacion', 2)).toBe('Consolante · Quarts de finale');
	});
});

describe('acceso a Supabase', () => {
	function clienteFalso(respuesta: { data: unknown; error: { message: string } | null }) {
		const llamadas: unknown[][] = [];
		const consulta: Record<string, (...argumentos: unknown[]) => unknown> = {};
		for (const metodo of ['from', 'select', 'eq', 'order']) {
			consulta[metodo] = (...argumentos) => {
				llamadas.push([metodo, ...argumentos]);
				return consulta;
			};
		}
		consulta.overrideTypes = () => Promise.resolve(respuesta);
		consulta.rpc = (...argumentos) => {
			llamadas.push(['rpc', ...argumentos]);
			return Promise.resolve(respuesta);
		};
		return { cliente: consulta as unknown as ClienteSupabase, llamadas };
	}

	it('leerCuadro lee los dos cuadros del torneo', async () => {
		const plaza = { ronda: 1, posicion: 1, jugador: jugadores(1)[0] };
		const { cliente, llamadas } = clienteFalso({ data: [plaza], error: null });
		expect(await leerCuadro(cliente, 7)).toEqual({ ok: true, datos: [plaza] });
		expect(llamadas).toContainEqual(['from', 'cuadros']);
		expect(llamadas).toContainEqual(['eq', 'torneo', 7]);
		expect(llamadas).toContainEqual([
			'select',
			'cuadro, ronda, posicion, jugador:jugadores(id, nombre)'
		]);
	});

	it('leerCuadro devuelve el error en francés', async () => {
		const { cliente } = clienteFalso({ data: null, error: { message: 'boom' } });
		expect(await leerCuadro(cliente, 7)).toEqual({
			ok: false,
			error: 'Impossible de lire le tableau : boom'
		});
	});

	it('leerPartidosDeTorneo lee los partidos del torneo con sus juegos', async () => {
		const { cliente, llamadas } = clienteFalso({ data: [], error: null });
		expect(await leerPartidosDeTorneo(cliente, 7)).toEqual({ ok: true, datos: [] });
		expect(llamadas).toContainEqual(['from', 'partidos']);
		expect(llamadas).toContainEqual(['eq', 'torneo', 7]);
	});

	it('leerPartidosDeTorneo devuelve el error en francés', async () => {
		const { cliente } = clienteFalso({ data: null, error: { message: 'boom' } });
		expect(await leerPartidosDeTorneo(cliente, 7)).toEqual({
			ok: false,
			error: 'Impossible de lire les matchs du tournoi : boom'
		});
	});

	it('cambiarCuadro llama a generar_cuadro o borrar_cuadro', async () => {
		const { cliente, llamadas } = clienteFalso({ data: null, error: null });
		expect(await cambiarCuadro(cliente, 'generar', 7)).toEqual({ ok: true, datos: null });
		expect(await cambiarCuadro(cliente, 'borrar', 7)).toEqual({ ok: true, datos: null });
		expect(llamadas).toEqual([
			['rpc', 'generar_cuadro', { p_torneo: 7 }],
			['rpc', 'borrar_cuadro', { p_torneo: 7 }]
		]);
	});

	it('cambiarCuadro devuelve el mensaje de la base de datos', async () => {
		const { cliente } = clienteFalso({
			data: null,
			error: { message: 'Le tableau est déjà généré.' }
		});
		expect(await cambiarCuadro(cliente, 'generar', 7)).toEqual({
			ok: false,
			error: 'Impossible de générer le tableau : Le tableau est déjà généré.'
		});
	});
});
