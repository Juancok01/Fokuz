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

export type PlayableQueue = {
	videoIds: string[];
	/** Índice original de cada elemento de `videoIds` dentro de la playlist. */
	trackIndices: number[];
	/** Posición inicial dentro de `videoIds`. */
	startPos: number;
};

/**
 * Construye la cola reproducible para `loadPlaylist`, omitiendo pistas bloqueadas
 * y traduciendo `startIndex` a la posición equivalente dentro de la cola filtrada.
 * Si la pista pedida está bloqueada, arranca en la siguiente reproducible (dando la vuelta).
 * Si todas están bloqueadas, conserva la lista completa para permitir reintentar.
 */
export function buildPlayableQueue(
	trackIds: readonly string[],
	startIndex: number,
	blocked: ReadonlySet<string>
): PlayableQueue {
	const n = trackIds.length;
	if (n === 0) return { videoIds: [], trackIndices: [], startPos: 0 };

	const safeStart = ((startIndex % n) + n) % n;
	const videoIds: string[] = [];
	const trackIndices: number[] = [];

	for (let i = 0; i < n; i++) {
		if (!blocked.has(trackIds[i])) {
			videoIds.push(trackIds[i]);
			trackIndices.push(i);
		}
	}

	if (videoIds.length === 0) {
		return {
			videoIds: [...trackIds],
			trackIndices: trackIds.map((_, i) => i),
			startPos: safeStart
		};
	}

	// Primera pista reproducible en o después de safeStart; si no hay, la primera de la cola.
	const exactOrAfter = trackIndices.findIndex((idx) => idx >= safeStart);
	const startPos = exactOrAfter === -1 ? 0 : exactOrAfter;

	return { videoIds, trackIndices, startPos };
}
