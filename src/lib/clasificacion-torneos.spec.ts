import { describe, it, expect } from 'vitest';
import {
	construirClasificacionTorneos,
	leerFiltroTemporada,
	temporadasDisponibles,
	type FilaPlaza
} from './clasificacion-torneos.ts';
import { generarPlazas } from './cuadro.ts';

const T = '2026-2027';

/** Plazas de un jugador en un torneo: una fila por ronda, de la 1 a `hasta`. */
function recorrido(id: string, torneo: number, hasta: number, temporada = T): FilaPlaza[] {
	return Array.from({ length: hasta }, (_, i) => ({
		torneo,
		ronda: i + 1,
		torneos: { temporada },
		jugadores: { id, nombre: `Jugador ${id}` }
	}));
}

describe('construirClasificacionTorneos', () => {
	it('criterio de la 2.5: campeón de un torneo y semifinalista de otro = 150 puntos', () => {
		const filas = [...recorrido('a', 1, 5), ...recorrido('a', 2, 3)];
		expect(construirClasificacionTorneos(filas, T)).toEqual([
			{ puesto: 1, id: 'a', nombre: 'Jugador a', puntos: 150, torneos: 2 }
		]);
	});

	it('da 100, 70, 50, 30 y 10 puntos según la ronda más alta (R21)', () => {
		const filas = [1, 2, 3, 4, 5].flatMap((hasta) => recorrido(`r${hasta}`, 1, hasta));
		expect(construirClasificacionTorneos(filas, T).map((p) => [p.id, p.puntos])).toEqual([
			['r5', 100],
			['r4', 70],
			['r3', 50],
			['r2', 30],
			['r1', 10]
		]);
	});

	it('solo cuentan los torneos de la temporada elegida', () => {
		const filas = [...recorrido('a', 1, 5), ...recorrido('a', 2, 5, '2025-2026')];
		expect(construirClasificacionTorneos(filas, T)).toMatchObject([{ puntos: 100, torneos: 1 }]);
		expect(construirClasificacionTorneos(filas, '2025-2026')).toMatchObject([{ puntos: 100 }]);
		expect(construirClasificacionTorneos(filas, '2024-2025')).toEqual([]);
	});

	it('el orden de las filas no importa: cuenta la ronda más alta', () => {
		const filas = recorrido('a', 1, 4).reverse();
		expect(construirClasificacionTorneos(filas, T)).toMatchObject([{ puntos: 70 }]);
	});

	it('un exento que pierde en cuartos tiene 30 puntos, sin haber jugado la primera ronda', () => {
		// 12 inscritos: los cabezas 1 a 4 pasan solos a cuartos (R18).
		const plazas = generarPlazas([
			'c1',
			'c2',
			'c3',
			'c4',
			'c5',
			'c6',
			'c7',
			'c8',
			'c9',
			'c10',
			'c11',
			'c12'
		]);
		const filas: FilaPlaza[] = plazas
			.filter((p) => p.jugador !== null)
			.map((p) => ({
				torneo: 1,
				ronda: p.ronda,
				torneos: { temporada: T },
				jugadores: { id: p.jugador as string, nombre: p.jugador as string }
			}));
		const clasificacion = construirClasificacionTorneos(filas, T);
		expect(clasificacion.find((p) => p.id === 'c1')?.puntos).toBe(30);
		expect(clasificacion.find((p) => p.id === 'c5')?.puntos).toBe(10);
	});

	it('un torneo en curso ya da los puntos de la ronda alcanzada', () => {
		// Semifinal sin jugar todavía: los dos tienen ya 50 puntos.
		const filas = [...recorrido('a', 1, 3), ...recorrido('b', 1, 3)];
		expect(construirClasificacionTorneos(filas, T).map((p) => p.puntos)).toEqual([50, 50]);
	});

	it('con los mismos puntos comparten puesto y se ordenan por nombre', () => {
		const filas = [
			...recorrido('c', 1, 2).map((f) => ({ ...f, jugadores: { id: 'c', nombre: 'Zoé' } })),
			...recorrido('b', 1, 2).map((f) => ({ ...f, jugadores: { id: 'b', nombre: 'Élodie' } })),
			...recorrido('a', 1, 5),
			...recorrido('d', 1, 1)
		];
		expect(construirClasificacionTorneos(filas, T).map((p) => [p.puesto, p.nombre])).toEqual([
			[1, 'Jugador a'],
			[2, 'Élodie'],
			[2, 'Zoé'],
			[4, 'Jugador d']
		]);
	});

	it('ignora las filas sin jugador o sin torneo', () => {
		const filas: FilaPlaza[] = [
			{ torneo: 1, ronda: 5, torneos: { temporada: T }, jugadores: null },
			{ torneo: 1, ronda: 5, torneos: null, jugadores: { id: 'a', nombre: 'A' } }
		];
		expect(construirClasificacionTorneos(filas, T)).toEqual([]);
	});
});

describe('leerFiltroTemporada', () => {
	it('acepta una temporada de dos años seguidos', () => {
		expect(leerFiltroTemporada('2025-2026', T)).toBe('2025-2026');
	});

	it('cualquier otro valor da la temporada actual', () => {
		for (const valor of [null, '', '2025', '2025-2027', '2026-2025', 'abcd-efgh', '2025-2026x']) {
			expect(leerFiltroTemporada(valor, T)).toBe(T);
		}
	});
});

describe('temporadasDisponibles', () => {
	it('la actual y las que tienen cuadros, sin repetir, de la más reciente a la más antigua', () => {
		const filas = [...recorrido('a', 1, 1, '2024-2025'), ...recorrido('a', 2, 2, T)];
		expect(temporadasDisponibles(filas, '2027-2028')).toEqual(['2027-2028', T, '2024-2025']);
	});

	it('sin cuadros, solo la actual', () => {
		expect(temporadasDisponibles([], T)).toEqual([T]);
	});
});
