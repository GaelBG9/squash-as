import { describe, it, expect } from 'vitest';
import {
	apuntarPunto,
	calcularMarcador,
	deshacerPunto,
	esMismoPartido,
	juegoTerminado,
	leerGuardado,
	puntosDesdeTexto,
	textoGuardado,
	type Lado
} from './arbitraje.ts';
import { validarMarcador } from './marcador.ts';

/** `n` puntos seguidos para `lado`. */
function seguidos(lado: Lado, n: number): Lado[] {
	return Array.from({ length: n }, () => lado);
}

/** Puntos que llevan un juego a 10-10. */
const DIEZ_IGUALES: Lado[] = Array.from({ length: 10 }, () => ['a', 'b'] as Lado[]).flat();

describe('juegoTerminado', () => {
	it('se gana a 11 con 2 de ventaja', () => {
		expect(juegoTerminado({ a: 11, b: 9 })).toBe(true);
		expect(juegoTerminado({ a: 11, b: 0 })).toBe(true);
		expect(juegoTerminado({ a: 10, b: 8 })).toBe(false);
		expect(juegoTerminado({ a: 11, b: 10 })).toBe(false);
		expect(juegoTerminado({ a: 12, b: 10 })).toBe(true);
		expect(juegoTerminado({ a: 13, b: 14 })).toBe(false);
		expect(juegoTerminado({ a: 13, b: 15 })).toBe(true);
	});
});

describe('calcularMarcador', () => {
	it('sin puntos: 0-0, nada terminado', () => {
		expect(calcularMarcador('mejor_de_3', [])).toEqual({
			juegos: [],
			actual: { a: 0, b: 0 },
			ganadosA: 0,
			ganadosB: 0,
			terminado: false,
			puedeTerminar: false
		});
	});

	it('criterio de la 2.8: con 10-10 el juego no termina en 11-10 sino en 12-10', () => {
		const once = calcularMarcador('mejor_de_3', [...DIEZ_IGUALES, 'a']);
		expect(once.juegos).toEqual([]);
		expect(once.actual).toEqual({ a: 11, b: 10 });

		const doce = calcularMarcador('mejor_de_3', [...DIEZ_IGUALES, 'a', 'a']);
		expect(doce.juegos).toEqual([{ a: 12, b: 10 }]);
		expect(doce.actual).toEqual({ a: 0, b: 0 });
		expect(doce.ganadosA).toBe(1);
	});

	it('al mejor de 3, el partido acaba al ganar 2 juegos', () => {
		const puntos = [...seguidos('a', 11), ...seguidos('b', 11), ...seguidos('a', 11)];
		const estado = calcularMarcador('mejor_de_3', puntos);
		expect(estado.terminado).toBe(true);
		expect(estado.juegos).toEqual([
			{ a: 11, b: 0 },
			{ a: 0, b: 11 },
			{ a: 11, b: 0 }
		]);
		expect([estado.ganadosA, estado.ganadosB]).toEqual([2, 1]);
	});

	it('al mejor de 5 hacen falta 3 juegos: 2-0 no termina', () => {
		const estado = calcularMarcador('mejor_de_5', seguidos('b', 22));
		expect(estado.ganadosB).toBe(2);
		expect(estado.terminado).toBe(false);
		expect(calcularMarcador('mejor_de_5', seguidos('b', 33)).terminado).toBe(true);
	});

	it('en formato libre acaba solo tras 2 juegos (1-1 = empate posible)', () => {
		const estado = calcularMarcador('libre', [...seguidos('a', 11), ...seguidos('b', 11)]);
		expect(estado.terminado).toBe(true);
		expect([estado.ganadosA, estado.ganadosB]).toEqual([1, 1]);
	});

	it('en formato libre se puede terminar tras 1 juego, pero no a mitad de un juego', () => {
		expect(calcularMarcador('libre', seguidos('a', 10)).puedeTerminar).toBe(false);
		expect(calcularMarcador('libre', seguidos('a', 11)).puedeTerminar).toBe(true);
		expect(calcularMarcador('libre', [...seguidos('a', 11), 'b']).puedeTerminar).toBe(false);
		// Los partidos completos solo acaban al ganar los juegos necesarios.
		expect(calcularMarcador('mejor_de_3', seguidos('a', 11)).puedeTerminar).toBe(false);
	});

	it('ignora los puntos de más tras el final', () => {
		const estado = calcularMarcador('mejor_de_3', seguidos('a', 25));
		expect(estado.juegos).toHaveLength(2);
		expect(estado.actual).toEqual({ a: 0, b: 0 });
	});

	it('el resultado final pasa las reglas de siempre del marcador', () => {
		const puntos = [
			...DIEZ_IGUALES,
			'b',
			'b',
			...seguidos('a', 11),
			...seguidos('a', 11)
		] as Lado[];
		const estado = calcularMarcador('mejor_de_3', puntos);
		expect(validarMarcador('mejor_de_3', estado.juegos)).toEqual({
			ok: true,
			ganador: 'a',
			juegosA: 2,
			juegosB: 1
		});
	});
});

describe('apuntarPunto y deshacerPunto', () => {
	it('apunta el punto al final de la lista', () => {
		expect(apuntarPunto('libre', ['a'], 'b')).toEqual(['a', 'b']);
	});

	it('con el partido terminado, no apunta nada', () => {
		const final = seguidos('a', 22);
		expect(apuntarPunto('mejor_de_3', final, 'b')).toEqual(final);
	});

	it('deshacer el punto que cerró un juego vuelve a abrirlo', () => {
		const puntos = deshacerPunto([...DIEZ_IGUALES, 'a', 'a']);
		const estado = calcularMarcador('mejor_de_3', puntos);
		expect(estado.juegos).toEqual([]);
		expect(estado.actual).toEqual({ a: 11, b: 10 });
	});

	it('deshacer el punto final reabre el partido', () => {
		const puntos = deshacerPunto(seguidos('a', 22));
		expect(calcularMarcador('mejor_de_3', puntos).terminado).toBe(false);
	});

	it('deshacer sin puntos no hace nada', () => {
		expect(deshacerPunto([])).toEqual([]);
	});
});

describe('puntosDesdeTexto', () => {
	it('lee la lista de puntos', () => {
		expect(puntosDesdeTexto('aab')).toEqual(['a', 'a', 'b']);
		expect(puntosDesdeTexto('')).toEqual([]);
	});

	it('rechaza otras letras y textos demasiado largos', () => {
		expect(puntosDesdeTexto('abc')).toBeNull();
		expect(puntosDesdeTexto('a'.repeat(991))).toBeNull();
	});
});

describe('guardado en el navegador', () => {
	const partido = {
		jugadorA: 'id-a',
		jugadorB: 'id-b',
		formato: 'mejor_de_5' as const,
		puntos: ['a', 'b', 'b'] as Lado[]
	};

	it('lo guardado se vuelve a leer igual', () => {
		expect(leerGuardado(textoGuardado(partido))).toEqual(partido);
	});

	it('nada guardado o datos raros: null', () => {
		expect(leerGuardado(null)).toBeNull();
		expect(leerGuardado('no es json')).toBeNull();
		expect(leerGuardado('null')).toBeNull();
		expect(leerGuardado(JSON.stringify({ ...partido, puntos: 'abz' }))).toBeNull();
		expect(leerGuardado(JSON.stringify({ ...partido, formato: 'mejor_de_7' }))).toBeNull();
		expect(leerGuardado(JSON.stringify({ ...partido, jugadorA: 3 }))).toBeNull();
	});

	it('un partido de torneo guarda también el torneo', () => {
		const deTorneo = { ...partido, torneo: 7 };
		expect(leerGuardado(textoGuardado(deTorneo))).toEqual(deTorneo);
	});

	it('un torneo ilegible descarta lo guardado', () => {
		for (const torneo of ['7', 0, -1, 1.5, null]) {
			expect(leerGuardado(JSON.stringify({ ...partido, puntos: 'ab', torneo }))).toBeNull();
		}
	});
});

describe('esMismoPartido', () => {
	const base = { jugadorA: 'id-a', jugadorB: 'id-b' };

	it('mismos jugadores en cualquier orden y mismo torneo', () => {
		expect(esMismoPartido(base, { jugadorA: 'id-b', jugadorB: 'id-a' })).toBe(true);
		expect(esMismoPartido({ ...base, torneo: 7 }, { ...base, torneo: 7 })).toBe(true);
	});

	it('otro jugador u otro torneo: otro partido', () => {
		expect(esMismoPartido(base, { ...base, jugadorB: 'id-c' })).toBe(false);
		expect(esMismoPartido(base, { ...base, torneo: 7 })).toBe(false);
		expect(esMismoPartido({ ...base, torneo: 7 }, { ...base, torneo: 8 })).toBe(false);
	});
});
