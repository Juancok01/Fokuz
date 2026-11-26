/**
 * Errores del reproductor de YouTube (evento onError de la IFrame API) y cómo
 * elegir la siguiente pista que sí se puede reproducir.
 * https://developers.google.com/youtube/iframe_api_reference#onError
 */

/** Mensaje en español para un código de error de YouTube. */
export function youtubeErrorMessage(code: number): string {
	switch (code) {
		case 101:
		case 150:
			return 'El dueño de este video no permite reproducirlo fuera de YouTube.';
		case 100:
			return 'Este video ya no existe o es privado.';
		case 2:
			return 'El enlace de este video no es válido.';
		case 5:
			return 'Este video no se puede reproducir en el navegador.';
		default:
			return 'YouTube no pudo reproducir este video.';
	}
}

/**
 * Índice de la siguiente pista reproducible después de `current` (dando la vuelta),
 * saltando las bloqueadas. Si ninguna se puede reproducir, devuelve null.
 * La pista actual solo se repite si es la única que funciona.
 */
export function nextPlayableIndex(
	trackIds: readonly string[],
	current: number,
	blocked: ReadonlySet<string>
): number | null {
	const n = trackIds.length;
	for (let step = 1; step <= n; step++) {
		const i = (current + step) % n;
		if (!blocked.has(trackIds[i])) return i;
	}
	return null;
}
