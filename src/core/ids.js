import { randomInt } from 'node:crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export const randomText = (alphabet, size) => Array.from({ length: size }, () => alphabet[randomInt(alphabet.length)]).join('');

export const newId = (prefix) => `${prefix}_${randomText(ALPHABET, 12)}`;
