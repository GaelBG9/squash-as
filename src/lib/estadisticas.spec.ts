import { describe, it, expect } from 'vitest';
import {
	construirEstadisticas,
	estadisticasDe,
	porcentaje,
	textoGanadosPerdidos,
	textoPartidos,
	type FilaPartidoEstadisticas
} from './estadisticas.ts';

/** Partido entre `a` y `b` con juegos escritos como [puntos de a, puntos de b]. */
function partido(
	a: string,
	b: string,
	ganador: string | null,
	juegos: [number, number][]
): FilaPartidoEstadisticas {
	return {
		jugador_a: a,
		jugador_b: b,
		ganador,
		juegos: juegos.map(([puntos_a, puntos_b]) => ({ puntos_a, puntos_b }))
	};
}

// Yo: gano 2-0 como jugador A, pierdo 1-2 como jugador B y gano 3-1 como jugador B.
const FILAS = [
	partido('yo', 'ana', 'yo', [
		[11, 7],
		[11, 9]
	]),
	partido('ana', 'yo', 'ana', [
		[11, 5],
		[8, 11],
		[11, 6]
	]),
	partido('luis', 'yo', 'yo', [
		[7, 11],
		[11, 9],
		[5, 11],
		[10, 12]
	])
];

describe('estadisticasDe', () => {
	it('criterio de la 2.6: 3 partidos confirmados, 2 ganados', () => {
		const e = estadisticasDe(FILAS, 'yo');
		expect(e).toMatchObject({ partidos: 3, victorias: 2, empates: 0, derrotas: 1 });
		expect(textoPartidos(e)).toBe('2 victoires / 1 défaite - 67 %');
	});

	it('cuenta juegos y puntos del lado correcto, sea jugador A o B', () => {
		expect(estadisticasDe(FILAS, 'yo')).toMatchObject({
			juegosGanados: 6, // 2 + 1 + 3
			juegosPerdidos: 3, // 0 + 2 + 1
			// Como A: 11+11; como B: 5+11+6 y 11+9+11+12.
			puntosGanados: 22 + 22 + 43,
			// Como A: 7+9; como B: 11+8+11 y 7+11+5+10.
			puntosPerdidos: 16 + 30 + 33
		});
		// Ana ve el otro lado de sus dos partidos contra mí.
		expect(estadisticasDe(FILAS, 'ana')).toMatchObject({
			partidos: 2,
			victorias: 1,
			derrotas: 1,
			juegosGanados: 2,
			juegosPerdidos: 3,
			puntosGanados: 16 + 30,
			puntosPerdidos: 22 + 22
		});
	});

	it('un empate cuenta como partido jugado, pero no como victoria', () => {
		const filas = [
			...FILAS,
			partido('yo', 'luis', null, [
				[11, 4],
				[6, 11]
			])
		];
		const e = estadisticasDe(filas, 'yo');
		expect(e).toMatchObject({ partidos: 4, victorias: 2, empates: 1, derrotas: 1 });
		expect(textoPartidos(e)).toBe('2 victoires / 1 nul / 1 défaite - 50 %');
		expect(textoPartidos(estadisticasDe(filas, 'luis'))).toBe(
			'0 victoire / 1 nul / 1 défaite - 0 %'
		);
	});

	it('un jugador sin partidos tiene todo a cero y ningún porcentaje', () => {
		const e = estadisticasDe(FILAS, 'nadie');
		expect(e.partidos).toBe(0);
		expect(textoPartidos(e)).toBe('0 victoire / 0 défaite');
		expect(textoGanadosPerdidos(0, 0)).toBe('0 gagnés / 0 perdus');
	});
});

describe('construirEstadisticas', () => {
	it('solo los jugadores con partidos, por orden alfabético', () => {
		const jugadores = [
			{ id: 'yo', nombre: 'Zoé' },
			{ id: 'ana', nombre: 'Élodie' },
			{ id: 'luis', nombre: 'Bruno' },
			{ id: 'sin', nombre: 'Aline' }
		];
		expect(
			construirEstadisticas(FILAS, jugadores).map((j) => [j.nombre, j.estadisticas.partidos])
		).toEqual([
			['Bruno', 1],
			['Élodie', 2],
			['Zoé', 3]
		]);
	});
});

describe('textos', () => {
	it('singular con 0 y 1, plural desde 2', () => {
		const base = {
			partidos: 2,
			empates: 0,
			juegosGanados: 0,
			juegosPerdidos: 0,
			puntosGanados: 0,
			puntosPerdidos: 0
		};
		expect(textoPartidos({ ...base, victorias: 1, derrotas: 1 })).toBe(
			'1 victoire / 1 défaite - 50 %'
		);
		expect(textoPartidos({ ...base, victorias: 2, derrotas: 0 })).toBe(
			'2 victoires / 0 défaite - 100 %'
		);
	});

	it('juegos y puntos con su porcentaje', () => {
		expect(textoGanadosPerdidos(6, 3)).toBe('6 gagnés / 3 perdus - 67 %');
	});

	it('porcentaje redondeado', () => {
		expect(porcentaje(2, 3)).toBe(67);
		expect(porcentaje(1, 3)).toBe(33);
		expect(porcentaje(0, 0)).toBeNull();
	});
});
