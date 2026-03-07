/**
 * Parse progress output from render-cinema.ts and ffmpeg subprocesses.
 *
 * render-cinema.ts writes progress lines like:
 *   \r   [====...   ] 45%
 *
 * ffmpeg writes progress lines like:
 *   frame= 1234 fps= 30 ... time=00:01:23.45 ...
 */

/**
 * Extract the render percentage (0-100) from a render-cinema.ts stdout line.
 *
 * Matches patterns like `] 45%` or `] 100%` anywhere in the line, which
 * corresponds to the progress bar format:
 *   `\r   [====...   ] 45%`
 *
 * @param line - A line (or partial line) of stdout from the render process
 * @returns The percentage as a number (0-100), or null if no match
 */
export function parseRenderProgress(line: string): number | null {
  // Match the progress bar pattern: "] <number>%"
  const match = line.match(/]\s*(\d{1,3})%/);
  if (match) {
    const value = parseInt(match[1], 10);
    if (value >= 0 && value <= 100) {
      return value;
    }
  }
  return null;
}

/**
 * Extract assembly progress from an ffmpeg stderr line by parsing the `time=` field.
 *
 * ffmpeg outputs lines like:
 *   frame=  120 fps= 30 q=28.0 size=    1024kB time=00:01:23.45 bitrate=...
 *
 * We extract the time and convert it to total seconds. The caller can then
 * compute a percentage if the total duration is known. For simplicity, this
 * function returns the elapsed seconds as a number, which the server can
 * use to compute progress against a known total.
 *
 * However, since the assembly endpoint doesn't know the total duration upfront,
 * we return the raw seconds. The server can treat this as an opaque progress
 * indicator or estimate percentage from clip count.
 *
 * @param line - A line of stderr from the ffmpeg process
 * @returns The elapsed time in seconds, or null if no time= field found
 */
export function parseAssemblyProgress(line: string): number | null {
  // Match time=HH:MM:SS.ff or time=MM:SS.ff
  const match = line.match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
  if (match) {
    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);
    const centiseconds = parseInt(match[4], 10);
    return hours * 3600 + minutes * 60 + seconds + centiseconds / 100;
  }
  return null;
}
