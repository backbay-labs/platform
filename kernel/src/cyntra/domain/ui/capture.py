"""
Screenshot Capture Module

Deterministic screenshot capture using Playwright with anti-flakiness techniques.

Features:
- Fixed viewport, DPI, timezone for reproducibility
- Animation/transition disabling
- Font loading wait
- Network idle detection
- CSS/DOM data extraction for deeper critic analysis

Dependencies:
- playwright: Browser automation
- playwright install chromium: Install browser

Usage:
    from cyntra.domain.ui.capture import capture_screenshot
    result = await capture_screenshot("http://localhost:5173", config)
"""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .config import CaptureConfig

logger = logging.getLogger(__name__)

# Check for playwright
_HAS_PLAYWRIGHT = False
try:
    from playwright.async_api import async_playwright, Page, Browser
    _HAS_PLAYWRIGHT = True
except ImportError:
    logger.debug("playwright not available - install with: pip install playwright && playwright install chromium")


@dataclass
class CaptureResult:
    """Result from screenshot capture."""

    screenshot_path: Path
    url: str
    success: bool
    error: str | None = None

    # Extracted data for critics
    css_data: dict[str, Any] = field(default_factory=dict)

    # Timing info
    timing: dict[str, Any] = field(default_factory=dict)

    # Capture metadata
    metadata: dict[str, Any] = field(default_factory=dict)


# CSS injection to disable animations
DISABLE_ANIMATIONS_CSS = """
*, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    scroll-behavior: auto !important;
}
"""


async def capture_screenshot(
    url: str,
    config: CaptureConfig,
    output_path: Path,
    *,
    extract_css_data: bool = True,
    browser: Browser | None = None,
) -> CaptureResult:
    """
    Capture a deterministic screenshot from a URL.

    Args:
        url: URL to capture
        config: Capture configuration
        output_path: Where to save the screenshot
        extract_css_data: Whether to extract CSS/DOM data for critics
        browser: Optional existing browser instance to reuse

    Returns:
        CaptureResult with screenshot path and extracted data
    """
    if not _HAS_PLAYWRIGHT:
        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=False,
            error="playwright not installed. Run: pip install playwright && playwright install chromium",
        )

    import time
    start_time = time.time()

    own_browser = browser is None
    page = None

    try:
        # Launch browser if not provided
        if own_browser:
            pw = await async_playwright().start()
            browser = await pw.chromium.launch(
                headless=True,
                args=[
                    "--disable-gpu",  # CPU rendering for consistency
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-extensions",
                    "--disable-background-networking",
                    "--disable-sync",
                    "--disable-translate",
                    "--hide-scrollbars",
                    "--metrics-recording-only",
                    "--mute-audio",
                    "--no-first-run",
                    "--safebrowsing-disable-auto-update",
                ],
            )

        # Create context with deterministic settings
        context = await browser.new_context(
            viewport={
                "width": config.viewport_width,
                "height": config.viewport_height,
            },
            device_scale_factor=config.device_scale_factor,
            color_scheme=config.color_scheme,
            timezone_id=config.timezone,
            locale="en-US",
            # Disable features that cause non-determinism
            has_touch=False,
            is_mobile=False,
            java_script_enabled=True,
            bypass_csp=True,  # Allow our injected scripts
        )

        page = await context.new_page()

        # Disable animations via CSS injection
        if config.disable_animations:
            await page.add_style_tag(content=DISABLE_ANIMATIONS_CSS)

        # Navigate to URL
        await page.goto(
            url,
            wait_until="domcontentloaded",
            timeout=config.timeout_ms,
        )

        # Wait for network idle
        if config.wait_for_network_idle:
            try:
                await page.wait_for_load_state("networkidle", timeout=config.timeout_ms)
            except Exception as e:
                logger.debug(f"Network idle timeout (continuing): {e}")

        # Wait for fonts to load
        if config.wait_for_fonts:
            try:
                await page.wait_for_function(
                    "() => document.fonts.ready.then(() => true)",
                    timeout=5000,
                )
            except Exception as e:
                logger.debug(f"Font loading timeout (continuing): {e}")

        # Small delay for any final rendering
        await asyncio.sleep(0.1)

        # Extract CSS data for critics
        css_data = {}
        if extract_css_data:
            css_data = await _extract_css_data(page)

        # Capture screenshot
        output_path.parent.mkdir(parents=True, exist_ok=True)
        await page.screenshot(
            path=str(output_path),
            full_page=False,  # Viewport only for consistency
            type="png",
        )

        end_time = time.time()

        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=True,
            css_data=css_data,
            timing={
                "capture_ms": (end_time - start_time) * 1000,
            },
            metadata={
                "viewport": f"{config.viewport_width}x{config.viewport_height}",
                "device_scale_factor": config.device_scale_factor,
                "color_scheme": config.color_scheme,
                "timezone": config.timezone,
            },
        )

    except Exception as e:
        logger.error(f"Screenshot capture failed: {e}")
        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=False,
            error=str(e),
        )

    finally:
        if page:
            await page.close()
        if own_browser and browser:
            await browser.close()


async def _extract_css_data(page: Page) -> dict[str, Any]:
    """
    Extract CSS and DOM data for critic analysis.

    Returns structured data about fonts, colors, spacing, and accessibility.
    """
    try:
        data = await page.evaluate("""
        () => {
            const result = {
                fonts_used: new Set(),
                heading_sizes: [],
                body_size: 16,
                contrast_ratios: [],
                element_bounds: [],
                margins: [],
                paddings: [],
                gaps: [],
                line_lengths: [],
            };

            // Collect all computed styles
            const elements = document.querySelectorAll('*');

            elements.forEach((el, index) => {
                // Skip invisible elements
                if (el.offsetWidth === 0 && el.offsetHeight === 0) return;

                const style = window.getComputedStyle(el);

                // Font families
                const fontFamily = style.fontFamily;
                if (fontFamily) {
                    // Extract first font in stack
                    const firstFont = fontFamily.split(',')[0].trim().replace(/['"]/g, '');
                    result.fonts_used.add(firstFont);
                }

                // Heading sizes
                const tagName = el.tagName.toLowerCase();
                if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tagName)) {
                    const fontSize = parseFloat(style.fontSize);
                    if (fontSize > 0) {
                        result.heading_sizes.push({
                            tag: tagName,
                            size: fontSize,
                        });
                    }
                }

                // Body text size (from p or body)
                if (tagName === 'p' || tagName === 'body') {
                    const fontSize = parseFloat(style.fontSize);
                    if (fontSize > 0) {
                        result.body_size = fontSize;
                    }
                }

                // Element bounds (for alignment analysis) - sample first 100
                if (index < 100) {
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 10 && rect.height > 10) {
                        result.element_bounds.push({
                            x: Math.round(rect.x),
                            y: Math.round(rect.y),
                            width: Math.round(rect.width),
                            height: Math.round(rect.height),
                        });
                    }
                }

                // Spacing values
                const margin = [
                    parseFloat(style.marginTop),
                    parseFloat(style.marginRight),
                    parseFloat(style.marginBottom),
                    parseFloat(style.marginLeft),
                ].filter(v => v > 0);
                result.margins.push(...margin);

                const padding = [
                    parseFloat(style.paddingTop),
                    parseFloat(style.paddingRight),
                    parseFloat(style.paddingBottom),
                    parseFloat(style.paddingLeft),
                ].filter(v => v > 0);
                result.paddings.push(...padding);

                const gap = parseFloat(style.gap);
                if (gap > 0) result.gaps.push(gap);

                // Text contrast (simplified - color vs background)
                if (el.innerText && el.innerText.trim().length > 0) {
                    const color = style.color;
                    const bgColor = style.backgroundColor;
                    if (color && bgColor && bgColor !== 'rgba(0, 0, 0, 0)') {
                        result.contrast_ratios.push({
                            fg: color,
                            bg: bgColor,
                            element: tagName,
                        });
                    }
                }
            });

            // Convert Set to Array
            result.fonts_used = Array.from(result.fonts_used);

            // Sort heading sizes by tag
            result.heading_sizes.sort((a, b) => a.tag.localeCompare(b.tag));

            // Extract just the sizes for hierarchy analysis
            const headingSizesByLevel = {};
            result.heading_sizes.forEach(h => {
                if (!headingSizesByLevel[h.tag]) {
                    headingSizesByLevel[h.tag] = [];
                }
                headingSizesByLevel[h.tag].push(h.size);
            });

            // Average size per heading level
            result.heading_sizes = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']
                .map(tag => headingSizesByLevel[tag])
                .filter(sizes => sizes && sizes.length > 0)
                .map(sizes => sizes.reduce((a, b) => a + b, 0) / sizes.length);

            // Deduplicate spacing values (keep unique rounded values)
            result.margins = [...new Set(result.margins.map(v => Math.round(v)))];
            result.paddings = [...new Set(result.paddings.map(v => Math.round(v)))];
            result.gaps = [...new Set(result.gaps.map(v => Math.round(v)))];

            // Limit arrays to avoid huge output
            result.element_bounds = result.element_bounds.slice(0, 50);
            result.contrast_ratios = result.contrast_ratios.slice(0, 20);

            return result;
        }
        """)

        return data

    except Exception as e:
        logger.warning(f"CSS data extraction failed: {e}")
        return {}


async def run_axe_core(page: Page) -> dict[str, Any]:
    """
    Run axe-core accessibility tests on the page.

    Requires axe-core to be injected or available.
    Returns axe results in standard format.
    """
    try:
        # Inject axe-core from CDN if not present
        await page.add_script_tag(
            url="https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.8.3/axe.min.js"
        )

        # Wait for axe to load
        await page.wait_for_function("() => typeof axe !== 'undefined'", timeout=5000)

        # Run axe
        results = await page.evaluate("() => axe.run()")

        return {
            "violations": results.get("violations", []),
            "passes": results.get("passes", []),
            "incomplete": results.get("incomplete", []),
            "inapplicable": results.get("inapplicable", []),
        }

    except Exception as e:
        logger.warning(f"axe-core evaluation failed: {e}")
        return {}


def capture_screenshot_sync(
    url: str,
    config: CaptureConfig,
    output_path: Path,
    *,
    extract_css_data: bool = True,
) -> CaptureResult:
    """
    Synchronous wrapper for capture_screenshot.

    Creates a new event loop if needed.
    """
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop is not None:
        # We're in an async context, create a new loop in a thread
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as executor:
            future = executor.submit(
                asyncio.run,
                capture_screenshot(url, config, output_path, extract_css_data=extract_css_data)
            )
            return future.result()
    else:
        # No loop, create one
        return asyncio.run(
            capture_screenshot(url, config, output_path, extract_css_data=extract_css_data)
        )


async def capture_with_axe(
    url: str,
    config: CaptureConfig,
    output_path: Path,
) -> CaptureResult:
    """
    Capture screenshot and run axe-core in a single browser session.

    More efficient than separate calls.
    """
    if not _HAS_PLAYWRIGHT:
        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=False,
            error="playwright not installed",
        )

    import time
    start_time = time.time()

    try:
        pw = await async_playwright().start()
        browser = await pw.chromium.launch(
            headless=True,
            args=["--disable-gpu", "--no-sandbox"],
        )

        context = await browser.new_context(
            viewport={
                "width": config.viewport_width,
                "height": config.viewport_height,
            },
            device_scale_factor=config.device_scale_factor,
            color_scheme=config.color_scheme,
            timezone_id=config.timezone,
            locale="en-US",
        )

        page = await context.new_page()

        # Disable animations
        if config.disable_animations:
            await page.add_style_tag(content=DISABLE_ANIMATIONS_CSS)

        # Navigate
        await page.goto(url, wait_until="domcontentloaded", timeout=config.timeout_ms)

        if config.wait_for_network_idle:
            try:
                await page.wait_for_load_state("networkidle", timeout=config.timeout_ms)
            except Exception:
                pass

        if config.wait_for_fonts:
            try:
                await page.wait_for_function("() => document.fonts.ready", timeout=5000)
            except Exception:
                pass

        await asyncio.sleep(0.1)

        # Extract CSS data
        css_data = await _extract_css_data(page)

        # Run axe-core
        axe_results = await run_axe_core(page)
        css_data["axe_results"] = axe_results

        # Capture screenshot
        output_path.parent.mkdir(parents=True, exist_ok=True)
        await page.screenshot(path=str(output_path), full_page=False, type="png")

        await page.close()
        await browser.close()

        end_time = time.time()

        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=True,
            css_data=css_data,
            timing={"capture_ms": (end_time - start_time) * 1000},
            metadata={
                "viewport": f"{config.viewport_width}x{config.viewport_height}",
                "axe_violations": len(axe_results.get("violations", [])),
            },
        )

    except Exception as e:
        logger.error(f"Capture with axe failed: {e}")
        return CaptureResult(
            screenshot_path=output_path,
            url=url,
            success=False,
            error=str(e),
        )
