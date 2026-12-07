/**
 * Platform-specific Chrome runtime decisions, kept as pure functions so the
 * full platform matrix can be unit-tested on any host.
 *
 * The user data directory rules mirror Chromium's own resolution
 * (docs/user_data_dir.md and chrome_paths_linux.cc):
 * - darwin: ~/Library/Application Support/Google/Chrome
 * - linux: $CHROME_CONFIG_HOME, else $XDG_CONFIG_HOME, else ~/.config,
 *   with "google-chrome" appended
 * - win32: %LOCALAPPDATA%\Google\Chrome\User Data (note the trailing
 *   "User Data", which darwin and linux do not have)
 */

/**
 * Resolve the host Chrome user data directory for the given platform.
 * Returns undefined when the location cannot be determined (unknown
 * platform, or a required environment value such as HOME / LOCALAPPDATA
 * is missing or empty), in which case callers skip the profile asset copy
 * instead of guessing a path. Empty environment values count as unset,
 * matching Chromium and the XDG Base Directory specification.
 */
export function resolveChromeUserDataDir(
  platform: string,
  env: NodeJS.ProcessEnv,
  homeDir: string,
): string | undefined {
  switch (platform) {
    case "darwin":
      return homeDir
        ? `${homeDir}/Library/Application Support/Google/Chrome`
        : undefined;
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
