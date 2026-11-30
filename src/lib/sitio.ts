/**
 * Nombre del sitio, escrito una sola vez: la cabecera y el título de cada pestaña lo
 * leen de aquí. La página de error `src/error.html` no puede importarlo (es HTML sin
 * Svelte) y lo repite a mano.
 */
export const NOMBRE_SITIO = 'AS Squash INSA Lyon';

/** Título de la pestaña: "Classement · AS Squash INSA Lyon", o solo el nombre del sitio. */
export function tituloPagina(pagina?: string): string {
	return pagina ? `${pagina} · ${NOMBRE_SITIO}` : NOMBRE_SITIO;
}
