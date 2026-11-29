/**
 * Marcador para arbitrar un partido punto a punto (R23).
 *
 * El partido se guarda como la lista de puntos en orden: `['a', 'a', 'b', ...]`
 * (quién ganó cada punto). Todo lo demás (marcador del juego, juegos terminados, si
 * el partido acabó) se calcula a partir de esa lista. Así, deshacer es solo quitar el
 * último punto, aunque ese punto hubiera cerrado un juego.
 *
 * La base de datos vuelve a comprobar las reglas al registrar
 * (`registrar_partido_arbitrado` en supabase/sql/0014_arbitraje.sql).
 */
import { esFormato, maxJuegos, type Formato, type Juego } from './marcador.ts';

/** Quién gana un punto: el jugador A o el jugador B. */
export type Lado = 'a' | 'b';

/** Puntos para ganar un juego (con 2 de ventaja). */
export const PUNTOS_JUEGO = 11;

/** Juegos que hay que ganar para llevarse el partido (`null` = formato libre, sin final). */
const OBJETIVO: Record<Formato, number | null> = {
	libre: null,
	mejor_de_3: 2,
	mejor_de_5: 3
};

/** ¿Ha terminado un juego con este marcador? 11 puntos y 2 de ventaja (12-10, 13-11...). */
export function juegoTerminado({ a, b }: Juego): boolean {
	return Math.max(a, b) >= PUNTOS_JUEGO && Math.abs(a - b) >= 2;
}

export type EstadoMarcador = {
	/** Juegos terminados, en orden. */
	juegos: Juego[];
	/** Marcador del juego en curso (0-0 al empezar un juego). */
	actual: Juego;
	/** Juegos ganados por cada jugador. */
	ganadosA: number;
	ganadosB: number;
	/** El partido ha acabado: no se pueden apuntar más puntos. */
	terminado: boolean;
	/** Formato libre: se puede dar por terminado ya (al menos un juego y ninguno empezado). */
	puedeTerminar: boolean;
};

/** Calcula el marcador a partir de la lista de puntos. */
export function calcularMarcador(formato: Formato, puntos: readonly Lado[]): EstadoMarcador {
	const objetivo = OBJETIVO[formato];
	const juegos: Juego[] = [];
	let actual: Juego = { a: 0, b: 0 };
	let ganadosA = 0;
	let ganadosB = 0;
	const acabado = () =>
		objetivo === null
			? juegos.length >= maxJuegos(formato)
			: Math.max(ganadosA, ganadosB) >= objetivo;

	for (const lado of puntos) {
		// Puntos de más tras el final (no deberían llegar): se ignoran.
		if (acabado()) break;
		actual = lado === 'a' ? { a: actual.a + 1, b: actual.b } : { a: actual.a, b: actual.b + 1 };
		if (juegoTerminado(actual)) {
			juegos.push(actual);
			if (actual.a > actual.b) ganadosA++;
			else ganadosB++;
			actual = { a: 0, b: 0 };
		}
	}

	const terminado = acabado();
	const juegoEmpezado = actual.a + actual.b > 0;
	return {
		juegos,
		actual,
		ganadosA,
		ganadosB,
		terminado,
		puedeTerminar: objetivo === null && !terminado && juegos.length > 0 && !juegoEmpezado
	};
}

/** Apunta un punto para `lado`. Si el partido ya acabó, no cambia nada. */
export function apuntarPunto(formato: Formato, puntos: readonly Lado[], lado: Lado): Lado[] {
	if (calcularMarcador(formato, puntos).terminado) return [...puntos];
	return [...puntos, lado];
}

/** Quita el último punto (sin puntos, no cambia nada). */
export function deshacerPunto(puntos: readonly Lado[]): Lado[] {
	return puntos.slice(0, -1);
}

/** Los puntos como texto para un formulario o para guardarlos: "aab...". */
export function puntosATexto(puntos: readonly Lado[]): string {
	return puntos.join('');
}

/** "aab" → `['a', 'a', 'b']`; `null` si hay otra letra o es demasiado largo. */
export function puntosDesdeTexto(texto: string): Lado[] | null {
	// 5 juegos de 99 puntos como mucho por jugador (el límite de la base de datos).
	if (texto.length > 5 * 2 * 99 || !/^[ab]*$/.test(texto)) return null;
	return [...texto] as Lado[];
}

/** Un partido que se está arbitrando: lo que se guarda en el navegador. */
export type PartidoArbitrado = {
	jugadorA: string;
	jugadorB: string;
	formato: Formato;
	puntos: Lado[];
	/** Partido de un cuadro (tarea 2.8b): id del torneo. Sin él, es un entrenamiento. */
	torneo?: number;
};

/** Clave del navegador (`localStorage`) donde se guarda el partido en curso. */
export const CLAVE_GUARDADO = 'squash-as:arbitrage';

/**
 * Lee el partido guardado en el navegador. Devuelve `null` si no hay nada o si lo
 * guardado no tiene la forma esperada (otra versión de la app, datos tocados a mano).
 */
export function leerGuardado(texto: string | null): PartidoArbitrado | null {
	if (texto === null) return null;
	let datos: unknown;
	try {
		datos = JSON.parse(texto);
	} catch {
		return null;
	}
	if (typeof datos !== 'object' || datos === null) return null;
	const { jugadorA, jugadorB, formato, puntos, torneo } = datos as Record<string, unknown>;
	if (typeof jugadorA !== 'string' || typeof jugadorB !== 'string') return null;
	if (!esFormato(formato) || typeof puntos !== 'string') return null;
	const lista = puntosDesdeTexto(puntos);
	if (lista === null) return null;
	if (torneo === undefined) return { jugadorA, jugadorB, formato, puntos: lista };
	if (typeof torneo !== 'number' || !Number.isSafeInteger(torneo) || torneo <= 0) return null;
	return { jugadorA, jugadorB, formato, puntos: lista, torneo };
}

/**
 * ¿Es el mismo partido? Mismos jugadores (en cualquier orden) y mismo torneo, o los
 * dos sin torneo. Sirve para retomar el partido guardado al volver desde el cuadro.
 */
export function esMismoPartido(
	uno: Pick<PartidoArbitrado, 'jugadorA' | 'jugadorB' | 'torneo'>,
	otro: Pick<PartidoArbitrado, 'jugadorA' | 'jugadorB' | 'torneo'>
): boolean {
	const jugadores = (p: typeof uno) => [p.jugadorA, p.jugadorB].sort().join(' ');
	return uno.torneo === otro.torneo && jugadores(uno) === jugadores(otro);
}

/** El partido como texto para guardarlo en el navegador (lo contrario de `leerGuardado`). */
export function textoGuardado(partido: PartidoArbitrado): string {
	return JSON.stringify({ ...partido, puntos: puntosATexto(partido.puntos) });
}
