import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { adminApi } from '../api/admin'
import { storiesApi } from '../api/stories'
import { useSessionStatus } from '../hooks/useSessionStatus'
import { ExtractionFeedbackPanel } from '../components/stories/ExtractionFeedbackPanel'
import type { Story, User, UserRole } from '../types'
import styles from './AdminPage.module.css'

type Tab = 'pending' | 'stories' | 'users' | 'audit'

interface AuditEntry {
  id: string
  action: string
  entityType: string
  entityId?: string
  userId: string
  ipAddress?: string
  createdAt: string
}

const ROLES: UserRole[] = ['admin', 'facilitator', 'contributor', 'viewer']

function PendingStoryRow({ story }: { story: Story }) {
  const qc = useQueryClient()
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [showExtraction, setShowExtraction] = useState(false)
  const [stuckSession, setStuckSession] = useState(false)

  const { data: session } = useSessionStatus(sessionId)

  const { data: extraction } = useQuery({
    queryKey: ['story-extraction', story.id],
    queryFn: () => storiesApi.getExtraction(story.id).then(r => r.data),
    enabled: showExtraction,
  })

  const triggerMutation = useMutation<{ data: { sessionId: string } }, unknown, boolean>({
    mutationFn: (force: boolean) => storiesApi.triggerExtraction(story.id, force),
    onSuccess: (res) => {
      toast.success('Extraction triggered')
      setSessionId(res.data.sessionId)
      setShowExtraction(true)
      setStuckSession(false)
      qc.invalidateQueries({ queryKey: ['admin-pending'] })
    },
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
        ?? 'Failed to trigger extraction'
      if (status === 409) {
        setStuckSession(true)
        toast.error('A previous extraction is stuck. Click "Force Retry" to cancel it and re-run.')
      } else {
        toast.error(msg)
      }
    },
  })

  const isRunning = session && !['completed', 'failed'].includes(session.status)

  return (
    <>
      <tr>
        <td className={styles.tdTitle}>{story.title ?? '—'}</td>
        <td>{story.contributor?.user.fullName ?? '—'}</td>
        <td>{story.sector ?? '—'}</td>
        <td>{story.submittedAt ? new Date(story.submittedAt).toLocaleDateString() : '—'}</td>
        <td>
          <div className={styles.tdActions}>
            {stuckSession ? (
              <button
                className={styles.actionBtnWarn}
                onClick={() => triggerMutation.mutate(true)}
                disabled={triggerMutation.isPending}
              >
                Force Retry
              </button>
            ) : (
              <button
                className={styles.actionBtn}
                onClick={() => triggerMutation.mutate(false)}
                disabled={triggerMutation.isPending || !!isRunning}
              >
                {isRunning ? 'Extracting…' : 'Run Extraction'}
              </button>
            )}
            <button
              className={`${styles.actionBtnGhost} ${showExtraction ? styles.actionBtnActive : ''}`}
              onClick={() => setShowExtraction(v => !v)}
            >
              {showExtraction ? 'Hide' : 'View'} Feedback
            </button>
          </div>
        </td>
      </tr>
      {showExtraction && (
        <tr>
          <td colSpan={5} className={styles.tdExpanded}>
            <ExtractionFeedbackPanel
              extraction={extraction}
              session={session}
              isPolling={!!isRunning}
            />
          </td>
        </tr>
      )}
    </>
  )
}

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('pending')
  const qc = useQueryClient()

  const { data: submittedStories = [], isError: pendingError } = useQuery<Story[]>({
    queryKey: ['admin-pending', 'submitted'],
    queryFn: () => storiesApi.list({ status: 'submitted' }).then(r => r.data.data),
    enabled: tab === 'pending',
  })
  const { data: inExtractionStories = [] } = useQuery<Story[]>({
    queryKey: ['admin-pending', 'in_extraction'],
    queryFn: () => storiesApi.list({ status: 'in_extraction' }).then(r => r.data.data),
    enabled: tab === 'pending',
  })
  const pendingStories = [...submittedStories, ...inExtractionStories]
  const loadingPending = false

  const { data: allStories = [], isLoading: loadingStories, isError: storiesError } = useQuery<Story[]>({
    queryKey: ['admin-stories'],
    queryFn: () => storiesApi.list({}).then(r => r.data.data),
    enabled: tab === 'stories',
  })

  const { data: users = [], isLoading: loadingUsers, isError: usersError } = useQuery<User[]>({
    queryKey: ['admin-users'],
    queryFn: () => adminApi.listUsers().then(r => r.data),
    enabled: tab === 'users',
  })

  const { data: auditLogs = [], isLoading: loadingAudit, isError: auditError } = useQuery<AuditEntry[]>({
    queryKey: ['admin-audit'],
    queryFn: () => adminApi.auditLogs().then(r => r.data),
    enabled: tab === 'audit',
  })

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => adminApi.setUserRole(id, role),
    onSuccess: () => { toast.success('Role updated'); qc.invalidateQueries({ queryKey: ['admin-users'] }) },
    onError: () => toast.error('Failed to update role'),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => adminApi.setUserStatus(id, status),
    onSuccess: () => { toast.success('Status updated'); qc.invalidateQueries({ queryKey: ['admin-users'] }) },
    onError: () => toast.error('Failed to update status'),
  })

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <h1 className={styles.heading}>Admin Panel</h1>

        <div className={styles.tabs}>
          {([
            ['pending', 'Pending Review'],
            ['stories', 'All Stories'],
            ['users', 'Users'],
            ['audit', 'Audit Log'],
          ] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              className={`${styles.tabBtn} ${tab === key ? styles.tabActive : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
              {key === 'pending' && pendingStories.length > 0 && (
                <span className={styles.badge}>{pendingStories.length}</span>
              )}
            </button>
          ))}
        </div>

        {/* Pending Review */}
        {tab === 'pending' && (
          <div className={styles.panel}>
            {loadingPending ? <div className={styles.empty}>Loading…</div> :
              pendingError ? <div className={styles.empty} style={{ color: '#e05252' }}>Failed to load stories — check your session and try refreshing.</div> :
              pendingStories.length === 0 ? <div className={styles.empty}>No stories pending review.</div> : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Contributor</th>
                      <th>Sector</th>
                      <th>Submitted</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingStories.map(s => <PendingStoryRow key={s.id} story={s} />)}
                  </tbody>
                </table>
              )}
          </div>
        )}

        {/* All Stories */}
        {tab === 'stories' && (
          <div className={styles.panel}>
            {loadingStories ? <div className={styles.empty}>Loading…</div> :
              storiesError ? <div className={styles.empty} style={{ color: '#e05252' }}>Failed to load stories — check your session and try refreshing.</div> :
              allStories.length === 0 ? <div className={styles.empty}>No stories.</div> : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Sector</th>
                      <th>Country</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allStories.map(s => (
                      <tr key={s.id}>
                        <td className={styles.tdTitle}>{s.title ?? '—'}</td>
                        <td><span className={styles.statusTag}>{s.status}</span></td>
                        <td>{s.sector ?? '—'}</td>
                        <td>{s.country ?? '—'}</td>
                        <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        )}

        {/* Users */}
        {tab === 'users' && (
          <div className={styles.panel}>
            {loadingUsers ? <div className={styles.empty}>Loading…</div> :
              usersError ? <div className={styles.empty} style={{ color: '#e05252' }}>Failed to load users — check your session and try refreshing.</div> :
              users.length === 0 ? <div className={styles.empty}>No users.</div> : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u: User) => (
                      <tr key={u.id}>
                        <td>{u.fullName}</td>
                        <td className={styles.tdEmail}>{u.email}</td>
                        <td>
                          <select
                            className={styles.inlineSelect}
                            value={u.role}
                            onChange={e => roleMutation.mutate({ id: u.id, role: e.target.value })}
                          >
                            {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td>
                          <select
                            className={styles.inlineSelect}
                            value={u.status}
                            onChange={e => statusMutation.mutate({ id: u.id, status: e.target.value })}
                          >
                            {['active', 'suspended', 'pending_verification'].map(s => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        )}

        {/* Audit Log */}
        {tab === 'audit' && (
          <div className={styles.panel}>
            {loadingAudit ? <div className={styles.empty}>Loading…</div> :
              auditError ? <div className={styles.empty} style={{ color: '#e05252' }}>Failed to load audit log — check your session and try refreshing.</div> :
              auditLogs.length === 0 ? <div className={styles.empty}>No audit entries.</div> : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Entity</th>
                      <th>User</th>
                      <th>IP</th>
                      <th>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((entry, i) => (
                      <tr key={entry.id ?? i}>
                        <td><span className={styles.actionTag}>{entry.action}</span></td>
                        <td>{entry.entityType} {entry.entityId ? `#${entry.entityId.slice(0, 8)}` : ''}</td>
                        <td>{entry.userId ? entry.userId.slice(0, 8) + '…' : '—'}</td>
                        <td>{entry.ipAddress ?? '—'}</td>
                        <td>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        )}
      </div>
    </div>
  )
}
