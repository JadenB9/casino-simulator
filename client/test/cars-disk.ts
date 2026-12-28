// The car models for tests: read from the files the game fetches.

import { readFileSync } from 'node:fs';
import { CARS } from '../../shared/src/items.ts';
import { takeCars } from '../src/world/cars/models.ts';
import { unpack } from '../src/world/cars/pack.ts';

const DIR = new URL('../public/assets/models/cars/', import.meta.url);
const read = (name: string) => {
  const b = readFileSync(new URL(name, DIR));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

/** Every car's light model, and (unless told not to) every full one. */
export async function carsFromDisk(full = true): Promise<void> {
  takeCars(await unpack(read('lite.bin')), 'lite');
  if (full) await Promise.all(CARS.map(async (c) => takeCars(await unpack(read(`${c.id}.bin`)), 'full')));
}

/** The cars in a file, as they're packed. */
export function packed(name: string): ReturnType<typeof unpack> {
  return unpack(read(`${name}.bin`));
}
