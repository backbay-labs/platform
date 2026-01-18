"""
Deterministic PRNG for Art Generation

Matches the TypeScript implementation for cross-platform reproducibility.
Uses a Mulberry32 PRNG seeded from input.
"""

import hashlib
from typing import List, TypeVar

T = TypeVar("T")


def seed_to_number(seed: str) -> int:
    """
    Convert a seed string to a 32-bit integer.
    Matches the TypeScript seedToNumber function.
    """
    # Use SHA-256 and take first 4 bytes
    hash_bytes = hashlib.sha256(seed.encode("utf-8")).digest()
    return int.from_bytes(hash_bytes[:4], byteorder="big")


def intention_to_seed(intention: str) -> str:
    """
    Convert an intention phrase to a hex seed.
    """
    hash_bytes = hashlib.sha256(intention.lower().strip().encode("utf-8")).digest()
    return hash_bytes[:16].hex()


def combine_seeds(*seeds: str) -> str:
    """
    Combine multiple seeds into one.
    Useful for adding variation while maintaining determinism.
    """
    combined = ":".join(seeds)
    hash_bytes = hashlib.sha256(combined.encode("utf-8")).digest()
    return hash_bytes[:16].hex()


class PRNG:
    """
    Mulberry32 PRNG - deterministic pseudo-random number generator.
    Matches the TypeScript implementation for identical outputs given same seed.
    """

    def __init__(self, seed: int):
        self._state = seed & 0xFFFFFFFF

    def _next(self) -> float:
        """Generate next random number in [0, 1)."""
        self._state = (self._state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self._state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t = (t ^ (t + ((t ^ (t >> 7)) * (t | 61)))) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 0x100000000

    def random(self) -> float:
        """Random float in [0, 1)."""
        return self._next()

    def range(self, min_val: float, max_val: float) -> float:
        """Random float in [min_val, max_val)."""
        return min_val + self._next() * (max_val - min_val)

    def int(self, min_val: int, max_val: int) -> int:
        """Random integer in [min_val, max_val] inclusive."""
        return min_val + int(self._next() * (max_val - min_val + 1))

    def bool(self, probability: float = 0.5) -> bool:
        """Random boolean with given probability of True."""
        return self._next() < probability

    def pick(self, items: List[T]) -> T:
        """Pick a random item from a list."""
        if not items:
            raise ValueError("Cannot pick from empty list")
        return items[self.int(0, len(items) - 1)]

    def pick_weighted(self, items: List[tuple[T, float]]) -> T:
        """Pick a random item with weights. Items are (value, weight) tuples."""
        if not items:
            raise ValueError("Cannot pick from empty list")
        total = sum(w for _, w in items)
        r = self.random() * total
        cumulative = 0.0
        for item, weight in items:
            cumulative += weight
            if r < cumulative:
                return item
        return items[-1][0]

    def shuffle(self, items: List[T]) -> List[T]:
        """Shuffle a list (returns new list, doesn't modify original)."""
        result = list(items)
        for i in range(len(result) - 1, 0, -1):
            j = self.int(0, i)
            result[i], result[j] = result[j], result[i]
        return result

    def sample(self, items: List[T], n: int) -> List[T]:
        """Sample n items without replacement."""
        if n > len(items):
            raise ValueError(f"Cannot sample {n} items from list of {len(items)}")
        shuffled = self.shuffle(items)
        return shuffled[:n]

    def fork(self, offset: int = 0) -> "PRNG":
        """Create a new PRNG with derived state. Useful for independent streams."""
        return PRNG(self._state + offset)
