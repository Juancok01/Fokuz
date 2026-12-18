import { browser } from '$app/environment';
import { supabase } from '$lib/supabaseClient';
import { buildPlayableQueue, nextPlayableIndex, youtubeErrorMessage } from '$lib/youtubeErrors';

export type PlaylistItem = {
	id: string; // YouTube video ID
	title: string;
};

export type Playlist = {
	id: string;
	name: string;
	tracks: PlaylistItem[];
};

// Global types for YT API
declare global {
	interface Window {
		onYouTubeIframeAPIReady: () => void;
		YT: any;
	}
}

class YouTubePlayer {
	playlists = $state<Playlist[]>([]);
	currentPlaylistId = $state<string | null>(null);
	currentTrackIndex = $state<number>(0);
	isPlaying = $state<boolean>(false);
	volume = $state<number>(50);
	isReady = $state<boolean>(false);
	/** Videos que YouTube no deja reproducir aquí (solo durante esta visita). */
	blockedTrackIds = $state<string[]>([]);
	/** Último problema al reproducir, para mostrarlo en pantalla. */
	errorMessage = $state<string | null>(null);

	private player: any = null;
	/** Se pidió reproducir antes de que el reproductor estuviera listo. */
	private pendingPlay = false;
	/** El usuario quiere que la música siga sonando (se apaga al pausar o detener). */
	private wantPlay = false;
	/** Estamos cargando o pasando automáticamente a la siguiente canción. */
	private transitioning = false;
	/** Mapeo entre la posición en la cola de YouTube y el índice en `playlist.tracks`. */
	private queueTrackIndices: number[] = [];
	private resumeTimer: ReturnType<typeof setTimeout> | null = null;
	private visibilityBound = false;
	/** El aviso es "no se pudo reproducir nada": se quita en cuanto algo suene. */
	private errorIsFatal = false;
	private containerId: string = 'youtube-player-container';

	constructor() {
		if (browser) {
			this.loadPlaylists();
		}
	}

	init(containerId: string) {
		if (!browser) return;
		this.containerId = containerId;

		if (!this.visibilityBound) {
			this.visibilityBound = true;
			document.addEventListener('visibilitychange', () => {
				if (!document.hidden && this.wantPlay && this.transitioning && this.isReady && this.player) {
					const state = typeof this.player.getPlayerState === 'function' ? this.player.getPlayerState() : -1;
					if (state === 0) this.next();
					else if (state !== 1 && state !== 3) this.player.playVideo();
				}
			});
		}

		if (window.YT && window.YT.Player) {
			this.createPlayer();
		} else {
			const tag = document.createElement('script');
			tag.src = 'https://www.youtube.com/iframe_api';
			const firstScriptTag = document.getElementsByTagName('script')[0];
			if (firstScriptTag && firstScriptTag.parentNode) {
				firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
			} else {
				document.head.appendChild(tag);
			}

			window.onYouTubeIframeAPIReady = () => {
				this.createPlayer();
			};
		}
	}

	private clearResumeTimer() {
		if (this.resumeTimer != null) {
			clearTimeout(this.resumeTimer);
			this.resumeTimer = null;
		}
	}

	/** Sincroniza `currentTrackIndex` con la pista real que está reproduciendo YouTube. */
	private syncTrackIndexFromPlayer() {
		if (!this.player || typeof this.player.getPlaylistIndex !== 'function') return;
		const ytIndex = this.player.getPlaylistIndex();
		if (ytIndex >= 0 && ytIndex < this.queueTrackIndices.length) {
			this.currentTrackIndex = this.queueTrackIndices[ytIndex];
		}
	}

	/** Si YouTube dejó la siguiente pista en espera/pausa al cambiar, intenta arrancarla. */
	private schedulePlayNudge(delayMs = 800, fallbackNext = false) {
		this.clearResumeTimer();
		this.resumeTimer = setTimeout(() => {
			this.resumeTimer = null;
			if (!this.wantPlay || !this.transitioning || !this.isReady || !this.player) return;
			const state = typeof this.player.getPlayerState === 'function' ? this.player.getPlayerState() : -1;
			if (state === 1 || state === 3) return; // ya sonando o cargando
			if (fallbackNext && state === 0) {
				this.next();
			} else {
				this.player.playVideo();
			}
		}, delayMs);
	}

	private createPlayer() {
		const activePlaylist = this.getActivePlaylist();
		const videoId = activePlaylist && activePlaylist.tracks.length > 0 ? activePlaylist.tracks[this.currentTrackIndex].id : '';
		
		this.player = new window.YT.Player(this.containerId, {
			height: '200',
			width: '200',
			videoId: videoId,
			playerVars: {
				autoplay: 0,
				controls: 0,
				disablekb: 1,
				enablejsapi: 1,
				fs: 0,
				modestbranding: 1,
				origin: window.location.origin,
				rel: 0,
				playsinline: 1
			},
			events: {
				onReady: () => {
					this.isReady = true;
					this.player.setVolume(this.volume);
					// Si se pidió reproducir mientras cargaba, arrancar ahora con toda la cola
					if (this.pendingPlay && this.currentPlaylistId) {
						this.pendingPlay = false;
						this.playTrack(this.currentPlaylistId, this.currentTrackIndex);
					} else {
						this.pendingPlay = false;
					}
				},
				onStateChange: (event: any) => {
					// YT.PlayerState: UNSTARTED=-1, ENDED=0, PLAYING=1, PAUSED=2, BUFFERING=3, CUED=5
					if (event.data === 1) {
						this.clearResumeTimer();
						this.transitioning = false;
						this.isPlaying = true;
						this.syncTrackIndexFromPlayer();
						// El aviso de "se saltó X" se deja para que se lea; el de "nada suena" ya no aplica
						if (this.errorIsFatal) this.errorMessage = null;
					} else if (event.data === 3) {
						this.syncTrackIndexFromPlayer();
					} else if (event.data === 2) {
						this.isPlaying = false;
						if (this.wantPlay && this.transitioning) {
							this.schedulePlayNudge(600);
						}
					} else if (event.data === 5) {
						this.isPlaying = false;
						if (this.wantPlay && this.transitioning) {
							this.player.playVideo();
						}
					} else if (event.data === 0) {
						this.isPlaying = false;
						if (!this.wantPlay) return;
						// YouTube avanza solo dentro de `loadPlaylist`; si se queda detenido, forzamos el salto
						this.transitioning = true;
						this.schedulePlayNudge(1200, true);
					}
				},
				onError: (event: any) => this.handleError(Number(event.data))
			}
		});
	}

	/** YouTube no pudo reproducir la pista actual: marcarla y pasar a la siguiente que funcione. */
	private handleError(code: number) {
		this.isPlaying = false;
		this.clearResumeTimer();
		this.syncTrackIndexFromPlayer();
		const playlist = this.getActivePlaylist();
		const track = this.currentTrack;
		if (!playlist || !track) return;

		if (!this.blockedTrackIds.includes(track.id)) this.blockedTrackIds.push(track.id);
		const blocked = new Set(this.blockedTrackIds);
		const next = nextPlayableIndex(playlist.tracks.map((t) => t.id), this.currentTrackIndex, blocked);

		if (next === null || next === this.currentTrackIndex) {
			this.wantPlay = false;
			this.transitioning = false;
			this.errorMessage = `«${track.title}»: ${youtubeErrorMessage(code)} Ninguna otra canción de la playlist se puede reproducir aquí.`;
			this.errorIsFatal = true;
			return;
		}
		this.errorMessage = `Se saltó «${track.title}»: ${youtubeErrorMessage(code)}`;
		this.errorIsFatal = false;
		this.playTrack(playlist.id, next);
	}

	/** ¿YouTube bloqueó esta pista en esta visita? */
	isBlocked(trackId: string): boolean {
		return this.blockedTrackIds.includes(trackId);
	}

	dismissError() {
		this.errorMessage = null;
	}

	// === PLAYLIST MANAGEMENT ===

	async createPlaylist(name: string) {
		const newPlaylist: Playlist = {
			id: crypto.randomUUID(),
			name,
			tracks: []
		};
		this.playlists.push(newPlaylist);
		
		if (supabase) {
			const { data: { session } } = await supabase.auth.getSession();
			if (session) {
				await supabase.from('youtube_playlists').insert({
					id: newPlaylist.id,
					user_id: session.user.id,
					name: newPlaylist.name,
					tracks: []
				});
			}
		}
		return newPlaylist.id;
	}

	async updatePlaylistName(id: string, name: string) {
		const p = this.playlists.find(p => p.id === id);
		if (p) {
			p.name = name;
			if (supabase) {
				await supabase.from('youtube_playlists').update({ name }).eq('id', id);
			}
		}
	}

	async deletePlaylist(id: string) {
		this.playlists = this.playlists.filter(p => p.id !== id);
		if (this.currentPlaylistId === id) {
			this.clearResumeTimer();
			this.wantPlay = false;
			this.transitioning = false;
			this.queueTrackIndices = [];
			this.currentPlaylistId = null;
			this.currentTrackIndex = 0;
			if (this.isReady && this.player) {
				this.player.stopVideo();
				this.isPlaying = false;
			}
		}
		if (supabase) {
			await supabase.from('youtube_playlists').delete().eq('id', id);
		}
	}

	getPlaylist(id: string | null): Playlist | undefined {
		if (!id) return undefined;
		return this.playlists.find(p => p.id === id);
	}

	getActivePlaylist(): Playlist | undefined {
		return this.getPlaylist(this.currentPlaylistId);
	}

	// === TRACK MANAGEMENT ===

	async addTrack(playlistId: string, url: string) {
		const playlist = this.getPlaylist(playlistId);
		if (!playlist) return false;

		const id = this.extractVideoId(url);
		if (!id) return false;
		
		let title = `Canción ${playlist.tracks.length + 1}`;
		try {
			const res = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${id}`);
			if (res.ok) {
				const data = await res.json();
				if (data.title) title = data.title;
			}
		} catch (e) {
			// fallback
		}

		playlist.tracks.push({ id, title });
		this.savePlaylistTracks(playlistId);
		
		// If it's the active playlist and it was empty, cue it
		if (this.currentPlaylistId === playlistId && playlist.tracks.length === 1 && this.isReady && this.player) {
			this.player.cueVideoById(id);
		}
		return true;
	}
	
	async updateTrackTitle(playlistId: string, index: number, newTitle: string) {
		const playlist = this.getPlaylist(playlistId);
		if (playlist && index >= 0 && index < playlist.tracks.length) {
			playlist.tracks[index].title = newTitle;
			this.savePlaylistTracks(playlistId);
		}
	}

	async removeTrack(playlistId: string, index: number) {
		const playlist = this.getPlaylist(playlistId);
		if (!playlist) return;

		playlist.tracks.splice(index, 1);
		
		if (this.currentPlaylistId === playlistId) {
			this.clearResumeTimer();
			this.wantPlay = false;
			this.transitioning = false;
			this.queueTrackIndices = [];
			if (this.currentTrackIndex >= playlist.tracks.length) {
				this.currentTrackIndex = Math.max(0, playlist.tracks.length - 1);
			}
			
			if (playlist.tracks.length === 0 && this.isReady && this.player) {
				this.player.stopVideo();
				this.isPlaying = false;
			} else if (this.isReady && this.player) {
				this.player.cueVideoById(playlist.tracks[this.currentTrackIndex].id);
				this.isPlaying = false;
			}
		}
		this.savePlaylistTracks(playlistId);
	}

	// === PLAYBACK CONTROLS ===

	play() {
		if (this.isReady && this.player && this.currentPlaylistId) {
			const p = this.getActivePlaylist();
			if (p && p.tracks.length > 0) {
				if (this.queueTrackIndices.length === 0) {
					this.playTrack(p.id, this.currentTrackIndex);
					return;
				}
				this.wantPlay = true;
				this.player.playVideo();
			}
		}
	}

	pause() {
		this.wantPlay = false;
		this.transitioning = false;
		this.clearResumeTimer();
		if (this.isReady && this.player) {
			this.player.pauseVideo();
		}
	}

	/** Detiene la música y suelta la playlist activa (oculta el reproductor flotante). */
	stop() {
		this.pause();
		this.pendingPlay = false;
		this.queueTrackIndices = [];
		this.errorMessage = null;
		this.currentPlaylistId = null;
		this.currentTrackIndex = 0;
	}

	/** Pista que está cargada ahora, o null si no hay playlist activa. */
	get currentTrack(): PlaylistItem | null {
		return this.getActivePlaylist()?.tracks[this.currentTrackIndex] ?? null;
	}

	togglePlay() {
		if (this.isPlaying) this.pause();
		else this.play();
	}

	next() {
		const p = this.getActivePlaylist();
		if (!p || p.tracks.length === 0) return;
		// Salta las pistas que YouTube ya bloqueó; si todas lo están, intenta la siguiente igual
		const next =
			nextPlayableIndex(p.tracks.map((t) => t.id), this.currentTrackIndex, new Set(this.blockedTrackIds)) ??
			(this.currentTrackIndex + 1) % p.tracks.length;
		this.playTrack(p.id, next);
	}

	playTrack(playlistId: string, index: number) {
		const playlist = this.getPlaylist(playlistId);
		if (!playlist || index < 0 || index >= playlist.tracks.length) return;

		const { videoIds, trackIndices, startPos } = buildPlayableQueue(
			playlist.tracks.map((t) => t.id),
			index,
			new Set(this.blockedTrackIds)
		);
		if (videoIds.length === 0) return;

		this.currentPlaylistId = playlistId;
		this.queueTrackIndices = trackIndices;
		this.currentTrackIndex = trackIndices[startPos];
		this.wantPlay = true;
		this.transitioning = true;

		if (this.isReady && this.player) {
			this.clearResumeTimer();
			this.player.loadPlaylist({
				playlist: videoIds,
				index: startPos,
				startSeconds: 0
			});
			this.player.setLoop(true);
			this.schedulePlayNudge();
		} else {
			this.pendingPlay = true;
		}
	}

	setVolume(vol: number) {
		this.volume = vol;
		if (this.isReady && this.player) {
			this.player.setVolume(vol);
		}
	}

	// === UTILS ===

	private extractVideoId(url: string): string | null {
		const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
		const match = url.match(regExp);
		return (match && match[2].length === 11) ? match[2] : null;
	}

	private async savePlaylistTracks(playlistId: string) {
		if (!supabase) return;
		const p = this.getPlaylist(playlistId);
		if (p) {
			await supabase.from('youtube_playlists').update({ tracks: p.tracks }).eq('id', playlistId);
		}
	}

	private async loadPlaylists() {
		if (!browser || !supabase) return;
		const { data: { session } } = await supabase.auth.getSession();
		if (!session) return;
		
		const { data, error } = await supabase
			.from('youtube_playlists')
			.select('id, name, tracks')
			.order('created_at', { ascending: true });
			
		if (!error && data) {
			this.playlists = data;
		}
	}
}

export const ytPlayer = new YouTubePlayer();
