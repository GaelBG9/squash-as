import { describe, it, expect } from 'vitest';
import { conSigno, fechaEje, puestoTexto, trazado } from './grafica.ts';

describe('trazado', () => {
	it('con menos de dos valores no hay línea', () => {
		expect(trazado([], { ancho: 100, alto: 50 })).toBeNull();
		expect(trazado([1500], { ancho: 100, alto: 50 })).toBeNull();
	});

	it('líneas rectas: el mínimo abajo y el máximo arriba, respetando el margen', () => {
		const t = trazado([10, 20, 15], { ancho: 100, alto: 50, margen: 5 });
		expect(t?.linea).toBe('M0,45 L50,5 L100,25');
		expect(t?.area).toBe('M0,45 L50,5 L100,25 L100,50 L0,50 Z');
		expect(t?.ultimo).toEqual({ x: 100, y: 50 });
	});

	it('invertido (puestos): el 1.º va arriba', () => {
		const t = trazado([5, 1], { ancho: 100, alto: 50, margen: 5, invertido: true });
		expect(t?.linea).toBe('M0,45 L100,5');
	});

	it('todos iguales: línea recta a media altura', () => {
		const t = trazado([3, 3, 3], { ancho: 100, alto: 50 });
		expect(t?.linea).toBe('M0,25 L50,25 L100,25');
	});

	it('con escala fija, los valores se colocan dentro de ella', () => {
		const t = trazado([50, 100], { ancho: 100, alto: 50, margen: 5, escala: [0, 100] });
		expect(t?.linea).toBe('M0,25 L100,5');
	});

	it('suave: curvas con los puntos de control a mitad de camino', () => {
		const t = trazado([0, 10], { ancho: 100, alto: 50, margen: 5, suave: true });
		expect(t?.linea).toBe('M0,45 C50,45 50,5 100,5');
	});
});

describe('textos de las gráficas', () => {
	it('fechaEje', () => {
		expect(fechaEje('2026-09-12')).toBe('12 sept.');
		expect(fechaEje('2027-01-01')).toBe('1 janv.');
	});

	it('conSigno', () => {
		expect(conSigno(12)).toBe('+12');
		expect(conSigno(-3)).toBe('-3');
		expect(conSigno(0)).toBe('0');
	});

	it('puestoTexto', () => {
		expect(puestoTexto(1)).toBe('1er');
		expect(puestoTexto(4)).toBe('4e');
	});
});
