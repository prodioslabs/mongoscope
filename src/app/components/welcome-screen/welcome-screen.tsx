import { ScrollBoxRenderable, TextAttributes, type CliRenderer } from '@opentui/core'
import { useBindings } from '@opentui/keymap/react'
import { useRenderer } from '@opentui/react'
import { join, resolve } from 'node:path'
import { useEffect, useRef, useState } from 'react'
import { displayText } from '../../../lib/display-text'
import {
  elevatedFailureMessage,
  isDirectorySessionElevated,
  isPermissionDeniedMessage,
  listLogFilesElevated,
} from '../../lib/elevated-log-access'
import {
  filesFromListResult,
  listLogFiles,
  type ListLogFilesResult,
} from '../../lib/list-log-files'
import { type AppKeymapMode } from '../../lib/keymap-mode'
import {
  mongodbLogDirCandidates,
  pathIsExistingDirectory,
  resolveHomebrewPrefix,
  type MongodbLogDirCandidate,
} from '../../lib/mongodb-log-dir-candidates'
import {
  checkedDirectoryOutcome,
  formatWelcomeEmptyStateText,
  WELCOME_LOGS_LOADING_MESSAGE,
  welcomeLogListPhase,
} from '../../lib/welcome-empty-state'
import {
  toBindings,
  toFooter,
  WELCOME_PARSING_FOOTER,
  WELCOME_PERMISSION_FOOTER,
  WELCOME_RETRY_SUDO_KEYS,
  WELCOME_SHORTCUTS,
} from '../../shortcuts'
import { useFooterKeybindings } from '../footer-keybindings'
import { useSession } from '../../stores/session'
import { useTheme } from '../../stores/theme'
import { selectedForeground } from '../../theme'
import { ElevatedLogAccessDialog } from './elevated-log-access-dialog'

const MAX_VISIBLE_FILES = 5
const MAX_SECTION_WIDTH = 80
const PROGRESS_BAR_WIDTH = 24

const WELCOME_IDLE_KEYBINDINGS = toFooter(WELCOME_SHORTCUTS)

type ConfirmPurpose = 'list' | 'read'

type WelcomeSectionState = {
  path: string
  label: string
  list: ListLogFilesResult
  elevateError: string | null
}

type WelcomeScreenProps = {
  logDir: string
}

const SCOPE = [
  '  ▄███████████▄  ',
  '  █           █  ',
  '  █    ▄█▄    █  ',
  '  █ ▄▄▄█ █▄▄▄ █  ',
  '  █           █  ',
  '  ▀███████████▀  ',
].join('\n')

export function WelcomeScreen({ logDir }: WelcomeScreenProps) {
  const theme = useTheme((s) => s.theme)
  const renderer = useRenderer() as CliRenderer
  const parseProgress = useSession((s) => s.parseProgress)
  const parseError = useSession((s) => s.parseError)
  const startParse = useSession((s) => s.startParse)
  const parsing = parseProgress !== null

  const [listsLoaded, setListsLoaded] = useState(false)
  const [sections, setSections] = useState<WelcomeSectionState[]>([])
  const [activeSection, setActiveSection] = useState(0)
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([])
  const [confirmDirectory, setConfirmDirectory] = useState<string | null>(null)
  const [confirmPurpose, setConfirmPurpose] = useState<ConfirmPurpose>('list')
  const [pendingReadPath, setPendingReadPath] = useState<string | null>(null)
  const [elevatePending, setElevatePending] = useState(false)

  const listPhase = welcomeLogListPhase({
    listsLoaded,
    sections: sections.map((section) => ({
      status: section.list.status,
      fileCount: filesFromListResult(section.list).length,
    })),
  })

  const activeList = sections[activeSection]?.list
  const needsSudoFooter =
    !parsing &&
    confirmDirectory == null &&
    listsLoaded &&
    ((activeList != null && activeList.status === 'permission_denied') ||
      (parseError != null && isPermissionDeniedMessage(parseError)))

  useFooterKeybindings(
    needsSudoFooter
      ? WELCOME_PERMISSION_FOOTER
      : parsing
        ? WELCOME_PARSING_FOOTER
        : WELCOME_IDLE_KEYBINDINGS,
  )

  useEffect(
    function loadLogFileLists() {
      let cancelled = false
      setListsLoaded(false)

      async function load() {
        const homebrewPrefix = resolveHomebrewPrefix(
          { HOMEBREW_PREFIX: process.env.HOMEBREW_PREFIX },
          pathIsExistingDirectory,
        )
        const candidates = mongodbLogDirCandidates({
          platform: process.platform,
          homebrewPrefix,
          logDir,
          directoryExists: pathIsExistingDirectory,
        })
        const results = await Promise.all(
          candidates.map((candidate) => listLogFiles(candidate.path)),
        )
        if (cancelled) {
          return
        }

        setSections(
          candidates.map((candidate, index) =>
            sectionFromCandidate(candidate, results[index] ?? { status: 'empty' }),
          ),
        )
        setSelectedIndexes(candidates.map(() => 0))
        setActiveSection(0)
        setListsLoaded(true)
      }

      void load()

      return function cancelLoadLogFileLists() {
        cancelled = true
      }
    },
    [logDir],
  )

  useEffect(
    function clampSelectionToFiles() {
      setSelectedIndexes((indexes) =>
        sections.map((section, sectionIndex) => {
          const fileCount = filesFromListResult(section.list).length
          const current = indexes[sectionIndex] ?? 0
          if (fileCount === 0) {
            return 0
          }
          return Math.min(current, fileCount - 1)
        }),
      )
    },
    [sections],
  )

  const activeSectionRef = useRef(activeSection)
  const selectedIndexesRef = useRef(selectedIndexes)
  const sectionsRef = useRef(sections)
  const elevatePendingRef = useRef(elevatePending)
  const parseErrorRef = useRef(parseError)

  activeSectionRef.current = activeSection
  selectedIndexesRef.current = selectedIndexes
  sectionsRef.current = sections
  elevatePendingRef.current = elevatePending
  parseErrorRef.current = parseError

  function openConfirm(directory: string, purpose: ConfirmPurpose, readPath: string | null) {
    setConfirmPurpose(purpose)
    setPendingReadPath(readPath)
    setConfirmDirectory(directory)
  }

  function setElevateErrorForDirectory(directory: string, message: string | null) {
    setSections((current) =>
      current.map((section) =>
        section.path === directory ? { ...section, elevateError: message } : section,
      ),
    )
  }

  async function analyzeSelectedFile() {
    const section = sectionsRef.current[activeSectionRef.current]
    if (section == null) {
      return
    }
    const files = filesFromListResult(section.list)
    const name = files[selectedIndexesRef.current[activeSectionRef.current] ?? 0]
    if (!name) {
      return
    }
    const path = join(section.path, name)

    if (isDirectorySessionElevated(section.path)) {
      await startParse(path, { elevatedRenderer: renderer })
      return
    }

    const result = await startParse(path)
    if (result === 'permission_denied') {
      openConfirm(section.path, 'read', path)
    }
  }

  function requestSudoForActiveSection() {
    if (elevatePendingRef.current) {
      return
    }
    const section = sectionsRef.current[activeSectionRef.current]
    if (section == null) {
      return
    }

    if (section.list.status === 'permission_denied') {
      openConfirm(section.path, 'list', null)
      return
    }

    const error = parseErrorRef.current
    if (error != null && isPermissionDeniedMessage(error)) {
      const files = filesFromListResult(section.list)
      const name = files[selectedIndexesRef.current[activeSectionRef.current] ?? 0]
      if (name) {
        openConfirm(section.path, 'read', join(section.path, name))
      }
    }
  }

  function retrySudoForSection(sectionIndex: number) {
    if (parsing || elevatePendingRef.current) {
      return
    }
    activeSectionRef.current = sectionIndex
    setActiveSection(sectionIndex)
    requestSudoForActiveSection()
  }

  useBindings(
    function createWelcomeScreenLayer() {
      function logFilesForSection(sectionIndex: number) {
        const section = sectionsRef.current[sectionIndex]
        if (section == null) {
          return [] as string[]
        }
        return filesFromListResult(section.list)
      }

      function selectIndexInSection(sectionIndex: number, index: number) {
        setSelectedIndexes((indexes) => {
          if (indexes[sectionIndex] === index) {
            return indexes
          }
          const next = [...indexes]
          next[sectionIndex] = index
          return next
        })
      }

      function navigateSelection(delta: number) {
        const sectionCount = sectionsRef.current.length
        if (sectionCount === 0) {
          return
        }
        const section = activeSectionRef.current
        const files = logFilesForSection(section)
        const nextIndex = (selectedIndexesRef.current[section] ?? 0) + delta

        if (files.length > 0 && nextIndex >= 0 && nextIndex < files.length) {
          selectIndexInSection(section, nextIndex)
          return
        }

        const otherSection = (section + (delta < 0 ? sectionCount - 1 : 1)) % sectionCount
        const otherSectionFiles = logFilesForSection(otherSection)
        setActiveSection(otherSection)
        if (otherSectionFiles.length > 0) {
          selectIndexInSection(otherSection, delta < 0 ? otherSectionFiles.length - 1 : 0)
        }
      }

      return {
        appMode: 'base' satisfies AppKeymapMode,
        enabled: !parsing && confirmDirectory == null && !elevatePending && listsLoaded,
        commands: [
          {
            name: 'welcome.analyze',
            run() {
              void analyzeSelectedFile()
            },
          },
          {
            name: 'welcome.toggle-section',
            run() {
              const sectionCount = sectionsRef.current.length
              if (sectionCount === 0) {
                return
              }
              setActiveSection((section) => (section + 1) % sectionCount)
            },
          },
          {
            name: 'welcome.move-up',
            run() {
              navigateSelection(-1)
            },
          },
          {
            name: 'welcome.move-down',
            run() {
              navigateSelection(1)
            },
          },
          {
            name: 'welcome.retry-sudo',
            run() {
              requestSudoForActiveSection()
            },
          },
        ],
        bindings: toBindings(WELCOME_SHORTCUTS),
      }
    },
    [confirmDirectory, elevatePending, listsLoaded, parsing, renderer],
  )

  async function runElevatedConfirm() {
    if (confirmDirectory == null) {
      return
    }
    const directory = confirmDirectory
    const purpose = confirmPurpose
    const readPath = pendingReadPath

    setElevatePending(true)

    if (purpose === 'list') {
      const result = await listLogFilesElevated({
        renderer,
        dir: directory,
      })
      setElevatePending(false)
      setConfirmDirectory(null)
      setPendingReadPath(null)

      if (!result.ok) {
        setElevateErrorForDirectory(directory, result.message)
        return
      }

      setSections((current) =>
        current.map((section) =>
          section.path === directory
            ? { ...section, list: result.value, elevateError: null }
            : section,
        ),
      )
      setSelectedIndexes((indexes) => indexes.map(() => 0))
      return
    }

    if (readPath == null) {
      setElevatePending(false)
      setConfirmDirectory(null)
      return
    }

    const result = await startParse(readPath, { elevatedRenderer: renderer })
    setElevatePending(false)
    setConfirmDirectory(null)
    setPendingReadPath(null)

    if (result !== 'ok') {
      const message = useSession.getState().parseError ?? elevatedFailureMessage('other')
      setElevateErrorForDirectory(directory, message)
    } else {
      setElevateErrorForDirectory(directory, null)
    }
  }

  const emptyStateText =
    listPhase === 'empty'
      ? formatWelcomeEmptyStateText(
          sections.map((section) => ({
            absolutePath: resolve(section.path),
            outcome: checkedDirectoryOutcome(section.list.status),
          })),
        )
      : ''

  const sectionsToRender =
    listPhase === 'empty'
      ? sections.filter((section) => section.list.status === 'permission_denied')
      : sections

  return (
    <box
      flexGrow={1}
      flexDirection="column"
      justifyContent="center"
      alignItems="center"
      paddingTop={1}
      maxWidth={320}
      gap={0}
    >
      <box
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        justifyContent="center"
        marginBottom={2}
      >
        <text content={displayText(SCOPE)} fg={theme.accent} />
        <box flexDirection="column" alignItems="flex-start">
          <ascii-font text="MongoScope" color={theme.text} />
          <text content={displayText('a lens into your MongoDB')} fg={theme.textMuted} />
        </box>
      </box>
      <text content={displayText('Select a log file to analyze')} fg={theme.textMuted} />
      <box
        flexDirection="column"
        paddingLeft={1}
        paddingRight={1}
        width={MAX_SECTION_WIDTH}
        maxWidth={MAX_SECTION_WIDTH}
      >
        {listPhase === 'loading' ? (
          <text content={displayText(WELCOME_LOGS_LOADING_MESSAGE)} fg={theme.textMuted} />
        ) : null}
        {listPhase === 'empty' ? (
          <box flexDirection="column" marginBottom={sectionsToRender.length > 0 ? 1 : 0}>
            {emptyStateText.split('\n').map((line, index) => (
              <text
                key={`empty-${index}`}
                content={displayText(line === '' ? ' ' : line)}
                fg={theme.textMuted}
              />
            ))}
          </box>
        ) : null}
        {listPhase !== 'loading'
          ? sectionsToRender.map((section) => {
              const sectionIndex = sections.findIndex((entry) => entry.path === section.path)
              return (
                <LogFileSection
                  key={section.path}
                  sectionId={`section-${section.path}`}
                  title={section.label}
                  dir={section.path}
                  list={section.list}
                  elevateError={section.elevateError}
                  active={activeSection === sectionIndex}
                  selectedIndex={selectedIndexes[sectionIndex] ?? 0}
                  onSelectIndex={(index) => {
                    if (parsing) {
                      return
                    }
                    setActiveSection(sectionIndex)
                    setSelectedIndexes((indexes) => {
                      const next = [...indexes]
                      next[sectionIndex] = index
                      return next
                    })
                  }}
                  onRetrySudo={() => {
                    retrySudoForSection(sectionIndex)
                  }}
                />
              )
            })
          : null}
        {parseProgress !== null ? (
          <box flexDirection="column" marginTop={1} gap={0}>
            <text
              content={displayText(`Parsing… ${parseProgress}% ${progressBar(parseProgress)}`)}
              fg={theme.textMuted}
            />
          </box>
        ) : null}
        {parseError ? (
          <text content={displayText(parseError)} fg={theme.error} marginTop={1} />
        ) : null}
      </box>
      <ElevatedLogAccessDialog
        open={confirmDirectory != null}
        directory={confirmDirectory ?? ''}
        purpose={confirmPurpose}
        isPending={elevatePending}
        onConfirm={() => {
          if (confirmDirectory == null || elevatePending) {
            return
          }
          void runElevatedConfirm()
        }}
        onCancel={() => {
          if (elevatePending) {
            return
          }
          const directory = confirmDirectory
          setConfirmDirectory(null)
          setPendingReadPath(null)
          if (directory == null) {
            return
          }
          setElevateErrorForDirectory(directory, elevatedFailureMessage('cancelled'))
        }}
      />
    </box>
  )
}

function sectionFromCandidate(
  candidate: MongodbLogDirCandidate,
  list: ListLogFilesResult,
): WelcomeSectionState {
  return {
    path: candidate.path,
    label: candidate.label,
    list,
    elevateError: null,
  }
}

function progressBar(percent: number): string {
  const filled = Math.round((percent / 100) * PROGRESS_BAR_WIDTH)
  return `[${'█'.repeat(filled)}${'░'.repeat(PROGRESS_BAR_WIDTH - filled)}]`
}

function listStatusMessage(list: ListLogFilesResult): { content: string; tone: 'muted' | 'error' } {
  switch (list.status) {
    case 'ok':
      return { content: '', tone: 'muted' }
    case 'empty':
      return { content: 'No log files found', tone: 'muted' }
    case 'not_found':
      return {
        content:
          "Directory does not exist — pick a different path or confirm MongoDB's log location on this system",
        tone: 'error',
      }
    case 'permission_denied':
      return {
        content: 'Permission denied — cannot read this directory',
        tone: 'error',
      }
    case 'other':
      return { content: list.message, tone: 'error' }
  }
}

type LogFileSectionProps = {
  sectionId: string
  title: string
  dir: string
  list: ListLogFilesResult
  elevateError: string | null
  active: boolean
  selectedIndex: number
  onSelectIndex: (index: number) => void
  onRetrySudo: () => void
}

function LogFileSection({
  sectionId,
  title,
  dir,
  list,
  elevateError,
  active,
  selectedIndex,
  onSelectIndex,
  onRetrySudo,
}: LogFileSectionProps) {
  const theme = useTheme((s) => s.theme)
  const highlightFg = selectedForeground(theme)
  const files = filesFromListResult(list)
  const needsScroll = files.length > MAX_VISIBLE_FILES
  const status = listStatusMessage(list)
  const showPermissionRetry = list.status === 'permission_denied'
  const emptyLineCount =
    files.length > 0
      ? files.length
      : 1 + (showPermissionRetry ? 1 : 0) + (elevateError != null ? 1 : 0)
  const listHeight = Math.min(Math.max(emptyLineCount, 1), MAX_VISIBLE_FILES)
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)

  useEffect(
    function scrollHighlightedFileIntoView() {
      if (!active || !needsScroll) {
        return
      }
      const scroll = scrollRef.current
      if (!scroll) {
        return
      }
      scroll.scrollChildIntoView(`${sectionId}-file-${selectedIndex}`)
    },
    [active, needsScroll, sectionId, selectedIndex],
  )

  const rows =
    files.length > 0 ? (
      files.map((name, index) => {
        const highlighted = active && index === selectedIndex
        const fg = highlighted ? highlightFg : theme.text
        return (
          <box
            key={name}
            id={`${sectionId}-file-${index}`}
            flexDirection="row"
            gap={1}
            backgroundColor={highlighted ? theme.primary : theme.transparent}
            onMouseOver={() => onSelectIndex(index)}
            onMouseDown={() => onSelectIndex(index)}
            paddingLeft={1}
            paddingRight={1}
          >
            <text
              content={displayText(name)}
              fg={fg}
              attributes={highlighted ? TextAttributes.BOLD : undefined}
              flexGrow={1}
            />
            <text flexShrink={0} content={displayText(highlighted ? '●' : ' ')} fg={fg} />
          </box>
        )
      })
    ) : (
      <box flexDirection="column">
        <text
          content={displayText(status.content)}
          fg={status.tone === 'error' ? theme.error : theme.textMuted}
        />
        {showPermissionRetry ? (
          <text
            content={displayText(
              active
                ? `${WELCOME_RETRY_SUDO_KEYS} retry with sudo`
                : `select section, then ${WELCOME_RETRY_SUDO_KEYS} for sudo`,
            )}
            fg={theme.accent}
            onMouseDown={() => {
              if (active) {
                onRetrySudo()
              }
            }}
          />
        ) : null}
        {elevateError != null ? (
          <text content={displayText(elevateError)} fg={theme.error} />
        ) : null}
      </box>
    )

  return (
    <box
      flexShrink={0}
      flexDirection="column"
      borderStyle="single"
      borderColor={active ? theme.borderActive : theme.borderSubtle}
      paddingLeft={1}
      paddingRight={1}
    >
      <text
        content={displayText(`${title} (${dir})`)}
        fg={active ? theme.accent : theme.textMuted}
      />
      {needsScroll ? (
        <scrollbox
          ref={scrollRef}
          focusable={false}
          height={MAX_VISIBLE_FILES}
          backgroundColor={theme.backgroundElement}
          rootOptions={{ backgroundColor: theme.backgroundElement }}
          viewportOptions={{ backgroundColor: theme.backgroundElement }}
          contentOptions={{ backgroundColor: theme.backgroundElement }}
          scrollbarOptions={{
            trackOptions: {
              foregroundColor: theme.border,
              backgroundColor: theme.backgroundElement,
            },
          }}
        >
          {rows}
        </scrollbox>
      ) : (
        <box height={listHeight} flexDirection="column" backgroundColor={theme.backgroundElement}>
          {rows}
        </box>
      )}
    </box>
  )
}
