import { useEffect, useRef, useLayoutEffect } from 'react'
import { isObject } from '../shared/bridge'
import { bridge, Events } from './bridge-client'
import type { HostStateSnapshot } from '../shared/bridge'
import { filePickActive, settleDraftAttachments } from './composerAttachments'
import { flushDraftForHandoff } from './composerDrafts'

export function useDraftHandoff(state: HostStateSnapshot | null) {
  const current = useRef(state)
  useLayoutEffect(() => {
    current.current = state
  }, [state])
  useEffect(() => {
    let active: string | undefined
    const clear = () => {
      active = undefined
      document.getElementById('root')?.removeAttribute('inert')
    }
    const off = bridge.on(Events.prepareHandoff, (data) => {
      if (
        !isObject(data) ||
        typeof data.token !== 'string' ||
        typeof data.thread !== 'string' ||
        typeof data.source !== 'boolean'
      )
        return
      const { token, thread, source } = data
      if (source && filePickActive(thread)) {
        void bridge.request('handoffReady', { token, ok: false }).catch(() => undefined)
        return
      }
      active = token
      document.getElementById('root')?.setAttribute('inert', '')
      const ready = async () => {
        if (current.current?.activeThreadId !== thread) return false
        if (source) {
          await settleDraftAttachments(thread)
          if (
            active !== token ||
            current.current?.activeThreadId !== thread ||
            filePickActive(thread)
          )
            return false
          await flushDraftForHandoff(thread)
        }
        return (
          active === token &&
          current.current?.activeThreadId === thread &&
          !!current.current?.access?.readOnly !== source
        )
      }
      void ready()
        .catch(() => false)
        .then((ok) => bridge.request('handoffReady', { token, ok }))
        .catch(() => {
          if (active === token) clear()
        })
    })
    const finish = bridge.on(Events.finishHandoff, (data) => {
      if (isObject(data) && data.token === active) clear()
    })
    return () => {
      off()
      finish()
      clear()
    }
  }, [])
}
