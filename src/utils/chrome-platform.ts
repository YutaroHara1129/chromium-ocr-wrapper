/**
 * Platform-specific Chrome runtime decisions, kept as pure functions so the
 * full platform matrix can be unit-tested on any host.
 *
 * The user data directory rules mirror Chromium's own resolution
 * (docs/user_data_dir.md and chrome_paths_linux.cc) for the default
 * Google Chrome Stable profile:
 * - darwin: ~/Library/Application Support/Google/Chrome
 * - linux: $CHROME_CONFIG_HOME, else $XDG_CONFIG_HOME, else ~/.config,
 *   with "google-chrome" appended
 * - win32: %LOCALAPPDATA%\Google\Chrome\User Data (note the trailing
 *   "User Data", which darwin and linux do not have)
 *
 * Beta/Dev/Canary channel profiles, Chromium's own profile directory, and
 * Chrome's $CHROME_USER_DATA_DIR / --user-data-dir overrides are not
 * consulted.
 */

/**
 * Resolve the host Chrome user data directory for the given platform.
 * Returns undefined when the location cannot be determined (unknown
 * platform, or a required environment value such as LOCALAPPDATA is
 * missing or empty), in which case callers skip the profile asset copy
 * instead of guessing a path. On darwin the legacy path is always
 * returned, exactly as the pre-existing implementation constructed it:
 * `${HOME}/Library/Application Support/Google/Chrome`, even when HOME is
 * empty (which yields "/Library/Application Support/Google/Chrome").
 *
 * Empty environment values count as unset, matching the XDG Base
 * Directory specification. Note that this deliberately deviates from
 * Chromium's literal handling of an empty $CHROME_CONFIG_HOME: Chromium
 * keeps the empty value and ends up with a working-directory-relative
 * "google-chrome" path. For a library that is a hazard (the result would
 * silently depend on the caller's working directory), so the XDG rule
 * wins here.
 */
export function resolveChromeUserDataDir(
  platform: string,
  env: NodeJS.ProcessEnv,
  homeDir: string,
): string | undefined {
  switch (platform) {
    case "darwin":
      return `${homeDir}/Library/Application Support/Google/Chrome`;
    case "linux": {
      const configHome =
        env.CHROME_CONFIG_HOME ||
        env.XDG_CONFIG_HOME ||
        (homeDir ? `${homeDir}/.config` : "");
      return configHome ? `${configHome}/google-chrome` : undefined;
    }
    case "win32": {
      const localAppData = env.LOCALAPPDATA;
      return localAppData
        ? `${localAppData}\\Google\\Chrome\\User Data`
        : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Decide whether Chrome must be launched with --no-sandbox.
 *
 * Chrome refuses to start as root with the sandbox enabled, so on Linux
 * running with an effective UID of 0 the sandbox is disabled by default.
 * Every other platform / user keeps the sandbox. An explicit override
 * (the `noSandbox` option) always wins over this automatic decision, in
 * both directions.
 */
export function shouldDisableChromeSandbox(
  platform: string,
  euid: number | undefined,
  noSandboxOverride?: boolean,
): boolean {
  if (noSandboxOverride !== undefined) {
    return noSandboxOverride;
  }
  return platform === "linux" && euid === 0;
}
