import { customAlphabet } from 'nanoid';

// Use only uppercase letters and numbers, excluding confusing characters (0, O, I, 1, L)
const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const generateCode = customAlphabet(alphabet, 6);

export function generateRoomCode(): string {
  return generateCode();
}
