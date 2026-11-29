/**
 * Iconos de la app, dibujados a mano en SVG (sin librería: ver docs/decisiones.md).
 * Cada icono es una lista de trazos `d` de `<path>` sobre una cuadrícula de 24 × 24,
 * pintados con línea (`stroke`) del color del texto. Los usa `Icono.svelte`.
 */
export const ICONOS = {
	inicio: ['M4 11l8-7 8 7', 'M6 9.5V20h12V9.5', 'M10 20v-5h4v5'],
	partidos: [
		'M10 6h10',
		'M10 12h10',
		'M10 18h10',
		'M4 6l1.5 1.5L8 5',
		'M4 12l1.5 1.5L8 11',
		'M4 18l1.5 1.5L8 17'
	],
	// Silbato del árbitro.
	arbitraje: ['M4 14a5 5 0 1 0 10 0a5 5 0 1 0-10 0', 'M11.5 9.6L20 7v4l-6 1.6', 'M9 14h.01'],
	clasificacion: ['M4 20h16', 'M7 20v-6', 'M12 20V8', 'M17 20V11'],
	estadisticas: ['M12 3a9 9 0 1 0 9 9', 'M12 3v9h9'],
	torneos: [
		'M8 4h8v5a4 4 0 0 1-8 0z',
		'M8 6H5a3 3 0 0 0 3 4',
		'M16 6h3a3 3 0 0 1-3 4',
		'M12 13v4',
		'M8 20h8',
		'M10 17h4'
	],
	salir: ['M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4', 'M10 16l-4-4 4-4', 'M6 12h10'],
	// Pelota de squash: un círculo con los dos puntos de la pelota de competición.
	pelota: ['M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z', 'M9.5 12h.01', 'M14.5 12h.01'],
	menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
	cerrar: ['M6 6l12 12', 'M18 6L6 18']
} as const satisfies Record<string, readonly string[]>;

export type NombreIcono = keyof typeof ICONOS;
