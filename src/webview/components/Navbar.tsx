import {
  CalendarClockIcon,
  GitBranchIcon,
  HistoryIcon,
  PlusIcon,
  SquareArrowOutUpRightIcon,
} from '../ui/Codicons'
import { ServerIcon } from 'lucide-react'
import { useT } from '../i18n'
import { cn } from '../lib/utils'
import { IconButton, Tooltip, UiIcon } from '../ui'
import { T3SidebarIcon } from './T3SidebarIcon'

export type SidebarSubview = 'none' | 'history' | 'worktrees' | 'tasks' | 'env' | 'settings'

export interface NavbarProps {
  readonly title: string
  readonly activeSubview: SidebarSubview
  readonly hasActiveSessions?: boolean
  readonly taskCount?: number
  readonly showOpenInEditor?: boolean
  readonly onNewChat: () => void
  readonly onSelectSubview: (view: SidebarSubview) => void
  readonly onOpenInEditor?: () => void
  readonly className?: string
}

/** Unified Cline-style top icon navbar for sidebar and editor surfaces. */
export function Navbar({
  title,
  activeSubview,
  hasActiveSessions = false,
  taskCount = 0,
  showOpenInEditor = false,
  onNewChat,
  onSelectSubview,
  onOpenInEditor,
  className,
}: NavbarProps) {
  const t = useT()
  const toggleSubview = (target: Exclude<SidebarSubview, 'none'>) => {
    onSelectSubview(activeSubview === target ? 'none' : target)
  }

  return (
    <header
      data-testid="app-navbar"
      className={cn(
        'flex h-9 shrink-0 items-center justify-between gap-2 border-b border-vsc-border px-2.5 select-none',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-vsc-border bg-surface-2 text-vsc-fg">
          <T3SidebarIcon className="h-3.5 w-3.5" />
        </span>
        <span className="truncate text-[0.75rem] font-semibold text-vsc-fg" title={title}>
          {title}
        </span>
      </div>

      <nav aria-label={t('nav.aria')} className="flex shrink-0 items-center gap-0.5">
        <Tooltip content={t('nav.newChat')}>
          <IconButton
            variant="ghost"
            size="md"
            data-testid="navbar-tab-new"
            aria-label={t('nav.newChat')}
            title={t('nav.newChat')}
            onClick={onNewChat}
          >
            <UiIcon icon={PlusIcon} size="md" />
          </IconButton>
        </Tooltip>

        <Tooltip content={t('nav.history')}>
          <IconButton
            variant="ghost"
            size="md"
            active={activeSubview === 'history'}
            badgeDot={hasActiveSessions && activeSubview !== 'history'}
            data-testid="navbar-tab-history"
            aria-label={t('nav.history')}
            aria-pressed={activeSubview === 'history'}
            title={t('nav.history')}
            onClick={() => toggleSubview('history')}
          >
            <UiIcon icon={HistoryIcon} size="md" />
          </IconButton>
        </Tooltip>

        <Tooltip content={t('nav.worktrees')}>
          <IconButton
            variant="ghost"
            size="md"
            active={activeSubview === 'worktrees'}
            data-testid="navbar-tab-worktrees"
            aria-label={t('nav.worktrees')}
            aria-pressed={activeSubview === 'worktrees'}
            title={t('nav.worktrees')}
            onClick={() => toggleSubview('worktrees')}
          >
            <UiIcon icon={GitBranchIcon} size="md" />
          </IconButton>
        </Tooltip>

        <Tooltip content={taskCount > 0 ? `${t('nav.tasks')} (${taskCount})` : t('nav.tasks')}>
          <IconButton
            variant="ghost"
            size="md"
            active={activeSubview === 'tasks'}
            data-testid="navbar-tab-tasks"
            aria-label={t('nav.tasks')}
            aria-pressed={activeSubview === 'tasks'}
            title={taskCount > 0 ? `${t('nav.tasks')} (${taskCount})` : t('nav.tasks')}
            onClick={() => toggleSubview('tasks')}
          >
            <UiIcon icon={CalendarClockIcon} size="md" />
          </IconButton>
        </Tooltip>

        <Tooltip content={t('nav.envUsage')}>
          <IconButton
            variant="ghost"
            size="md"
            active={activeSubview === 'env'}
            data-testid="navbar-tab-env"
            aria-label={t('nav.envUsage')}
            aria-pressed={activeSubview === 'env'}
            title={t('nav.envUsage')}
            onClick={() => toggleSubview('env')}
          >
            <UiIcon icon={ServerIcon} size="md" />
          </IconButton>
        </Tooltip>

        {showOpenInEditor && onOpenInEditor ? (
          <Tooltip content={t('nav.openInEditor')}>
            <IconButton
              variant="ghost"
              size="md"
              data-testid="navbar-tab-editor"
              aria-label={t('nav.openInEditor')}
              title={t('nav.openInEditor')}
              onClick={onOpenInEditor}
            >
              <UiIcon icon={SquareArrowOutUpRightIcon} size="sm" />
            </IconButton>
          </Tooltip>
        ) : null}
      </nav>
    </header>
  )
}
