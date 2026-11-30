import { describe, it, expect } from 'vitest';
import { NOMBRE_SITIO, tituloPagina } from './sitio.ts';

describe('nombre del sitio', () => {
	it('se escribe con estas mayúsculas exactas', () => {
		expect(NOMBRE_SITIO).toBe('AS Squash INSA Lyon');
	});

	it('el título de una página lleva el nombre del sitio detrás', () => {
		expect(tituloPagina('Classement')).toBe('Classement · AS Squash INSA Lyon');
	});

	it('sin página, el título es solo el nombre del sitio', () => {
		expect(tituloPagina()).toBe('AS Squash INSA Lyon');
		expect(tituloPagina('')).toBe('AS Squash INSA Lyon');
	});
});
