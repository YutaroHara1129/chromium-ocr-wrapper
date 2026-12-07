import { describe, expect, it } from "vitest";
import {
  CHROME_ROOT_SANDBOX_ERROR_MESSAGE,
  resolveChromeSandbox,
  resolveChromeUserDataDir,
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

describe("resolveChromeSandbox", () => {
  it("refuses root on linux without an explicit opt-in", () => {
    const resolution = resolveChromeSandbox("linux", 0);
    expect(resolution.disableSandbox).toBe(false);
    expect(resolution.errorMessage).toBe(CHROME_ROOT_SANDBOX_ERROR_MESSAGE);
    expect(resolution.errorMessage).toContain("cannot run as root");
    expect(resolution.errorMessage).toContain("non-root user is recommended");
    expect(resolution.errorMessage).toContain("noSandbox: true");
    expect(resolution.errorMessage).toContain("--no-sandbox");
  });

  it("refuses root on linux even when the override is explicitly false", () => {
    const resolution = resolveChromeSandbox("linux", 0, false);
    expect(resolution.disableSandbox).toBe(false);
    expect(resolution.errorMessage).toBe(CHROME_ROOT_SANDBOX_ERROR_MESSAGE);
  });

  it("disables the sandbox for root on linux only with an explicit opt-in", () => {
    expect(resolveChromeSandbox("linux", 0, true)).toEqual({
      disableSandbox: true,
    });
  });

  it("keeps the sandbox for a non-root user on linux by default", () => {
    expect(resolveChromeSandbox("linux", 1000)).toEqual({
      disableSandbox: false,
    });
    expect(resolveChromeSandbox("linux", 1000, false)).toEqual({
      disableSandbox: false,
    });
  });

  it("keeps the sandbox on linux when the effective UID is unknown", () => {
    expect(resolveChromeSandbox("linux", undefined)).toEqual({
      disableSandbox: false,
    });
  });

  it("never refuses root on other platforms", () => {
    expect(resolveChromeSandbox("darwin", 0)).toEqual({
      disableSandbox: false,
    });
    expect(resolveChromeSandbox("win32", 0)).toEqual({
      disableSandbox: false,
    });
  });

  it("an explicit true disables the sandbox on any platform and user", () => {
    expect(resolveChromeSandbox("linux", 1000, true)).toEqual({
      disableSandbox: true,
    });
    expect(resolveChromeSandbox("darwin", 1000, true)).toEqual({
      disableSandbox: true,
    });
  });

  it("treats non-boolean override values as omitted", () => {
    const truthyString = "false" as unknown as boolean;
    expect(resolveChromeSandbox("linux", 1000, truthyString)).toEqual({
      disableSandbox: false,
    });
    // As root, a non-boolean value must not silently disable the sandbox;
    // it falls back to the refusal, like an omitted override.
    const asRoot = resolveChromeSandbox("linux", 0, truthyString);
    expect(asRoot.disableSandbox).toBe(false);
    expect(asRoot.errorMessage).toBe(CHROME_ROOT_SANDBOX_ERROR_MESSAGE);
  });
});
