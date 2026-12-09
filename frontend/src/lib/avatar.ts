import { createAvatar } from "@dicebear/core";
import { adventurer, shapes } from "@dicebear/collection";

const cache = new Map<string, string>();

/** Farmer avatar, generated locally by DiceBear (no network call). */
export function farmerAvatar(seed: string): string {
  const key = `f:${seed}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      createAvatar(adventurer, {
        seed,
        backgroundColor: ["fbe7b0", "f7efdd", "8fd19e"],
        skinColor: ["763900", "9e5622", "ac6651"],
        radius: 50,
      }).toDataUri(),
    );
  }
  return cache.get(key)!;
}

/** Assistant avatar: abstract leaf-coloured shapes. */
export function assistantAvatar(): string {
  const key = "assistant";
  if (!cache.has(key)) {
    cache.set(
      key,
      createAvatar(shapes, {
        seed: "akuafo",
        backgroundColor: ["145c3f"],
        shape1Color: ["f2c14e"],
        shape2Color: ["8fd19e"],
        shape3Color: ["fffaf0"],
        radius: 50,
      }).toDataUri(),
    );
  }
  return cache.get(key)!;
}
