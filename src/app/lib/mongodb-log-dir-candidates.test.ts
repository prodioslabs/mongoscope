import { describe, expect, it } from 'vitest'
import { MONGODB_DEFAULT_LOG_DIR } from './list-log-files'
import {
  mongodbLogDirCandidates,
  resolveHomebrewPrefix,
} from './mongodb-log-dir-candidates'

function existsSet(paths: string[]): (path: string) => boolean {
  const set = new Set(paths)
  return (path) => set.has(path)
}

describe('mongodbLogDirCandidates', () => {
  it('lists the Linux package dir when it exists, plus --log-dir', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'linux',
      homebrewPrefix: '/opt/homebrew',
      logDir: '.',
      directoryExists: existsSet([MONGODB_DEFAULT_LOG_DIR]),
    })
    expect(candidates).toEqual([
      { path: MONGODB_DEFAULT_LOG_DIR, label: 'MongoDB logs', source: 'package' },
      { path: '.', label: 'Log directory', source: 'log-dir' },
    ])
  })

  it('omits the Linux package dir when missing and still lists --log-dir', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'linux',
      homebrewPrefix: null,
      logDir: '/custom/logs',
      directoryExists: existsSet([]),
    })
    expect(candidates).toEqual([
      { path: '/custom/logs', label: 'Log directory', source: 'log-dir' },
    ])
  })

  it('lists Homebrew Apple Silicon prefix path when it exists', () => {
    const prefix = '/opt/homebrew'
    const logPath = `${prefix}/var/log/mongodb`
    const candidates = mongodbLogDirCandidates({
      platform: 'darwin',
      homebrewPrefix: prefix,
      logDir: '.',
      directoryExists: existsSet([prefix, logPath]),
    })
    expect(candidates).toEqual([
      { path: logPath, label: 'Homebrew MongoDB logs', source: 'homebrew' },
      { path: '.', label: 'Log directory', source: 'log-dir' },
    ])
  })

  it('lists Homebrew Intel prefix path when it exists', () => {
    const prefix = '/usr/local'
    const logPath = `${prefix}/var/log/mongodb`
    const candidates = mongodbLogDirCandidates({
      platform: 'darwin',
      homebrewPrefix: prefix,
      logDir: '.',
      directoryExists: existsSet([logPath]),
    })
    expect(candidates).toEqual([
      { path: logPath, label: 'Homebrew MongoDB logs', source: 'homebrew' },
      { path: '.', label: 'Log directory', source: 'log-dir' },
    ])
  })

  it('derives a custom Homebrew prefix without hardcoding the full log path', () => {
    const prefix = '/custom/brew'
    const logPath = `${prefix}/var/log/mongodb`
    const candidates = mongodbLogDirCandidates({
      platform: 'darwin',
      homebrewPrefix: prefix,
      logDir: '.',
      directoryExists: existsSet([logPath]),
    })
    expect(candidates[0]).toEqual({
      path: logPath,
      label: 'Homebrew MongoDB logs',
      source: 'homebrew',
    })
  })

  it('skips a Homebrew section when the prefix is set but the log dir does not exist', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'darwin',
      homebrewPrefix: '/missing/brew',
      logDir: '.',
      directoryExists: existsSet([]),
    })
    expect(candidates).toEqual([{ path: '.', label: 'Log directory', source: 'log-dir' }])
  })

  it('lists only --log-dir on win32', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'win32',
      homebrewPrefix: null,
      logDir: '.',
      directoryExists: existsSet([MONGODB_DEFAULT_LOG_DIR, 'C:\\data']),
    })
    expect(candidates).toEqual([{ path: '.', label: 'Log directory', source: 'log-dir' }])
  })

  it('returns only --log-dir when nothing exists', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'linux',
      homebrewPrefix: null,
      logDir: '.',
      directoryExists: existsSet([]),
    })
    expect(candidates).toEqual([{ path: '.', label: 'Log directory', source: 'log-dir' }])
  })

  it('lists several system dirs that exist on darwin', () => {
    const prefix = '/opt/homebrew'
    const brewLogs = `${prefix}/var/log/mongodb`
    const candidates = mongodbLogDirCandidates({
      platform: 'darwin',
      homebrewPrefix: prefix,
      logDir: '.',
      directoryExists: existsSet([brewLogs, MONGODB_DEFAULT_LOG_DIR]),
    })
    expect(candidates).toEqual([
      { path: brewLogs, label: 'Homebrew MongoDB logs', source: 'homebrew' },
      { path: MONGODB_DEFAULT_LOG_DIR, label: 'MongoDB logs', source: 'package' },
      { path: '.', label: 'Log directory', source: 'log-dir' },
    ])
  })

  it('dedupes when --log-dir equals a system candidate', () => {
    const candidates = mongodbLogDirCandidates({
      platform: 'linux',
      homebrewPrefix: null,
      logDir: MONGODB_DEFAULT_LOG_DIR,
      directoryExists: existsSet([MONGODB_DEFAULT_LOG_DIR]),
    })
    expect(candidates).toEqual([
      { path: MONGODB_DEFAULT_LOG_DIR, label: 'MongoDB logs', source: 'package' },
    ])
  })
})

describe('resolveHomebrewPrefix', () => {
  it('uses HOMEBREW_PREFIX when that directory exists', () => {
    expect(
      resolveHomebrewPrefix({ HOMEBREW_PREFIX: '/custom/brew' }, existsSet(['/custom/brew'])),
    ).toBe('/custom/brew')
  })

  it('returns null when HOMEBREW_PREFIX is set but missing', () => {
    expect(resolveHomebrewPrefix({ HOMEBREW_PREFIX: '/missing/brew' }, existsSet([]))).toBeNull()
  })

  it('falls back to Apple Silicon then Intel defaults when unset', () => {
    expect(resolveHomebrewPrefix({}, existsSet(['/opt/homebrew']))).toBe('/opt/homebrew')
    expect(resolveHomebrewPrefix({}, existsSet(['/usr/local']))).toBe('/usr/local')
  })
})
