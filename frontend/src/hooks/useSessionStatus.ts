import { useQuery } from '@tanstack/react-query'
import { storiesApi } from '../api/stories'
import type { AgentSession } from '../types'

const POLL_INTERVAL = 1500
const TERMINAL = new Set<AgentSession['status']>(['completed', 'failed'])

export function useSessionStatus(sessionId: string | null) {
  return useQuery({
    queryKey: ['agent-session', sessionId],
    queryFn: () => storiesApi.getSession(sessionId!).then(r => r.data),
    enabled: !!sessionId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status && TERMINAL.has(status) ? false : POLL_INTERVAL
    },
  })
}
