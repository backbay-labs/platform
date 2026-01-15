"""
Theme Visual Diff Report Generator

Generates HTML reports showing theme adherence with visual comparisons.
Displays styleframes alongside palette analysis and style law compliance.

Usage:
    from cyntra.fab.theme_report import generate_html_report

    report_path = generate_html_report(
        theme=theme,
        styleframes_dir=Path("./styleframes"),
        scores={"palette_adherence": 0.85},
        output_path=Path("./report.html"),
    )
"""

import base64
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

from cyntra.fab.critics.palette import PaletteResult


def _encode_image_base64(image_path: Path) -> str:
    """Encode image as base64 data URI."""
    if not image_path.exists():
        return ""

    suffix = image_path.suffix.lower()
    mime_types = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}
    mime_type = mime_types.get(suffix, "image/png")

    with open(image_path, "rb") as f:
        data = base64.b64encode(f.read()).decode("utf-8")

    return f"data:{mime_type};base64,{data}"


def _render_color_swatch(hex_color: str, label: str, size: int = 40) -> str:
    """Render an HTML color swatch."""
    return f'''
        <div style="display: inline-flex; flex-direction: column; align-items: center; margin: 4px;">
            <div style="
                width: {size}px;
                height: {size}px;
                background-color: {hex_color};
                border: 1px solid #444;
                border-radius: 4px;
            "></div>
            <span style="font-size: 10px; color: #888; margin-top: 2px;">{label}</span>
            <span style="font-size: 9px; color: #666;">{hex_color}</span>
        </div>
    '''


def _render_score_bar(score: float, label: str, threshold: float = 0.65) -> str:
    """Render a score progress bar."""
    percentage = int(score * 100)
    color = "#4ade80" if score >= threshold else "#f87171" if score < 0.5 else "#fbbf24"

    return f'''
        <div style="margin: 8px 0;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                <span style="color: #ccc;">{label}</span>
                <span style="color: {color}; font-weight: bold;">{percentage}%</span>
            </div>
            <div style="background: #333; border-radius: 4px; height: 8px; overflow: hidden;">
                <div style="
                    background: {color};
                    width: {percentage}%;
                    height: 100%;
                    transition: width 0.3s ease;
                "></div>
            </div>
        </div>
    '''


def generate_html_report(
    theme: Any,  # ThemeConfig
    styleframes_dir: Path,
    scores: dict[str, float],
    style_violations: list[Any] | None = None,  # list[StyleLawViolation]
    palette_result: PaletteResult | None = None,
    output_path: Path | None = None,
) -> Path:
    """
    Generate an HTML visual diff report.

    Args:
        theme: ThemeConfig instance
        styleframes_dir: Directory containing styleframe renders
        scores: Dict of score name -> value (0-1)
        style_violations: List of StyleLawViolation instances
        palette_result: PaletteResult from palette critic
        output_path: Output path for HTML file

    Returns:
        Path to generated HTML report
    """
    style_violations = style_violations or []

    if output_path is None:
        output_path = styleframes_dir.parent / "theme_diff.html"

    # Collect styleframe images
    styleframe_images = list(styleframes_dir.glob("*.png"))
    styleframe_images.sort(key=lambda p: p.name)

    # Build HTML
    html = f'''<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Theme Adherence Report - {theme.name}</title>
    <style>
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }}
        body {{
            font-family: 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #1a1a1a;
            color: #e0e0e0;
            line-height: 1.6;
        }}
        .container {{
            max-width: 1400px;
            margin: 0 auto;
            padding: 24px;
        }}
        header {{
            border-bottom: 1px solid #333;
            padding-bottom: 24px;
            margin-bottom: 32px;
        }}
        h1 {{
            font-size: 28px;
            font-weight: 600;
            color: #fff;
            margin-bottom: 8px;
        }}
        .tagline {{
            color: #888;
            font-size: 14px;
        }}
        .meta {{
            display: flex;
            gap: 24px;
            margin-top: 16px;
            font-size: 12px;
            color: #666;
        }}
        .section {{
            margin-bottom: 48px;
        }}
        .section-title {{
            font-size: 18px;
            font-weight: 600;
            color: #fff;
            margin-bottom: 16px;
            padding-bottom: 8px;
            border-bottom: 1px solid #333;
        }}
        .grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
            gap: 16px;
        }}
        .card {{
            background: #252525;
            border-radius: 8px;
            overflow: hidden;
        }}
        .card img {{
            width: 100%;
            height: auto;
            display: block;
        }}
        .card-content {{
            padding: 12px;
        }}
        .card-title {{
            font-weight: 500;
            color: #fff;
            margin-bottom: 4px;
        }}
        .card-subtitle {{
            font-size: 12px;
            color: #666;
        }}
        .palette-section {{
            display: flex;
            flex-wrap: wrap;
            gap: 24px;
        }}
        .palette-group {{
            background: #252525;
            padding: 16px;
            border-radius: 8px;
        }}
        .palette-group h3 {{
            font-size: 14px;
            color: #888;
            margin-bottom: 12px;
        }}
        .swatches {{
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }}
        .scores-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
            gap: 16px;
        }}
        .score-card {{
            background: #252525;
            padding: 16px;
            border-radius: 8px;
        }}
        .violations {{
            list-style: none;
        }}
        .violation {{
            background: #2d2020;
            border-left: 3px solid #ef4444;
            padding: 12px 16px;
            margin-bottom: 8px;
            border-radius: 0 4px 4px 0;
        }}
        .violation.soft {{
            background: #2d2820;
            border-left-color: #f59e0b;
        }}
        .violation-id {{
            font-weight: 600;
            color: #ef4444;
            font-size: 12px;
        }}
        .violation.soft .violation-id {{
            color: #f59e0b;
        }}
        .violation-rule {{
            color: #ccc;
            margin-top: 4px;
        }}
        .violation-evidence {{
            color: #888;
            font-size: 12px;
            margin-top: 4px;
        }}
        .pass {{
            color: #4ade80;
        }}
        .fail {{
            color: #ef4444;
        }}
        .overall-score {{
            font-size: 48px;
            font-weight: 700;
            text-align: center;
            padding: 32px;
        }}
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>Theme Adherence Report</h1>
            <div class="tagline">{theme.name} - {theme.tagline}</div>
            <div class="meta">
                <span>Theme: {theme.theme_id}</span>
                <span>Version: {theme.theme_version}</span>
                <span>Generated: {datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")}</span>
            </div>
        </header>
'''

    # Overall Score Section
    overall_score = sum(scores.values()) / len(scores) if scores else 0
    score_class = "pass" if overall_score >= 0.65 else "fail"

    html += f'''
        <section class="section">
            <h2 class="section-title">Overall Score</h2>
            <div class="overall-score {score_class}">
                {int(overall_score * 100)}%
            </div>
            <div class="scores-grid">
'''

    for score_name, score_value in scores.items():
        label = score_name.replace("_", " ").title()
        html += f'''
                <div class="score-card">
                    {_render_score_bar(score_value, label)}
                </div>
'''

    html += '''
            </div>
        </section>
'''

    # Palette Section
    html += '''
        <section class="section">
            <h2 class="section-title">Color Palette</h2>
            <div class="palette-section">
                <div class="palette-group">
                    <h3>Theme Palette</h3>
                    <div class="swatches">
'''

    for color_name in ["dominant", "secondary", "accent", "danger", "neutral"]:
        color_slot = getattr(theme.palette, color_name, None)
        if color_slot:
            html += _render_color_swatch(color_slot.hex, color_name.title())

    html += '''
                    </div>
                </div>
'''

    if palette_result and palette_result.dominant_colors:
        html += '''
                <div class="palette-group">
                    <h3>Detected Colors</h3>
                    <div class="swatches">
'''
        for i, hex_color in enumerate(palette_result.dominant_colors[:6]):
            html += _render_color_swatch(hex_color, f"#{i+1}")

        html += '''
                    </div>
                </div>
'''

    html += '''
            </div>
        </section>
'''

    # Styleframes Section
    if styleframe_images:
        html += '''
        <section class="section">
            <h2 class="section-title">Styleframes</h2>
            <div class="grid">
'''

        for img_path in styleframe_images:
            img_data = _encode_image_base64(img_path)
            view_name = img_path.stem.replace("_", " ").title()

            html += f'''
                <div class="card">
                    <img src="{img_data}" alt="{view_name}" loading="lazy" />
                    <div class="card-content">
                        <div class="card-title">{view_name}</div>
                        <div class="card-subtitle">{img_path.name}</div>
                    </div>
                </div>
'''

        html += '''
            </div>
        </section>
'''

    # Style Law Violations Section
    if style_violations:
        html += '''
        <section class="section">
            <h2 class="section-title">Style Law Violations</h2>
            <ul class="violations">
'''

        for violation in style_violations:
            severity_class = "soft" if violation.severity == "soft" else ""
            evidence_html = (
                f'<div class="violation-evidence">Evidence: {violation.evidence}</div>'
                if violation.evidence
                else ""
            )

            html += f'''
                <li class="violation {severity_class}">
                    <div class="violation-id">[{violation.severity.upper()}] {violation.law_id}</div>
                    <div class="violation-rule">{violation.rule}</div>
                    {evidence_html}
                </li>
'''

        html += '''
            </ul>
        </section>
'''

    # Theme Details Section
    html += f'''
        <section class="section">
            <h2 class="section-title">Theme Specification</h2>
            <div class="scores-grid">
                <div class="score-card">
                    <h4 style="color: #888; margin-bottom: 8px;">Shape Language</h4>
                    <p>Geometry Softness: {theme.shape_language.geometry_softness}</p>
                    <p>Ornamentation: {theme.shape_language.ornamentation_level}</p>
                    <p>Symmetry: {theme.shape_language.symmetry_preference}</p>
                </div>
                <div class="score-card">
                    <h4 style="color: #888; margin-bottom: 8px;">Lighting</h4>
                    <p>Rig: {theme.lighting.rig_type}</p>
                    <p>Key Intensity: {theme.lighting.key_light_intensity}</p>
                    <p>Fill Ratio: {theme.lighting.fill_ratio}</p>
                </div>
                <div class="score-card">
                    <h4 style="color: #888; margin-bottom: 8px;">Materials</h4>
                    <p>Default Roughness: {theme.finish_rules.default_roughness}</p>
                    <p>Wear Level: {theme.wear_level.base}</p>
                    <p>Canonical Materials: {len(theme.materials)}</p>
                </div>
            </div>
        </section>
'''

    # Close HTML
    html += '''
    </div>
</body>
</html>
'''

    # Write file
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w") as f:
        f.write(html)

    return output_path


# CLI interface
if __name__ == "__main__":
    import argparse
    import json

    from .theme import load_theme_by_id

    parser = argparse.ArgumentParser(description="Generate theme diff HTML report")
    parser.add_argument("--theme", required=True, help="Theme ID")
    parser.add_argument("--styleframes", required=True, help="Styleframes directory")
    parser.add_argument("--output", "-o", default="./theme_diff.html", help="Output HTML path")
    parser.add_argument("--report", help="Optional gate report JSON to include scores")

    args = parser.parse_args()

    theme = load_theme_by_id(args.theme)
    styleframes_dir = Path(args.styleframes)

    scores = {}
    if args.report and Path(args.report).exists():
        with open(args.report) as f:
            report_data = json.load(f)
            scores = report_data.get("scores", {})

    output_path = generate_html_report(
        theme=theme,
        styleframes_dir=styleframes_dir,
        scores=scores,
        output_path=Path(args.output),
    )

    print(f"Report generated: {output_path}")
