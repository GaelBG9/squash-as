import { describe, it, expect } from 'vitest';
import type { ClienteSupabase } from '#lib/supabase.ts';
import { GET } from './+server.ts';

/** Cliente falso: `exchangeCodeForSession` responde con `error` (o sin error). */
function clienteFalso(error: { code?: string } | null) {
	return {
		auth: { exchangeCodeForSession: () => Promise.resolve({ error }) }
	} as unknown as ClienteSupabase;
}

/** Llama al GET con la dirección de vuelta de Google y devuelve a dónde redirige. */
async function volver(direccion: string, cliente: ClienteSupabase | null) {
	const evento = { url: new URL(direccion), locals: { supabase: cliente } };
	try {
		await GET(evento as unknown as Parameters<typeof GET>[0]);
	} catch (e) {
		return (e as { location: string }).location;
	}
	throw new Error('debería redirigir');
}

describe('vuelta del login con Google', () => {
	it('con un código válido entra y va al destino', async () => {
		expect(
			await volver('http://localhost/auth/callback?code=abc&next=/matchs', clienteFalso(null))
		).toBe('/matchs');
	});

	it('una cuenta desactivada vuelve a Accueil con su aviso (R27)', async () => {
		expect(
			await volver(
				'http://localhost/auth/callback?error=access_denied&error_code=user_banned',
				clienteFalso(null)
			)
		).toBe('/?error=desactive');
		expect(
			await volver(
				'http://localhost/auth/callback?code=abc',
				clienteFalso({ code: 'user_banned' })
			)
		).toBe('/?error=desactive');
	});

	it('cualquier otro fallo da el aviso de login', async () => {
		expect(await volver('http://localhost/auth/callback?error=access_denied', null)).toBe(
			'/?error=login'
		);
		expect(
			await volver('http://localhost/auth/callback?code=abc', clienteFalso({ code: 'otro' }))
		).toBe('/?error=login');
	});
});
