import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { vi } from 'vitest'
import { DEFAULT_APPEARANCE } from '../../shared/appearance'
import type { HostStateSnapshot, RpcMethod } from '../../shared/bridge'
import { Actions } from '../actions'
import { LocaleContext } from '../i18n'
import { DateFormatContext, TimeFormatContext } from '../timeFormat'

export function createHostState(overrides: Partial<HostStateSnapshot> = {}): HostStateSnapshot {
  return {
    revision: 1,
    phase: 'ready',
    home: '/mock/.t3',
    workspaceRoots: ['/workspace/t3-sidebar'],
    locale: 'en',
    appearance: DEFAULT_APPEARANCE,
    projects: [
      {
        id: 'proj-1',
        title: 't3-sidebar',
        workspaceRoot: '/workspace/t3-sidebar',
      },
    ],
    threads: [],
    providers: [],
    favoriteModels: [],
    draft: {
      projectId: 'proj-1',
      workspaceRoot: '/workspace/t3-sidebar',
      supportsNoProject: false,
      modelSelection: null,
      runtimeMode: 'approval-required',
      interactionMode: 'default',
    },
    transcript: [],
    pending: {
      approvals: [],
      userInputs: [],
      secrets: [],
    },
    history: {
      hasMore: false,
      loading: false,
      error: null,
    },
    threadLoading: false,
    sending: false,
    ...overrides,
  }
}

export interface RenderWithStateOptions extends Omit<RenderOptions, 'wrapper'> {
  readonly state?: HostStateSnapshot
  readonly onAction?: (method: RpcMethod, params?: unknown) => Promise<boolean>
}

export function renderWithState(ui: ReactElement, options: RenderWithStateOptions = {}) {
  const { state = createHostState(), onAction, ...renderOptions } = options
  const actionSpy = vi.fn(onAction ?? (async () => true))

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <LocaleContext.Provider value={state.locale ?? 'en'}>
        <DateFormatContext.Provider value={state.dateFormat ?? 'yyyy-MM-dd'}>
          <TimeFormatContext.Provider value={state.timeFormat ?? 'automatic'}>
            <Actions value={actionSpy}>{children}</Actions>
          </TimeFormatContext.Provider>
        </DateFormatContext.Provider>
      </LocaleContext.Provider>
    )
  }

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    actionSpy,
    state,
  }
}
