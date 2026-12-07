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
 * Error message used when Chrome would have to run as root on Linux
 * without an explicit decision to disable its sandbox.
 */
export const CHROME_ROOT_SANDBOX_ERROR_MESSAGE =
  "Chrome cannot run as root on Linux with its sandbox enabled. " +
  "Running as a non-root user is recommended. " +
  "If running as root is unavoidable, explicitly pass the noSandbox: true " +
  "library option (or the --no-sandbox CLI flag) to disable the Chrome " +
  "sandbox at your own risk.";

export interface ChromeSandboxResolution {
  /** Whether Chrome must be launched with --no-sandbox. */
  disableSandbox: boolean;
  /**
   * When set, the launch must not proceed: the caller is running as root
   * on Linux without having explicitly opted in to disabling the sandbox,
   * and Chrome would refuse to start anyway. The message explains how to
   * proceed instead.
   */
  errorMessage?: string;
}

/**
 * Decide how Chrome's sandbox is handled for a launch.
 *
 * The sandbox is never disabled implicitly. An explicit override (the
 * `noSandbox` option) is the only way to disable it: `true` disables it
 * on any platform, while `false` or an omitted value keeps it enabled.
 * Only boolean true/false count as an override; any other runtime value
 * is treated as omitted.
 *
 * Running as root on Linux is the one case where keeping the sandbox
 * makes Chrome refuse to start at all. Rather than silently disabling
 * the sandbox (a security decision the library must not make on the
 * caller's behalf), that case resolves to an actionable error unless the
 * caller explicitly passed `noSandbox: true`.
 */
export function resolveChromeSandbox(
  platform: string,
  euid: number | undefined,
  noSandboxOverride?: boolean,
): ChromeSandboxResolution {
  const override =
    typeof noSandboxOverride === "boolean" ? noSandboxOverride : undefined;

  if (override === true) {
    return { disableSandbox: true };
  }

  if (platform === "linux" && euid === 0) {
    return {
      disableSandbox: false,
      errorMessage: CHROME_ROOT_SANDBOX_ERROR_MESSAGE,
    };
  }

  return { disableSandbox: false };
}
