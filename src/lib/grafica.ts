/**
 * Geometría de las gráficas de línea en SVG (tarea 2.12), sin librería: convierte una
 * lista de valores en las órdenes de dibujo de un `<path>` de SVG ("M x,y" = mover el
 * lápiz, "L x,y" = línea recta, "C ..." = curva). El componente `Grafica.svelte` solo
 * pinta lo que sale de aquí, así que toda la lógica se prueba con Vitest.
 */

export type OpcionesTrazado = {
	ancho: number;
	alto: number;
	/** Margen arriba y abajo, para que la línea y el punto final no se corten. */
	margen?: number;
	/** Puestos de clasificación: el valor más bajo (1.º) va arriba. */
	invertido?: boolean;
	/** Curva suave en vez de líneas rectas (para el rating y el %). */
	suave?: boolean;
	/**
	 * Escala fija [mínimo, máximo] (el % va de 0 a 100); sin ella, la escala va del
	 * valor más bajo al más alto, para que se vean bien los cambios pequeños.
	 */
	escala?: readonly [number, number];
};

export type Trazado = {
	/** La línea (`d` de un `<path>`). */
	linea: string;
	/** La línea cerrada hasta abajo, para colorear la zona de debajo. */
	area: string;
	/** Último punto, en % del ancho y del alto (para colocar el punto amarillo). */
	ultimo: { x: number; y: number };
};

/** Redondea a 2 decimales: las órdenes de dibujo quedan cortas y legibles. */
function r(n: number): number {
	return Math.round(n * 100) / 100;
}

/** Calcula el trazado; `null` si hay menos de dos valores (no hay línea que dibujar). */
export function trazado(valores: readonly number[], opciones: OpcionesTrazado): Trazado | null {
	if (valores.length < 2) return null;
	const { ancho, alto, margen = 6, invertido = false, suave = false, escala } = opciones;
	const minimo = escala ? escala[0] : Math.min(...valores);
	const maximo = escala ? escala[1] : Math.max(...valores);
	const rango = maximo - minimo;
	const util = alto - 2 * margen;

	const puntos = valores.map((valor, i) => {
		const x = (i / (valores.length - 1)) * ancho;
		// Todos iguales: una línea recta a media altura.
		const parte = rango === 0 ? 0.5 : (valor - minimo) / rango;
		const y = invertido ? margen + parte * util : alto - margen - parte * util;
		return { x: r(x), y: r(y) };
	});

	let linea = `M${puntos[0].x},${puntos[0].y}`;
	for (let i = 1; i < puntos.length; i++) {
		const a = puntos[i - 1];
		const b = puntos[i];
		if (suave) {
			// Curva con los dos puntos de control a mitad de camino y a la altura de cada
			// extremo: es suave y nunca pasa por encima del máximo ni por debajo del mínimo.
			const medio = r((a.x + b.x) / 2);
			linea += ` C${medio},${a.y} ${medio},${b.y} ${b.x},${b.y}`;
		} else {
			linea += ` L${b.x},${b.y}`;
		}
	}

	const ultimo = puntos[puntos.length - 1];
	return {
		linea,
		area: `${linea} L${ancho},${alto} L0,${alto} Z`,
		ultimo: { x: r((ultimo.x / ancho) * 100), y: r((ultimo.y / alto) * 100) }
	};
}

const MESES = [
	'janv.',
	'févr.',
	'mars',
	'avr.',
	'mai',
	'juin',
	'juil.',
	'août',
	'sept.',
	'oct.',
	'nov.',
	'déc.'
];

/** "2026-09-12" → "12 sept." (sin año: las gráficas cubren pocos meses). */
export function fechaEje(fecha: string): string {
	const [, mes, dia] = fecha.split('-').map(Number);
	return `${dia} ${MESES[mes - 1]}`;
}

/** "+12", "-3", "0": cuánto ha cambiado un valor. */
export function conSigno(n: number): string {
	return n > 0 ? `+${n}` : String(n);
}

/** "1er", "2e", "3e": un puesto en francés. */
export function puestoTexto(puesto: number): string {
	return puesto === 1 ? '1er' : `${puesto}e`;
}
