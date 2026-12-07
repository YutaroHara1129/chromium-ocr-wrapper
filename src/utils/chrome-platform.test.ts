import { describe, expect, it } from "vitest";
import {
  resolveChromeUserDataDir,
  shouldDisableChromeSandbox,
} from "./chrome-platform.js";

describe("resolveChromeUserDataDir", () => {
  it("resolves the legacy macOS user data directory on darwin", () => {
    expect(resolveChromeUserDataDir("darwin", {}, "/Users/tester")).toBe(
      "/Users/tester/Library/Application Support/Google/Chrome",
    );
  });

  it("returns the legacy macOS path on darwin even when the home directory is empty", () => {
    // The legacy implementation interpolated HOME unconditionally, so an
    // empty HOME produced "/Library/Application Support/Google/Chrome".
    // Darwin resolution must never fall back to skipping the copy.
    expect(resolveChromeUserDataDir("darwin", {}, "")).toBe(
      "/Library/Application Support/Google/Chrome",
    );
  });

  it("prefers CHROME_CONFIG_HOME over XDG_CONFIG_HOME on linux", () => {
    expect(
      resolveChromeUserDataDir(
        "linux",
        {
          CHROME_CONFIG_HOME: "/custom/chrome-config",
          XDG_CONFIG_HOME: "/custom/xdg",
        },
        "/home/tester",
      ),
    ).toBe("/custom/chrome-config/google-chrome");
  });

  it("uses XDG_CONFIG_HOME on linux when CHROME_CONFIG_HOME is unset", () => {
    expect(
      resolveChromeUserDataDir(
        "linux",
        { XDG_CONFIG_HOME: "/custom/xdg" },
        "/home/tester",
      ),
    ).toBe("/custom/xdg/google-chrome");
  });

  it("falls back to ~/.config on linux when no config home is set", () => {
    expect(resolveChromeUserDataDir("linux", {}, "/home/tester")).toBe(
      "/home/tester/.config/google-chrome",
    );
  });

  it("treats empty config home values as unset on linux", () => {
    expect(
      resolveChromeUserDataDir(
        "linux",
        { CHROME_CONFIG_HOME: "", XDG_CONFIG_HOME: "/custom/xdg" },
        "/home/tester",
      ),
    ).toBe("/custom/xdg/google-chrome");
  });

  it("returns undefined on linux when no config home and no home directory exist", () => {
    expect(resolveChromeUserDataDir("linux", {}, "")).toBeUndefined();
  });

  it("resolves the user data directory under LOCALAPPDATA on win32", () => {
    expect(
      resolveChromeUserDataDir(
        "win32",
        { LOCALAPPDATA: "C:\\Users\\tester\\AppData\\Local" },
        "C:\\Users\\tester",
      ),
    ).toBe("C:\\Users\\tester\\AppData\\Local\\Google\\Chrome\\User Data");
  });

  it("returns undefined on win32 when LOCALAPPDATA is unset or empty", () => {
    expect(resolveChromeUserDataDir("win32", {}, "C:\\Users\\tester")).toBeUndefined();
    expect(
      resolveChromeUserDataDir("win32", { LOCALAPPDATA: "" }, "C:\\Users\\tester"),
    ).toBeUndefined();
  });

  it("returns undefined for unknown platforms", () => {
    expect(resolveChromeUserDataDir("freebsd", {}, "/home/tester")).toBeUndefined();
  });
});

describe("shouldDisableChromeSandbox", () => {
  it("disables the sandbox for root on linux by default", () => {
    expect(shouldDisableChromeSandbox("linux", 0)).toBe(true);
  });

  it("keeps the sandbox for a non-root user on linux", () => {
    expect(shouldDisableChromeSandbox("linux", 1000)).toBe(false);
  });

  it("keeps the sandbox on linux when the effective UID is unknown", () => {
    expect(shouldDisableChromeSandbox("linux", undefined)).toBe(false);
  });

  it("keeps the sandbox for root on other platforms", () => {
    expect(shouldDisableChromeSandbox("darwin", 0)).toBe(false);
    expect(shouldDisableChromeSandbox("win32", 0)).toBe(false);
  });

  it("an explicit override wins over the automatic decision in both directions", () => {
    expect(shouldDisableChromeSandbox("linux", 0, false)).toBe(false);
    expect(shouldDisableChromeSandbox("linux", 1000, true)).toBe(true);
    expect(shouldDisableChromeSandbox("darwin", 1000, true)).toBe(true);
  });
});
