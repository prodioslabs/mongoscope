import { describe, expect, it } from 'vitest'
import {
  checkedDirectoryOutcome,
  formatWelcomeEmptyStateText,
  shouldShowWelcomeEmptyState,
  WELCOME_LOGS_LOADING_MESSAGE,
  welcomeLogListPhase,
} from './welcome-empty-state'

describe('welcomeLogListPhase', () => {
  it('stays loading until the first load finishes (empty-state text must not apply yet)', () => {
    expect(
      welcomeLogListPhase({
        listsLoaded: false,
        sections: [{ status: 'empty', fileCount: 0 }],
      }),
    ).toBe('loading')
    expect(
      shouldShowWelcomeEmptyState({
        listsLoaded: false,
        sections: [{ status: 'empty', fileCount: 0 }],
      }),
    ).toBe(false)
    expect(WELCOME_LOGS_LOADING_MESSAGE).toBe('Looking for logs...')
    expect(
      formatWelcomeEmptyStateText([
        { absolutePath: '/tmp', outcome: 'empty' },
      ]).includes('No MongoDB log files found'),
    ).toBe(true)
  })

  it('shows empty only when every section has zero files after load', () => {
    expect(
      welcomeLogListPhase({
        listsLoaded: true,
        sections: [
          { status: 'empty', fileCount: 0 },
          { status: 'not_found', fileCount: 0 },
        ],
      }),
    ).toBe('empty')
    expect(
      welcomeLogListPhase({
        listsLoaded: true,
        sections: [
          { status: 'ok', fileCount: 2 },
          { status: 'empty', fileCount: 0 },
        ],
      }),
    ).toBe('lists')
  })

  it('treats permission_denied as empty-phase when no files were listed', () => {
    expect(
      welcomeLogListPhase({
        listsLoaded: true,
        sections: [{ status: 'permission_denied', fileCount: 0 }],
      }),
    ).toBe('empty')
  })
})

describe('checkedDirectoryOutcome', () => {
  it('maps list statuses for empty-state lines', () => {
    expect(checkedDirectoryOutcome('ok')).toBe('empty')
    expect(checkedDirectoryOutcome('empty')).toBe('empty')
    expect(checkedDirectoryOutcome('not_found')).toBe('missing')
    expect(checkedDirectoryOutcome('permission_denied')).toBe('unreadable')
    expect(checkedDirectoryOutcome('other')).toBe('unreadable')
  })
})

describe('formatWelcomeEmptyStateText', () => {
  it('lists absolute paths and outcomes for linux-like empty checks', () => {
    const text = formatWelcomeEmptyStateText([
      { absolutePath: '/var/log/mongodb', outcome: 'empty' },
      { absolutePath: '/home/user', outcome: 'empty' },
    ])
    expect(text).toContain('- /var/log/mongodb (no matching log files)')
    expect(text).toContain('- /home/user (no matching log files)')
    expect(text).toContain('--log-path')
    expect(text).toContain('--log-dir')
    expect(text).toContain('systemLog.path')
    expect(text).toContain('db.adminCommand({ getCmdLineOpts: 1 })')
    expect(text).toContain('Docker and Atlas')
    expect(text).not.toContain('Program Files')
  })

  it('describes missing and unreadable directories', () => {
    const text = formatWelcomeEmptyStateText([
      { absolutePath: '/opt/homebrew/var/log/mongodb', outcome: 'missing' },
      { absolutePath: '/var/log/mongodb', outcome: 'unreadable' },
      { absolutePath: '/cwd', outcome: 'empty' },
    ])
    expect(text).toContain('- /opt/homebrew/var/log/mongodb (directory does not exist)')
    expect(text).toContain('- /var/log/mongodb (unreadable)')
    expect(text).toContain('- /cwd (no matching log files)')
  })

  it('covers darwin Homebrew, win32 log-dir-only, and nothing-exists cases', () => {
    const darwin = formatWelcomeEmptyStateText([
      { absolutePath: '/opt/homebrew/var/log/mongodb', outcome: 'empty' },
      { absolutePath: '/Users/dev', outcome: 'empty' },
    ])
    expect(darwin).toContain('/opt/homebrew/var/log/mongodb')

    const intel = formatWelcomeEmptyStateText([
      { absolutePath: '/usr/local/var/log/mongodb', outcome: 'empty' },
      { absolutePath: '/Users/dev', outcome: 'empty' },
    ])
    expect(intel).toContain('/usr/local/var/log/mongodb')

    const custom = formatWelcomeEmptyStateText([
      { absolutePath: '/custom/brew/var/log/mongodb', outcome: 'empty' },
      { absolutePath: '/tmp/workdir', outcome: 'empty' },
    ])
    expect(custom).toContain('/custom/brew/var/log/mongodb')

    const missingPrefix = formatWelcomeEmptyStateText([
      { absolutePath: '/tmp/workdir', outcome: 'empty' },
    ])
    expect(missingPrefix).not.toContain('homebrew')
    expect(missingPrefix).toContain('/tmp/workdir')

    const win32 = formatWelcomeEmptyStateText([
      { absolutePath: 'C:\\Users\\dev', outcome: 'empty' },
    ])
    expect(win32).toContain('C:\\Users\\dev')
    expect(win32).not.toContain('MongoDB\\Server')
  })
})
