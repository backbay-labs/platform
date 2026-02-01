"""
Sigil Prompt Composer CLI

Command-line interface for generating sigil prompts.
"""

import argparse
import json
import sys
from typing import Optional

from .spec import SigilSpec, SigilStyle, SigilPalette
from .composer import SigilPromptComposer, compose_sigil_prompt
from .prng import intention_to_seed


def main():
    parser = argparse.ArgumentParser(
        description="Generate FLUX prompts from sigil seeds",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Generate from hex seed
  python -m cyntra.fab.sigil.cli --seed 0x2a7f8c3e

  # Generate from intention phrase
  python -m cyntra.fab.sigil.cli --intention "protection ward"

  # Override style and palette
  python -m cyntra.fab.sigil.cli --seed abc123 --style gothic --palette gold

  # Output as JSON for pipeline integration
  python -m cyntra.fab.sigil.cli --seed abc123 --json
        """,
    )

    parser.add_argument(
        "--seed",
        type=str,
        help="Hex seed for generation (e.g., 0x2a7f8c3e or abc123)",
    )
    parser.add_argument(
        "--intention",
        type=str,
        help="Intention phrase to convert to seed",
    )
    parser.add_argument(
        "--style",
        type=str,
        choices=["gothic", "circuit", "runic", "organic"],
        help="Override sigil style",
    )
    parser.add_argument(
        "--palette",
        type=str,
        choices=["gold", "steel", "mono", "ember", "void"],
        help="Override color palette",
    )
    parser.add_argument(
        "--complexity",
        type=int,
        choices=range(1, 11),
        metavar="1-10",
        help="Override complexity level (1-10)",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Output as JSON",
    )
    parser.add_argument(
        "--verbose",
        "-v",
        action="store_true",
        help="Show detailed spec information",
    )

    args = parser.parse_args()

    # Determine seed
    if args.intention:
        seed = intention_to_seed(args.intention)
        intention = args.intention
    elif args.seed:
        seed = args.seed.replace("0x", "")
        intention = ""
    else:
        parser.error("Either --seed or --intention is required")
        return

    # Parse style
    style: Optional[SigilStyle] = None
    if args.style:
        style = SigilStyle(args.style)

    # Parse palette
    palette: Optional[SigilPalette] = None
    if args.palette:
        palette = SigilPalette(args.palette)

    # Generate spec
    spec = SigilSpec.from_seed(
        seed=seed,
        intention=intention,
        style=style,
        complexity=args.complexity,
        palette=palette,
    )

    # Compose prompt
    composer = SigilPromptComposer()
    result = composer.compose(spec)

    if args.json:
        output = {
            "seed": seed,
            "flux_seed": result.seed,
            "intention": intention,
            "spec": {
                "style": spec.style.value,
                "palette": spec.palette.value,
                "complexity": spec.complexity,
                "rarity": spec.rarity.value,
                "traits": {
                    "symmetry": spec.traits.symmetry.value,
                    "glyph_count": spec.traits.glyph_count,
                    "node_count": spec.traits.node_count,
                    "has_inner_circle": spec.traits.has_inner_circle,
                    "has_outer_ring": spec.traits.has_outer_ring,
                    "has_runic_marks": spec.traits.has_runic_marks,
                    "has_concentric": spec.traits.has_concentric,
                    "special_element": spec.traits.special_element.value if spec.traits.special_element else None,
                },
            },
            "prompt": result.prompt,
            "negative_prompt": result.negative_prompt,
            "components": result.components,
        }
        print(json.dumps(output, indent=2))
    else:
        if args.verbose:
            print("=" * 70)
            print("SIGIL SPECIFICATION")
            print("=" * 70)
            print(f"Seed:       {seed}")
            print(f"FLUX Seed:  {result.seed}")
            if intention:
                print(f"Intention:  {intention}")
            print(f"Style:      {spec.style.value}")
            print(f"Palette:    {spec.palette.value}")
            print(f"Complexity: {spec.complexity}/10")
            print(f"Rarity:     {spec.rarity.value}")
            print()
            print("Traits:")
            for desc in spec.traits.trait_descriptions():
                print(f"  - {desc}")
            print()
            print("=" * 70)
            print("PROMPT COMPONENTS")
            print("=" * 70)
            for key, value in result.components.items():
                print(f"{key}:")
                print(f"  {value}")
            print()

        print("=" * 70)
        print("FLUX PROMPT")
        print("=" * 70)
        print(result.prompt)
        print()
        print("=" * 70)
        print("NEGATIVE PROMPT")
        print("=" * 70)
        print(result.negative_prompt)


if __name__ == "__main__":
    main()
