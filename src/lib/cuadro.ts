import type { Juego } from './marcador.ts';
import type { EstadoPartido } from './partidos.ts';
import { errorDeRed, type Resultado } from './resultado.ts';
import type { ClienteSupabase } from './supabase.ts';
import type { Inscrito } from './torneos.ts';

/**
 * Orden clásico de un cuadro de 16, de arriba abajo: la posición 1 de la 1.ª ronda
 * es para el cabeza de serie 1, la 2 para el 16, la 3 para el 8... El mismo array
 * está en `generar_cuadro` (supabase/sql/0011_cuadros.sql).
 */
export const ORDEN_CABEZAS = [1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15] as const;

/** Rondas del cuadro principal: 16 plazas, 8, 4 (semifinales) y 2 (final). */
export const RONDAS = 4;

/**
 * Ronda con una sola plaza, la del campeón: el ganador de la final pasa ahí, con
 * la misma regla que en el resto del cuadro (supabase/sql/0012_partidos_torneo.sql).
 */
export const RONDA_CAMPEON = RONDAS + 1;

/** Mínimo de inscritos para generar el cuadro (R18). */
export const MIN_INSCRITOS = 2;

/** Plazas de una ronda: 16 en la 1.ª, 8 en la 2.ª, 4 en la 3.ª y 2 en la final. */
export function plazasDeRonda(ronda: number): number {
	return 16 >> (ronda - 1);
}

/** Cabeza de serie que ocupa una posición de la 1.ª ronda (1 a 16). */
export function cabezaDePosicion(posicion: number): number {
	const cabeza = ORDEN_CABEZAS[posicion - 1];
	if (cabeza === undefined) throw new RangeError(`Posición fuera del cuadro: ${posicion}`);
	return cabeza;
}

export function nombreRonda(ronda: number): string {
	return ['Premier tour', 'Quarts de finale', 'Demi-finales', 'Finale'][ronda - 1] ?? '';
}

/**
 * Los dos cuadros de un torneo. La consolación (plate, R20) es para los perdedores
 * de primera ronda del principal: el perdedor del cruce p entra en la posición p de
 * la 2.ª ronda de la consolación, que empieza así en cuartos (0013_consolacion.sql).
 */
export type TipoCuadro = 'principal' | 'consolacion';

/** Primera ronda que se juega en cada cuadro. */
export const PRIMERA_RONDA: Record<TipoCuadro, number> = { principal: 1, consolacion: 2 };

/** Partidos de verdad en 1.ª ronda que hacen falta para que haya consolación (R20). */
export const MIN_PERDEDORES_CONSOLACION = 2;

/** Nombre de la ronda de un cruce, con el cuadro delante si es la consolación. */
export function nombreCruce(cuadro: TipoCuadro, ronda: number): string {
	return cuadro === 'consolacion' ? `Consolante · ${nombreRonda(ronda)}` : nombreRonda(ronda);
}

/**
 * Fila de la tabla `cuadros`. Solo existe cuando la plaza está decidida:
 * `jugador` es quien la ocupa, o `null` si está vacía (exento). Sin `cuadro`, la
 * plaza es del principal.
 */
export type Plaza<J = Inscrito> = {
	cuadro?: TipoCuadro;
	ronda: number;
	posicion: number;
	jugador: J | null;
};

function esDe(plaza: Plaza<unknown>, cuadro: TipoCuadro): boolean {
	return (plaza.cuadro ?? 'principal') === cuadro;
}

/** Un lado de un cruce: un jugador (con su cabeza de serie), un exento o aún sin saber. */
export type Lado =
	| { tipo: 'jugador'; jugador: Inscrito; cabeza: number | null }
	| { tipo: 'exento' }
	| { tipo: 'por_decidir' };

/**
 * - `partido`: dos jugadores, se juega (tarea 2.3);
 * - `exento`: un jugador contra una plaza vacía, pasa solo;
 * - `vacio`: dos plazas vacías, no hay nada que jugar;
 * - `por_decidir`: falta saber quién llega a una de las plazas.
 */
export type EstadoCruce = 'partido' | 'exento' | 'vacio' | 'por_decidir';

export type Cruce = { arriba: Lado; abajo: Lado; estado: EstadoCruce };

export type Ronda = { ronda: number; nombre: string; cruces: Cruce[] };

function estadoDe(arriba: Lado, abajo: Lado): EstadoCruce {
	if (arriba.tipo === 'por_decidir' || abajo.tipo === 'por_decidir') return 'por_decidir';
	if (arriba.tipo === 'jugador' && abajo.tipo === 'jugador') return 'partido';
	if (arriba.tipo === 'exento' && abajo.tipo === 'exento') return 'vacio';
	return 'exento';
}

/**
 * Agrupa las plazas leídas de la base de datos en rondas y cruces (posiciones 1-2,
 * 3-4...) de uno de los dos cuadros. El cabeza de serie de cada jugador sale de su
 * posición en la 1.ª ronda del principal, así que no hace falta guardarlo.
 */
export function construirCuadro(
	plazas: readonly Plaza[],
	cuadro: TipoCuadro = 'principal'
): Ronda[] {
	const porClave = new Map(
		plazas.filter((p) => esDe(p, cuadro)).map((p) => [`${p.ronda}-${p.posicion}`, p])
	);
	const cabezas = new Map<string, number>();
	for (const p of plazas) {
		if (esDe(p, 'principal') && p.ronda === 1 && p.jugador) {
			cabezas.set(p.jugador.id, cabezaDePosicion(p.posicion));
		}
	}

	function lado(ronda: number, posicion: number): Lado {
		const plaza = porClave.get(`${ronda}-${posicion}`);
		if (!plaza) return { tipo: 'por_decidir' };
		if (!plaza.jugador) return { tipo: 'exento' };
		return {
			tipo: 'jugador',
			jugador: plaza.jugador,
			cabeza: cabezas.get(plaza.jugador.id) ?? null
		};
	}

	const rondas: Ronda[] = [];
	for (let ronda = PRIMERA_RONDA[cuadro]; ronda <= RONDAS; ronda++) {
		const cruces: Cruce[] = [];
		for (let p = 1; p <= plazasDeRonda(ronda) / 2; p++) {
			const arriba = lado(ronda, 2 * p - 1);
			const abajo = lado(ronda, 2 * p);
			cruces.push({ arriba, abajo, estado: estadoDe(arriba, abajo) });
		}
		rondas.push({ ronda, nombre: nombreRonda(ronda), cruces });
	}
	return rondas;
}

/**
 * Copia de `resolver_exentos` (supabase/sql/0013_consolacion.sql): ronda a ronda,
 * cada cruce con sus dos plazas decididas y al menos una vacía se resuelve solo (un
 * jugador contra un exento pasa; dos exentos dejan vacía la plaza siguiente).
 * Devuelve las plazas de entrada más las nuevas; una plaza ya decidida no se toca.
 */
export function resolverExentos<J>(plazas: readonly Plaza<J>[], cuadro: TipoCuadro): Plaza<J>[] {
	const resultado = [...plazas];
	const buscar = (ronda: number, posicion: number) =>
		resultado.find((pl) => esDe(pl, cuadro) && pl.ronda === ronda && pl.posicion === posicion);
	for (let ronda = 1; ronda <= RONDAS; ronda++) {
		for (let p = 1; p <= plazasDeRonda(ronda) / 2; p++) {
			const par = [buscar(ronda, 2 * p - 1), buscar(ronda, 2 * p)];
			if (par.some((pl) => pl === undefined) || buscar(ronda + 1, p)) continue;
			const conJugador = par.filter((pl) => pl?.jugador != null);
			if (conJugador.length <= 1) {
				resultado.push({
					cuadro,
					ronda: ronda + 1,
					posicion: p,
					jugador: conJugador[0]?.jugador ?? null
				});
			}
		}
	}
	return resultado;
}

/**
 * Copia en TypeScript del cálculo de `generar_cuadro`, para probar con Vitest los
 * mismos casos que el script SQL (la CI no lanza los tests SQL). Recibe los
 * inscritos ya ordenados: el primero es el cabeza 1. La base de datos es quien
 * genera de verdad el cuadro; esta función no se usa en las páginas. Solo devuelve
 * el cuadro principal (la consolación: `colocarConsolacion`).
 */
export function generarPlazas<J>(ordenados: readonly J[]): Plaza<J>[] {
	if (ordenados.length < MIN_INSCRITOS || ordenados.length > 16) {
		throw new RangeError(`Entre ${MIN_INSCRITOS} y 16 inscritos: ${ordenados.length}`);
	}
	const primera: Plaza<J>[] = ORDEN_CABEZAS.map((cabeza, i) => ({
		ronda: 1,
		posicion: i + 1,
		jugador: ordenados[cabeza - 1] ?? null
	}));
	// Sin el campo `cuadro`: son plazas del principal.
	return resolverExentos(primera, 'principal').map(({ ronda, posicion, jugador }) => ({
		ronda,
		posicion,
		jugador
	}));
}

/** Lo que hace falta de un partido para saber quién perdió. */
type ResultadoPartido = {
	jugador_a: string;
	jugador_b: string;
	ganador: string | null;
	estado: EstadoPartido;
};

/**
 * Copia de `colocar_consolacion` (supabase/sql/0013_consolacion.sql), para probarla
 * con Vitest. Mira la 1.ª ronda del principal y decide las plazas de la 2.ª ronda
 * de la consolación que ya se pueden decidir: un cruce con un exento deja un exento,
 * un cruce con partido confirmado manda a su perdedor y un cruce por jugar, nada.
 * Con menos de 2 partidos de verdad en 1.ª ronda no hay consolación (R20).
 */
export function colocarConsolacion<J extends { id: string }>(
	plazas: readonly Plaza<J>[],
	partidos: readonly ResultadoPartido[]
): Plaza<J>[] {
	const primera = (posicion: number) =>
		plazas.find((pl) => esDe(pl, 'principal') && pl.ronda === 1 && pl.posicion === posicion);
	const cruces = Array.from({ length: 8 }, (_, i) => [primera(2 * i + 1), primera(2 * i + 2)]);
	const reales = cruces.filter(([a, b]) => a?.jugador && b?.jugador).length;
	if (reales < MIN_PERDEDORES_CONSOLACION) return [...plazas];

	const resultado = [...plazas];
	cruces.forEach(([a, b], i) => {
		const posicion = i + 1;
		const yaEsta = resultado.some(
			(pl) => esDe(pl, 'consolacion') && pl.ronda === 2 && pl.posicion === posicion
		);
		if (!a || !b || yaEsta) return;
		if (!a.jugador || !b.jugador) {
			resultado.push({ cuadro: 'consolacion', ronda: 2, posicion, jugador: null });
			return;
		}
		const partido = partidoDeCruce(
			partidos.filter((p) => p.estado === 'confirmado'),
			a.jugador.id,
			b.jugador.id
		);
		if (!partido) return;
		const perdedor = partido.ganador === a.jugador.id ? b.jugador : a.jugador;
		resultado.push({ cuadro: 'consolacion', ronda: 2, posicion, jugador: perdedor });
	});
	return resolverExentos(resultado, 'consolacion');
}

/**
 * El ganador de un cuadro (su plaza de la ronda 5): el campeón del torneo en el
 * principal. `null` si la final no se ha jugado.
 */
export function campeonDe<J>(
	plazas: readonly Plaza<J>[],
	cuadro: TipoCuadro = 'principal'
): J | null {
	return plazas.find((p) => esDe(p, cuadro) && p.ronda === RONDA_CAMPEON)?.jugador ?? null;
}

/** Dónde se enfrentan dos jugadores: cuadro, ronda y número de cruce (posiciones 2c-1 y 2c). */
export type UbicacionCruce = { cuadro: TipoCuadro; ronda: number; cruce: number };

/**
 * Copia de `cruce_en_cuadro` (supabase/sql/0013_consolacion.sql): el cruce en que
 * se enfrentan `uno` y `otro`, en cualquiera de los dos cuadros, o `null` si no se
 * enfrentan. Dos jugadores se cruzan como mucho una vez en todo el torneo: los de un
 * cruce de consolación perdieron los dos en 1.ª ronda, así que no jugaron entre sí.
 */
export function buscarCruce(
	plazas: readonly Plaza<{ id: string }>[],
	uno: string,
	otro: string
): UbicacionCruce | null {
	for (const a of plazas) {
		if (a.ronda > RONDAS || a.jugador?.id !== uno) continue;
		const cuadro = a.cuadro ?? 'principal';
		const cruce = Math.ceil(a.posicion / 2);
		const rival = plazas.find(
			(b) =>
				esDe(b, cuadro) &&
				b.ronda === a.ronda &&
				b.posicion !== a.posicion &&
				Math.ceil(b.posicion / 2) === cruce &&
				b.jugador?.id === otro
		);
		if (rival) return { cuadro, ronda: a.ronda, cruce };
	}
	return null;
}

/** Un partido de torneo, tal como lo lee la página del cuadro. */
export type PartidoTorneo = {
	id: number;
	jugador_a: string;
	jugador_b: string;
	ganador: string | null;
	estado: EstadoPartido;
	juegos: { numero: number; puntos_a: number; puntos_b: number }[];
};

/**
 * El partido que cuenta para el cruce entre `uno` y `otro`: el confirmado o el
 * pendiente. Los rechazados y los anulados no cuentan (el cruce se puede volver a
 * registrar).
 */
export function partidoDeCruce<P extends Omit<PartidoTorneo, 'id' | 'juegos'>>(
	partidos: readonly P[],
	uno: string,
	otro: string
): P | null {
	const delCruce = partidos.filter(
		(p) =>
			p.estado !== 'rechazado' &&
			p.estado !== 'anulado' &&
			((p.jugador_a === uno && p.jugador_b === otro) ||
				(p.jugador_a === otro && p.jugador_b === uno))
	);
	return delCruce.find((p) => p.estado === 'confirmado') ?? delCruce[0] ?? null;
}

/** Los juegos de un partido contados desde un jugador: `a` son sus puntos. */
export function juegosDesde(partido: PartidoTorneo, idJugador: string): Juego[] {
	const esA = partido.jugador_a === idJugador;
	return [...partido.juegos]
		.sort((x, y) => x.numero - y.numero)
		.map(({ puntos_a, puntos_b }) =>
			esA ? { a: puntos_a, b: puntos_b } : { a: puntos_b, b: puntos_a }
		);
}

/** Partidos de un torneo (de todos sus estados), con sus juegos. */
export async function leerPartidosDeTorneo(
	cliente: ClienteSupabase,
	torneo: number
): Promise<Resultado<PartidoTorneo[]>> {
	try {
		const { data, error } = await cliente
			.from('partidos')
			.select('id, jugador_a, jugador_b, ganador, estado, juegos(numero, puntos_a, puntos_b)')
			.eq('torneo', torneo)
			.order('id')
			.overrideTypes<PartidoTorneo[], { merge: false }>();
		if (error) {
			return { ok: false, error: `Impossible de lire les matchs du tournoi : ${error.message}` };
		}
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

type FilaCuadro = {
	cuadro: TipoCuadro;
	ronda: number;
	posicion: number;
	jugador: Inscrito | null;
};

/**
 * Plazas de los dos cuadros de un torneo (principal y consolación); lista vacía si
 * aún no se ha generado.
 */
export async function leerCuadro(
	cliente: ClienteSupabase,
	torneo: number
): Promise<Resultado<Plaza[]>> {
	try {
		const { data, error } = await cliente
			.from('cuadros')
			// `jugador:jugadores(...)` sigue la clave foránea y llama "jugador" al resultado.
			.select('cuadro, ronda, posicion, jugador:jugadores(id, nombre)')
			.eq('torneo', torneo)
			.order('ronda')
			.order('posicion')
			.overrideTypes<FilaCuadro[], { merge: false }>();
		if (error) return { ok: false, error: `Impossible de lire le tableau : ${error.message}` };
		return { ok: true, datos: data ?? [] };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}

type RespuestaRpc = { data: unknown; error: { message: string } | null };

/** Genera o borra el cuadro con `generar_cuadro` / `borrar_cuadro` (solo el admin). */
export async function cambiarCuadro(
	cliente: ClienteSupabase,
	accion: 'generar' | 'borrar',
	torneo: number
): Promise<Resultado<null>> {
	try {
		const { error } = (await cliente.rpc(
			accion === 'generar' ? 'generar_cuadro' : 'borrar_cuadro',
			{ p_torneo: torneo }
		)) as RespuestaRpc;
		if (error) {
			const que = accion === 'generar' ? 'de générer' : 'de supprimer';
			return { ok: false, error: `Impossible ${que} le tableau : ${error.message}` };
		}
		return { ok: true, datos: null };
	} catch (e) {
		return { ok: false, error: errorDeRed(e) };
	}
}
