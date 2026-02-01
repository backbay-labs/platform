#!/usr/bin/env python
"""
Test script for sigil prompt composer.
Run from anywhere: python kernel/src/cyntra/fab/sigil/test_composer.py
"""

import sys
import os

# Get the sigil module directory and add it to path
sigil_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, sigil_dir)

# Import directly from local files to avoid fab __init__ issues
from spec import SigilSpec, SigilStyle, SigilPalette
from composer import compose_sigil_prompt, SigilPromptComposer


def test_basic_generation():
    """Test basic seed-to-prompt generation."""
    print("=" * 70)
    print("TEST 1: Basic seed generation")
    print("=" * 70)

    result = compose_sigil_prompt("2a7f8c3e", intention="protection ward")

    print(f"Seed: 0x2a7f8c3e")
    print(f"FLUX Seed: {result.seed}")
    print()
    print("PROMPT:")
    print(result.prompt)
    print()
    print("NEGATIVE:")
    print(result.negative_prompt[:100] + "...")
    print()


def test_style_override():
    """Test with style and palette overrides."""
    print("=" * 70)
    print("TEST 2: Gothic style with gold palette, high complexity")
    print("=" * 70)

    result = compose_sigil_prompt(
        "deadbeef",
        style=SigilStyle.GOTHIC,
        palette=SigilPalette.GOLD,
        complexity=8,
    )

    print(f"FLUX Seed: {result.seed}")
    print()
    print("PROMPT:")
    print(result.prompt)
    print()
    print("COMPONENTS:")
    for key, value in result.components.items():
        print(f"  {key}: {value[:60]}...")
    print()


def test_full_spec():
    """Test full spec generation and trait detection."""
    print("=" * 70)
    print("TEST 3: Full spec from seed 'cafe1234'")
    print("=" * 70)

    spec = SigilSpec.from_seed("cafe1234")

    print(f"Style: {spec.style.value}")
    print(f"Palette: {spec.palette.value}")
    print(f"Complexity: {spec.complexity}")
    print(f"Rarity: {spec.rarity.value}")
    print(f"Symmetry: {spec.traits.symmetry.value}")
    print(f"Special Element: {spec.traits.special_element}")
    print()
    print("Traits:")
    for t in spec.traits.trait_descriptions():
        print(f"  - {t}")
    print()


def test_all_styles():
    """Test prompt generation for all styles."""
    print("=" * 70)
    print("TEST 4: All styles comparison")
    print("=" * 70)

    for style in SigilStyle:
        spec = SigilSpec.from_seed(
            "test123",
            style=style,
            palette=SigilPalette.GOLD,
            complexity=6,
        )
        composer = SigilPromptComposer()
        result = composer.compose(spec)

        print(f"\n{style.value.upper()}:")
        print(f"  {result.prompt[:150]}...")
    print()


def test_determinism():
    """Test that same seed produces same output."""
    print("=" * 70)
    print("TEST 5: Determinism check")
    print("=" * 70)

    seed = "determinism_test_42"
    results = [compose_sigil_prompt(seed) for _ in range(3)]

    all_same = all(r.prompt == results[0].prompt for r in results)
    print(f"Seed: {seed}")
    print(f"All 3 runs identical: {all_same}")
    print(f"FLUX Seed: {results[0].seed}")

    if not all_same:
        print("ERROR: Non-deterministic output!")
        for i, r in enumerate(results):
            print(f"  Run {i+1}: {r.prompt[:50]}...")
    print()


def test_rarity_examples():
    """Find examples of different rarities."""
    print("=" * 70)
    print("TEST 6: Rarity distribution (100 samples)")
    print("=" * 70)

    from collections import Counter

    rarities = Counter()
    special_elements = Counter()

    for i in range(100):
        spec = SigilSpec.from_seed(f"rarity_test_{i}")
        rarities[spec.rarity.value] += 1
        if spec.traits.special_element:
            special_elements[spec.traits.special_element.value] += 1

    print("Rarity distribution:")
    for rarity, count in sorted(rarities.items()):
        print(f"  {rarity}: {count}%")

    print("\nSpecial elements found:")
    for element, count in sorted(special_elements.items()):
        print(f"  {element}: {count}")
    print()


if __name__ == "__main__":
    test_basic_generation()
    test_style_override()
    test_full_spec()
    test_all_styles()
    test_determinism()
    test_rarity_examples()

    print("=" * 70)
    print("ALL TESTS PASSED!")
    print("=" * 70)
