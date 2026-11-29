import { describe, it, expect } from 'vitest';
import type { FilaPlaza } from './clasificacion-torneos.ts';
import type { FilaPartidoFechada } from './estadisticas.ts';
import {
	esIdJugador,
	evolucionPorcentaje,
	evolucionPuestoNivel,
	evolucionPuestoTorneos,
	evolucionRating,
	variacion,
	type FilaHistorial
} from './evolucion.ts';

const NOMBRES = new Map([
	['ana', 'Ana'],
	['bea', 'Bea'],
	['caro', 'Caro']
]);

function h(jugador: string, partido: number, fecha: string, rating: number): FilaHistorial {
	return { jugador, partido, fecha, rating };
}

describe('evolucionRating', () => {
	it('da el rating redondeado tras cada partido del jugador, en orden cronológico', () => {
		const historial = [
			h('ana', 3, '2026-10-02', 1561.7),
			h('ana', 1, '2026-10-01', 1520.2),
			h('bea', 1, '2026-10-01', 1480),
			h('ana', 2, '2026-10-01', 1540.5)
		];
		expect(evolucionRating(historial, 'ana')).toEqual([
			{ fecha: '2026-10-01', valor: 1520 },
			{ fecha: '2026-10-01', valor: 1541 },
			{ fecha: '2026-10-02', valor: 1562 }
		]);
	});

	it('sin partidos, ninguna fila', () => {
		expect(evolucionRating([h('bea', 1, '2026-10-01', 1480)], 'ana')).toEqual([]);
	});
});

describe('evolucionPuestoNivel', () => {
	it('un punto por día con partidos desde el primero del jugador, y los partidos de los demás también lo mueven', () => {
		const historial = [
			// Día 1: Bea gana a Caro. Ana todavía no ha jugado: no hay punto.
			h('bea', 1, '2026-10-01', 1600),
			h('caro', 1, '2026-10-01', 1400),
			// Día 2: Ana gana a Caro → Bea 1600, Ana 1550, Caro 1350: Ana 2.ª.
			h('ana', 2, '2026-10-02', 1550),
			h('caro', 2, '2026-10-02', 1350),
			// Día 3: Bea pierde contra Caro y baja de Ana: Ana 1.ª sin haber jugado.
			h('bea', 3, '2026-10-03', 1500),
			h('caro', 3, '2026-10-03', 1450)
		];
		expect(evolucionPuestoNivel(historial, NOMBRES, 'ana')).toEqual([
			{ fecha: '2026-10-02', valor: 2 },
			{ fecha: '2026-10-03', valor: 1 }
		]);
	});

	it('se mide al final del día, aunque haya varios partidos esa fecha', () => {
		const historial = [
			h('ana', 1, '2026-10-01', 1600),
			h('bea', 1, '2026-10-01', 1400),
			h('bea', 2, '2026-10-01', 1700),
			h('caro', 2, '2026-10-01', 1300)
		];
		expect(evolucionPuestoNivel(historial, NOMBRES, 'ana')).toEqual([
			{ fecha: '2026-10-01', valor: 2 }
		]);
	});

	it('con el mismo rating, va delante quien va antes por nombre', () => {
		const historial = [h('ana', 1, '2026-10-01', 1500), h('bea', 1, '2026-10-01', 1500)];
		expect(evolucionPuestoNivel(historial, NOMBRES, 'ana')).toEqual([
			{ fecha: '2026-10-01', valor: 1 }
		]);
		expect(evolucionPuestoNivel(historial, NOMBRES, 'bea')).toEqual([
			{ fecha: '2026-10-01', valor: 2 }
		]);
	});

	it('sin partidos del jugador, ninguna fila', () => {
		expect(evolucionPuestoNivel([h('bea', 1, '2026-10-01', 1500)], NOMBRES, 'ana')).toEqual([]);
	});
});

describe('evolucionPuestoTorneos', () => {
	function plaza(torneo: number, ronda: number, id: string, temporada = '2026-2027'): FilaPlaza {
		return {
			torneo,
			ronda,
			torneos: { temporada },
			jugadores: { id, nombre: NOMBRES.get(id) ?? id }
		};
	}

	const FECHAS = new Map([
		[10, '2026-10-15'],
		[11, '2026-12-10'],
		[9, '2026-06-01']
	]);

	it('el puesto acumulado de la temporada tras cada torneo en el que ya había jugado', () => {
		const plazas = [
			// Torneo 10: Bea campeona (100), Ana finalista (70).
			plaza(10, 5, 'bea'),
			plaza(10, 4, 'ana'),
			// Torneo 11: Ana campeona (170 en total), Bea en primera ronda (110).
			plaza(11, 5, 'ana'),
			plaza(11, 1, 'bea'),
			// Torneo 12 sin fecha conocida: no se cuenta.
			plaza(12, 5, 'caro')
		];
		expect(evolucionPuestoTorneos(plazas, FECHAS, '2026-2027', 'ana')).toEqual([
			{ fecha: '2026-10-15', valor: 2 },
			{ fecha: '2026-12-10', valor: 1 }
		]);
	});

	it('los torneos de otra temporada no cuentan ni dan punto', () => {
		const plazas = [plaza(9, 5, 'ana', '2025-2026'), plaza(10, 1, 'ana'), plaza(10, 5, 'bea')];
		expect(evolucionPuestoTorneos(plazas, FECHAS, '2026-2027', 'ana')).toEqual([
			{ fecha: '2026-10-15', valor: 2 }
		]);
	});

	it('sin torneos, ninguna fila', () => {
		expect(evolucionPuestoTorneos([], FECHAS, '2026-2027', 'ana')).toEqual([]);
	});
});

describe('evolucionPorcentaje', () => {
	function partido(
		id: number,
		fecha: string,
		a: string,
		b: string,
		ganador: string | null
	): FilaPartidoFechada {
		return { id, fecha, jugador_a: a, jugador_b: b, ganador, juegos: [] };
	}

	it('% acumulado tras cada partido, en orden; un empate cuenta como jugado (R12)', () => {
		const partidos = [
			partido(3, '2026-10-03', 'ana', 'caro', null),
			partido(1, '2026-10-01', 'ana', 'bea', 'ana'),
			partido(2, '2026-10-01', 'bea', 'ana', 'bea'),
			partido(4, '2026-10-04', 'bea', 'caro', 'bea')
		];
		expect(evolucionPorcentaje(partidos, 'ana')).toEqual([
			{ fecha: '2026-10-01', valor: 100 },
			{ fecha: '2026-10-01', valor: 50 },
			{ fecha: '2026-10-03', valor: 33 }
		]);
	});
});

describe('variacion', () => {
	it('último menos primero', () => {
		expect(
			variacion([
				{ fecha: 'a', valor: 1500 },
				{ fecha: 'b', valor: 1450 },
				{ fecha: 'c', valor: 1620 }
			])
		).toBe(120);
	});

	it('con menos de dos puntos no hay variación', () => {
		expect(variacion([])).toBeNull();
		expect(variacion([{ fecha: 'a', valor: 3 }])).toBeNull();
	});
});

describe('esIdJugador', () => {
	it('acepta un uuid y rechaza cualquier otra cosa', () => {
		expect(esIdJugador('00000000-0000-4000-8000-0000000015e1')).toBe(true);
		expect(esIdJugador('abc')).toBe(false);
		expect(esIdJugador('00000000-0000-4000-8000-0000000015e1,jugador_b.neq.x')).toBe(false);
		expect(esIdJugador('')).toBe(false);
	});
});
