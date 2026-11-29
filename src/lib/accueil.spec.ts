import { describe, it, expect } from 'vitest';
import { miPuesto, proximoTorneo, textoPuesto } from './accueil.ts';

describe('miPuesto', () => {
	const clasificacion = [
		{ id: 'ana', puesto: 1 },
		{ id: 'yo', puesto: 2 },
		{ id: 'luis', puesto: 2 }
	];

	it('devuelve mi puesto, aunque esté empatado con otro', () => {
		expect(miPuesto(clasificacion, 'yo')).toBe(2);
	});

	it('null si todavía no salgo en la clasificación', () => {
		expect(miPuesto(clasificacion, 'nuevo')).toBeNull();
		expect(miPuesto([], 'yo')).toBeNull();
	});
});

describe('textoPuesto', () => {
	it('1er para el primero y "e" para los demás', () => {
		expect(textoPuesto(1)).toBe('1er');
		expect(textoPuesto(2)).toBe('2e');
		expect(textoPuesto(11)).toBe('11e');
	});
});

describe('proximoTorneo', () => {
	const torneo = (id: number, fecha: string) => ({ id, nombre: `T${id}`, fecha, temporada: '' });

	it('el más cercano a partir de hoy', () => {
		const torneos = [torneo(1, '2027-03-15'), torneo(2, '2026-12-05'), torneo(3, '2026-10-01')];
		expect(proximoTorneo(torneos, '2026-11-29')?.id).toBe(2);
	});

	it('un torneo de hoy cuenta (se está jugando)', () => {
		expect(proximoTorneo([torneo(1, '2026-11-29')], '2026-11-29')?.id).toBe(1);
	});

	it('null si todos ya pasaron o no hay ninguno', () => {
		expect(proximoTorneo([torneo(1, '2026-11-28')], '2026-11-29')).toBeNull();
		expect(proximoTorneo([], '2026-11-29')).toBeNull();
	});
});
