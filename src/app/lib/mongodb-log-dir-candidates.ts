import { statSync } from 'node:fs'
import { join } from 'node:path'
import { MONGODB_DEFAULT_LOG_DIR } from './list-log-files'

/** True when `path` exists and is a directory. */
export function pathIsExistingDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

export type MongodbLogDirCandidateSource = 'package' | 'homebrew' | 'log-dir'

export type MongodbLogDirCandidate = {
  path: string
  label: string
  source: MongodbLogDirCandidateSource
}

export type MongodbLogDirCandidatesInput = {
  platform: string
  homebrewPrefix: string | null
  logDir: string
  directoryExists: (path: string) => boolean
}

/**
 * Ordered Welcome log directories for a platform.
 * System candidates are included only when `directoryExists` is true.
 * `--log-dir` is always included; duplicate paths keep the earlier (system) entry.
 */
export function mongodbLogDirCandidates(
  input: MongodbLogDirCandidatesInput,
): MongodbLogDirCandidate[] {
  const candidates: MongodbLogDirCandidate[] = []
  const seen = new Set<string>()

  function tryAddSystem(path: string, label: string, source: 'package' | 'homebrew') {
    if (seen.has(path)) {
      return
    }
    if (!input.directoryExists(path)) {
      return
    }
    seen.add(path)
    candidates.push({ path, label, source })
  }

  if (input.platform === 'linux') {
    tryAddSystem(MONGODB_DEFAULT_LOG_DIR, 'MongoDB logs', 'package')
  } else if (input.platform === 'darwin') {
    const prefix = input.homebrewPrefix
    if (prefix != null && prefix !== '') {
      tryAddSystem(join(prefix, 'var/log/mongodb'), 'Homebrew MongoDB logs', 'homebrew')
    }
    tryAddSystem(MONGODB_DEFAULT_LOG_DIR, 'MongoDB logs', 'package')
  }

  if (!seen.has(input.logDir)) {
    seen.add(input.logDir)
    candidates.push({ path: input.logDir, label: 'Log directory', source: 'log-dir' })
  }

  return candidates
}

export type ResolveHomebrewPrefixEnv = {
  HOMEBREW_PREFIX?: string
}

/**
 * Homebrew prefix for candidate paths.
 * A non-empty `HOMEBREW_PREFIX` that does not exist yields `null` (no Homebrew section).
 * When unset, tries default Apple Silicon then Intel prefixes.
 */
export function resolveHomebrewPrefix(
  env: ResolveHomebrewPrefixEnv,
  directoryExists: (path: string) => boolean,
): string | null {
  const configured = env.HOMEBREW_PREFIX?.trim()
  if (configured != null && configured !== '') {
    if (directoryExists(configured)) {
      return configured
    }
    return null
  }

  const defaultPrefixes = ['/opt/homebrew', '/usr/local'] as const
  for (const prefix of defaultPrefixes) {
    if (directoryExists(prefix)) {
      return prefix
    }
  }
  return null
}
