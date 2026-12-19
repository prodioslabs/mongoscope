import type { ListLogFilesResult } from './list-log-files'

export const WELCOME_LOGS_LOADING_MESSAGE = 'Looking for logs...'

export type WelcomeCheckedDirectoryOutcome = 'empty' | 'missing' | 'unreadable'

export type WelcomeCheckedDirectory = {
  absolutePath: string
  outcome: WelcomeCheckedDirectoryOutcome
}

export type WelcomeLogListPhase = 'loading' | 'empty' | 'lists'

export type WelcomeSectionListSnapshot = {
  status: ListLogFilesResult['status']
  fileCount: number
}

/**
 * Welcome list body phase. Empty-state copy must not be used while `listsLoaded` is false.
 */
export function welcomeLogListPhase(input: {
  listsLoaded: boolean
  sections: WelcomeSectionListSnapshot[]
}): WelcomeLogListPhase {
  if (!input.listsLoaded) {
    return 'loading'
  }
  if (input.sections.every((section) => section.fileCount === 0)) {
    return 'empty'
  }
  return 'lists'
}

export function checkedDirectoryOutcome(
  status: ListLogFilesResult['status'],
): WelcomeCheckedDirectoryOutcome {
  switch (status) {
    case 'ok':
    case 'empty':
      return 'empty'
    case 'not_found':
      return 'missing'
    case 'permission_denied':
    case 'other':
      return 'unreadable'
  }
}

function outcomeLine(outcome: WelcomeCheckedDirectoryOutcome): string {
  switch (outcome) {
    case 'empty':
      return 'no matching log files'
    case 'missing':
      return 'directory does not exist'
    case 'unreadable':
      return 'unreadable'
  }
}

/** Plain-text empty state for Welcome when no listed directory has log files. */
export function formatWelcomeEmptyStateText(checked: WelcomeCheckedDirectory[]): string {
  const lines: string[] = ['No MongoDB log files found in the folders checked:', '']

  for (const entry of checked) {
    lines.push(`- ${entry.absolutePath} (${outcomeLine(entry.outcome)})`)
  }

  lines.push(
    '',
    'Point MongoScope at a log with --log-path /path/to/mongod.log, --log-dir /path/to/logs, or run mongoscope from the folder that contains the log.',
    '',
    'Those folders are not searched recursively. A file is listed when its name ends in .log or starts with mongod.log or mongos.log, including rotated names such as mongod.log.1 and mongod.log.1.gz.',
    '',
    'To find the log path on a self-managed mongod, check systemLog.path in the config file, or run db.adminCommand({ getCmdLineOpts: 1 }) in mongosh.',
    '',
    'Docker and Atlas do not keep a host log file by default — export or download a log file first, then open it with --log-path.',
  )

  return lines.join('\n')
}
