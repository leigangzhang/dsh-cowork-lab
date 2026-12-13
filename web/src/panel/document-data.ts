/**
 * 面板侧的工作项数据（T-0030）：读 live 核心的工作项视图，并订阅模拟 SSE。
 *
 * 首次读 `live.document(id)`；之后收到工作项 / 批注 / 建议事件就重读。原型直接重读整份视图，
 * 不做增量折叠：一个工作项的批注与建议量很小。读取期间再来的事件记一个脏标记，读完后补一次。
 */
import { useEffect, useState } from 'react'
import type { DocumentId, DocumentView } from '../../../src/protocol/index.ts'
import type { SimulatedEventStream } from '../host/host-sim.ts'
import type { LiveCore } from './live.ts'

export interface DocumentState {
  readonly view: DocumentView | null
  readonly loaded: boolean
}

const INITIAL: DocumentState = { view: null, loaded: false }

export function useDocument(
  live: LiveCore,
  documentId: DocumentId,
  stream: SimulatedEventStream,
): DocumentState {
  const [state, setState] = useState<DocumentState>(INITIAL)

  useEffect(() => {
    let disposed = false
    let loading = false
    let dirty = false

    const load = (): void => {
      if (disposed) return
      if (loading) {
        dirty = true
        return
      }
      loading = true
      void live.document(documentId).then(
        (view) => {
          if (disposed) return
          loading = false
          setState({ view, loaded: true })
          if (dirty) {
            dirty = false
            load()
          }
        },
        (error: unknown) => {
          if (disposed) return
          loading = false
          console.error('工作项读取失败', error)
        },
      )
    }

    load()
    const unsubscribe = stream.subscribe((event) => {
      if (event.type === 'hello' || event.type === 'resync') {
        load()
        return
      }
      if (event.type !== 'event') return
      const type = event.event.type
      if (type.startsWith('document.') || type.startsWith('annotation.') || type.startsWith('suggestion.')) load()
    })

    return () => {
      disposed = true
      unsubscribe()
    }
  }, [live, documentId, stream])

  return state
}
