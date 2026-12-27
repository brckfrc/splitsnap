/**
 * The small file on the website that says which app builds are still supported
 * and whether the backend is under planned maintenance (`website/app-config.json`,
 * rules in `docs/plans/minimum-version.md`).
 *
 * Everything here follows one rule: **when in doubt, let the user in.** A file
 * that is missing, half-written or of an unexpected shape must never lock
 * anyone out.
 */
export type AppConfig = {
  /** Builds below this one are blocked. */
  minBuild: number | null;
  /** Builds below this one are told about the newer version. */
  latestBuild: number | null;
  /** Text to show while the backend is under planned maintenance. */
  maintenance: string | null;
};

export type AppGate =
  | { kind: 'open'; updateAvailable: boolean }
  | { kind: 'update-required' }
  | { kind: 'maintenance'; message: string };

function toBuild(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** Reads the parsed JSON file. `null` when it is not an object at all. */
export function parseAppConfig(raw: unknown): AppConfig | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { ios, maintenance } = raw as { ios?: unknown; maintenance?: unknown };
  const builds = (typeof ios === 'object' && ios !== null ? ios : {}) as Record<string, unknown>;
  const text = typeof maintenance === 'string' ? maintenance.trim() : '';
  return {
    minBuild: toBuild(builds.minBuild),
    latestBuild: toBuild(builds.latestBuild),
    maintenance: text.length > 0 ? text : null,
  };
}

/** The native build number as a number; `null` when it cannot be read. */
export function parseBuildNumber(value: string | null | undefined): number | null {
  const text = value?.trim() ?? '';
  return /^\d+$/.test(text) ? toBuild(Number(text)) : null;
}

export function isBuildSupported(build: number | null, minBuild: number | null): boolean {
  return build === null || minBuild === null || build >= minBuild;
}

/** What the app shows for this config: itself, the update screen or the maintenance screen. */
export function resolveAppGate(config: AppConfig | null, build: number | null): AppGate {
  if (!config) return { kind: 'open', updateAvailable: false };
  // An unsupported build is told to update even during maintenance: that is
  // something the user can do now, and waiting would not help them.
  if (!isBuildSupported(build, config.minBuild)) return { kind: 'update-required' };
  if (config.maintenance) return { kind: 'maintenance', message: config.maintenance };
  return { kind: 'open', updateAvailable: !isBuildSupported(build, config.latestBuild) };
}

/** Whether the stored answer is old enough to ask again when the app returns to the foreground. */
export function shouldRefreshConfig(
  gate: AppGate,
  checkedAt: number | null,
  now: number,
  maxAgeMs: number,
): boolean {
  // Someone looking at a blocking screen has probably just updated or waited:
  // always ask again. A clock that moved backwards counts as old.
  if (gate.kind !== 'open' || checkedAt === null) return true;
  return now < checkedAt || now - checkedAt >= maxAgeMs;
}
