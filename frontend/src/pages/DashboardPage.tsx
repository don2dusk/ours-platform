import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Eye, MessageCircle, Heart, ChevronDown, ChevronUp, Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { storiesApi } from '../api/stories'
import { useAuthStore } from '../contexts/authStore'
import { ExtractionFeedbackPanel } from '../components/stories/ExtractionFeedbackPanel'
import type { Story, StoryStatus } from '../types'
import styles from './DashboardPage.module.css'

type Tab = 'stories' | 'bookmarks' | 'profile'

const STATUS_LABELS: Record<StoryStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_extraction: 'In Extraction',
  pending_review: 'Pending Review',
  archive_ready: 'Archive Ready',
  needs_development: 'Needs Development',
  rejected: 'Rejected',
  archived: 'Archived',
}

const STATUS_COLORS: Partial<Record<StoryStatus, string>> = {
  draft: '#8a9bb0',
  submitted: '#6b8cff',
  in_extraction: '#f0a500',
  archive_ready: '#4caf82',
  needs_development: '#e07b54',
  rejected: '#e05252',
  archived: '#c9a84c',
}

const EXTRACTION_VISIBLE_STATUSES: StoryStatus[] = [
  'pending_review', 'archive_ready', 'needs_development', 'archived',
]

function StoryRow({ story }: { story: Story }) {
  const qc = useQueryClient()
  const [showExtraction, setShowExtraction] = useState(false)
  const canViewExtraction = EXTRACTION_VISIBLE_STATUSES.includes(story.status)

  const { data: extraction } = useQuery({
    queryKey: ['story-extraction', story.id],
    queryFn: () => storiesApi.getExtraction(story.id).then(r => r.data),
    enabled: showExtraction && canViewExtraction,
  })

  const submitMutation = useMutation({
    mutationFn: () => storiesApi.submit(story.id),
    onSuccess: () => { toast.success('Story submitted!'); qc.invalidateQueries({ queryKey: ['my-stories'] }) },
    onError: () => toast.error('Failed to submit story'),
  })

  return (
    <div className={styles.storyRowWrap}>
      <div className={styles.storyRow}>
        <div className={styles.storyInfo}>
          <Link to={`/stories/${story.id}`} className={styles.storyTitle}>
            {story.title ?? 'Untitled Story'}
          </Link>
          <div className={styles.storyMeta}>
            <span
              className={styles.statusBadge}
              style={{ color: STATUS_COLORS[story.status] ?? '#8a9bb0', borderColor: STATUS_COLORS[story.status] ?? '#8a9bb0' }}
            >
              {STATUS_LABELS[story.status]}
            </span>
            <span className={styles.statSmall}><Eye size={11} />{story.views ?? 0}</span>
            <span className={styles.statSmall}><MessageCircle size={11} />{story.commentsCount ?? 0}</span>
            <span className={styles.statSmall}><Heart size={11} />{story.likes ?? 0}</span>
          </div>
        </div>
        <div className={styles.storyActions}>
          {story.status === 'draft' && (
            <button
              className={styles.actionBtn}
              onClick={() => submitMutation.mutate()}
              disabled={submitMutation.isPending}
            >
              <Send size={13} />
              Submit
            </button>
          )}
          {canViewExtraction && (
            <button
              className={`${styles.actionBtnGhost} ${showExtraction ? styles.actionBtnActive : ''}`}
              onClick={() => setShowExtraction(v => !v)}
              title="View extraction feedback"
            >
              {showExtraction ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              Feedback
            </button>
          )}
        </div>
      </div>
      {showExtraction && canViewExtraction && (
        <div className={styles.extractionExpand}>
          <ExtractionFeedbackPanel extraction={extraction} />
        </div>
      )}
    </div>
  )
}

export function DashboardPage() {
  const [tab, setTab] = useState<Tab>('stories')
  const { user } = useAuthStore()

  const { data: myStories = [], isLoading: loadingStories } = useQuery({
    queryKey: ['my-stories'],
    queryFn: () => storiesApi.list({ mine: true }).then(r => r.data.data),
    enabled: tab === 'stories',
  })

  const { data: bookmarks = [], isLoading: loadingBookmarks } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: () => storiesApi.listBookmarks().then(r => r.data),
    enabled: tab === 'bookmarks',
  })

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <div className={styles.pageHeader}>
          <h1 className={styles.heading}>Dashboard</h1>
          <Link to="/" className={styles.btnGold}>
            <Plus size={14} />
            New Story
          </Link>
        </div>

        <div className={styles.tabs}>
          {([['stories', 'My Stories'], ['bookmarks', 'Bookmarks'], ['profile', 'Profile']] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              className={`${styles.tabBtn} ${tab === key ? styles.tabActive : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'stories' && (
          <div className={styles.panel}>
            {loadingStories ? (
              <div className={styles.empty}>Loading…</div>
            ) : myStories.length === 0 ? (
              <div className={styles.empty}>You haven't submitted any stories yet.</div>
            ) : (
              <div className={styles.storyList}>
                {myStories.map(s => <StoryRow key={s.id} story={s} />)}
              </div>
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className={styles.panel}>
            {loadingBookmarks ? (
              <div className={styles.empty}>Loading…</div>
            ) : bookmarks.length === 0 ? (
              <div className={styles.empty}>No bookmarked stories yet.</div>
            ) : (
              <div className={styles.storyList}>
                {bookmarks.map(s => (
                  <div key={s.id} className={styles.storyRow}>
                    <div className={styles.storyInfo}>
                      <Link to={`/stories/${s.id}`} className={styles.storyTitle}>
                        {s.title ?? 'Untitled Story'}
                      </Link>
                      <div className={styles.storyMeta}>
                        <span className={styles.statSmall}><Eye size={11} />{s.views ?? 0}</span>
                        <span className={styles.statSmall}><Heart size={11} />{s.likes ?? 0}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'profile' && (
          <div className={styles.panel}>
            <div className={styles.profileCard}>
              <div className={styles.profileAvatar}>
                {user?.fullName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'}
              </div>
              <div>
                <div className={styles.profileName}>{user?.fullName}</div>
                <div className={styles.profileEmail}>{user?.email}</div>
                <div className={styles.profileRole}>{user?.role}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
