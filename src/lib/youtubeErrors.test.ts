import { describe, expect, it } from 'vitest';
import { nextPlayableIndex, youtubeErrorMessage } from './youtubeErrors';

describe('youtubeErrorMessage', () => {
	it('explica que el video no se puede insertar (101 y 150)', () => {
		expect(youtubeErrorMessage(150)).toMatch(/fuera de YouTube/);
		expect(youtubeErrorMessage(101)).toBe(youtubeErrorMessage(150));
	});

	it('distingue video borrado o privado', () => {
		expect(youtubeErrorMessage(100)).toMatch(/no existe o es privado/);
	});

	it('tiene un mensaje genérico para códigos desconocidos', () => {
		expect(youtubeErrorMessage(999)).toMatch(/no pudo reproducir/);
	});
});

describe('nextPlayableIndex', () => {
	const ids = ['a', 'b', 'c'];

	it('pasa a la siguiente pista', () => {
		expect(nextPlayableIndex(ids, 0, new Set())).toBe(1);
	});

	it('da la vuelta al final de la lista', () => {
		expect(nextPlayableIndex(ids, 2, new Set())).toBe(0);
	});

	it('salta las pistas bloqueadas', () => {
		expect(nextPlayableIndex(ids, 0, new Set(['a', 'b']))).toBe(2);
	});

	it('repite la actual si es la única que funciona', () => {
		expect(nextPlayableIndex(ids, 1, new Set(['a', 'c']))).toBe(1);
	});

	it('devuelve null si ninguna se puede reproducir', () => {
		expect(nextPlayableIndex(ids, 0, new Set(ids))).toBeNull();
	});

	it('devuelve null con la lista vacía', () => {
		expect(nextPlayableIndex([], 0, new Set())).toBeNull();
	});
});
