import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart, MessageCircle, Bookmark, Eye, ArrowLeft, Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { storiesApi } from '../api/stories'
import { useAuthStore } from '../contexts/authStore'
import { ExtractionFeedbackPanel } from '../components/stories/ExtractionFeedbackPanel'
import styles from './StoryDetailPage.module.css'

const SECTOR_LABELS: Record<string, string> = {
  health: 'Health', housing: 'Housing', infrastructure: 'Infrastructure',
  culture: 'Culture', education: 'Education', nutrition: 'Nutrition',
  history: 'History', research: 'Research', architecture: 'Architecture',
  ecology: 'Ecology', other: 'Other',
}

function AnalysisPart({ heading, value }: { heading: string; value: string | null | undefined }) {
  if (value == null || value === '') return null
  return (
    <div>
      <h3 className={styles.analysisSubHeading}>{heading}</h3>
      <p className={styles.body}>{value}</p>
    </div>
  )
}

export function StoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { isAuthenticated, user } = useAuthStore()
  const qc = useQueryClient()
  const [commentBody, setCommentBody] = useState('')

  const { data: story, isLoading } = useQuery({
    queryKey: ['story', id],
    queryFn: () => storiesApi.get(id!).then(r => r.data),
    enabled: !!id,
  })

  const { data: comments = [] } = useQuery({
    queryKey: ['story-comments', id],
    queryFn: () => storiesApi.getComments(id!).then(r => r.data),
    enabled: !!id,
  })

  // Public 4S analysis narrative — shown to everyone on archived stories.
  const { data: analysis } = useQuery({
    queryKey: ['story-analysis', id],
    queryFn: () => storiesApi.getAnalysis(id!).then(r => r.data),
    enabled: !!id && story?.status === 'archived',
  })

  // Fetch extraction for admin/facilitator or the contributing user
  const canSeeExtraction = isAuthenticated() &&
    (user?.role === 'admin' || user?.role === 'facilitator' ||
      (user?.role === 'contributor' && story?.contributorId))

  const isOwnerOrAdmin = isAuthenticated() &&
    (user?.role === 'admin' || user?.role === 'facilitator' ||
      (user?.role === 'contributor' && story?.contributorId))

  const EXTRACTION_STATUSES = ['in_extraction', 'pending_review', 'archive_ready', 'needs_development', 'rejected', 'archived']
  const hasExtraction = !!story && EXTRACTION_STATUSES.includes(story.status)

  const { data: extraction } = useQuery({
    queryKey: ['story-extraction', id],
    queryFn: () => storiesApi.getExtraction(id!).then(r => r.data),
    enabled: !!id && !!canSeeExtraction && hasExtraction,
  })

  const likeMutation = useMutation({
    mutationFn: () => story?.likedByMe ? storiesApi.unlike(id!) : storiesApi.like(id!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['story', id] }),
  })

  const bookmarkMutation = useMutation({
    mutationFn: () => story?.bookmarkedByMe ? storiesApi.unbookmark(id!) : storiesApi.bookmark(id!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['story', id] }),
  })

  const commentMutation = useMutation({
    mutationFn: () => storiesApi.postComment(id!, commentBody),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['story-comments', id] })
      setCommentBody('')
    },
    onError: () => toast.error('Failed to post comment'),
  })

  if (isLoading) return <div className={styles.loading}>Loading…</div>
  if (!story) return <div className={styles.loading}>Story not found.</div>

  const contributor = story.contributor as Record<string, any> | undefined
  const fullName = contributor?.user?.fullName ?? contributor?.user?.full_name
  const initials = fullName?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <Link to="/" className={styles.back}>
          <ArrowLeft size={14} />
          Back to Archive
        </Link>

        <div className={styles.layout}>
          {/* ── Main content ── */}
          <main className={styles.main}>
            {story.featuredImageUrl && (
              <img src={story.featuredImageUrl} alt={story.title ?? ''} className={styles.hero} />
            )}

            <div className={styles.header}>
              {story.sector && (
                <span className={`${styles.sectorPill} ${styles[`sector_${story.sector}`]}`}>
                  {SECTOR_LABELS[story.sector]}
                </span>
              )}
              <h1 className={styles.title}>{story.title ?? 'Untitled Story'}</h1>

              <div className={styles.authorRow}>
                <div className={styles.avatar}>{initials}</div>
                <div>
                  <div className={styles.authorName}>{fullName}</div>
                  {contributor?.discipline && (
                    <div className={styles.authorMeta}>{contributor.discipline}</div>
                  )}
                </div>
              </div>
            </div>

            {story.culturalPrinciple && (
              <section className={styles.section}>
                <h2 className={styles.sectionHeading}>Cultural Principle</h2>
                <p className={styles.body}>{story.culturalPrinciple}</p>
              </section>
            )}

            {story.provenance && (
              <section className={styles.section}>
                <h2 className={styles.sectionHeading}>Provenance</h2>
                <p className={styles.body}>{story.provenance}</p>
              </section>
            )}

            {analysis && (
              <section className={styles.section}>
                <h2 className={styles.sectionHeading}>Story Analysis</h2>
                <div className={styles.analysis}>
                  <AnalysisPart heading="The Space" value={analysis.s1SpaceDescription} />
                  <AnalysisPart heading="The Problem" value={analysis.s2ProblemStatement} />
                  <AnalysisPart heading="Acutely Felt By" value={analysis.s2AcutelyFeltBy} />
                  <AnalysisPart heading="Cultural Principle" value={analysis.st1CulturalPrinciple} />
                  <AnalysisPart heading="Provenance" value={analysis.st2Provenance} />
                  <AnalysisPart heading="What Was Built" value={analysis.sol1WhatWasBuilt} />
                  <AnalysisPart heading="Outcome" value={analysis.sol2Outcome} />
                  <AnalysisPart
                    heading="Replicability"
                    value={
                      analysis.sy1Replicable == null
                        ? analysis.sy1ReplicationConditions
                        : [
                            analysis.sy1Replicable ? 'Replicable.' : 'Context-specific.',
                            analysis.sy1ReplicationConditions,
                          ]
                            .filter(Boolean)
                            .join(' ')
                    }
                  />
                  <AnalysisPart heading="Transferable Knowledge" value={analysis.sy2TransferableKnowledge} />
                </div>
              </section>
            )}

            {story.tags && story.tags.length > 0 && (
              <div className={styles.tags}>
                {story.tags.map(t => (
                  <span key={t.id} className={styles.tag}>{t.tagValue}</span>
                ))}
              </div>
            )}

            {/* Comments */}
            <section className={styles.section}>
              <h2 className={styles.sectionHeading}>
                <MessageCircle size={16} />
                Comments ({comments.length})
              </h2>

              {isAuthenticated() && (
                <form
                  className={styles.commentForm}
                  onSubmit={e => { e.preventDefault(); if (commentBody.trim()) commentMutation.mutate() }}
                >
                  <input
                    className={styles.commentInput}
                    placeholder="Add a comment…"
                    value={commentBody}
                    onChange={e => setCommentBody(e.target.value)}
                  />
                  <button
                    type="submit"
                    className={styles.commentSubmit}
                    disabled={!commentBody.trim() || commentMutation.isPending}
                  >
                    <Send size={14} />
                  </button>
                </form>
              )}

              <div className={styles.commentList}>
                {comments.map(c => (
                  <div key={c.id} className={styles.comment}>
                    <div className={styles.commentAvatar}>
                      {c.user.fullName?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'}
                    </div>
                    <div>
                      <div className={styles.commentAuthor}>{c.user.fullName}</div>
                      <p className={styles.commentBody}>{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </main>

          {/* ── Sidebar ── */}
          <aside className={styles.sidebar}>
            {/* Engagement */}
            <div className={styles.sideCard}>
              <div className={styles.engagementRow}>
                <button
                  className={`${styles.engBtn} ${story.likedByMe ? styles.engActive : ''}`}
                  onClick={() => isAuthenticated() && likeMutation.mutate()}
                  disabled={!isAuthenticated()}
                >
                  <Heart size={16} fill={story.likedByMe ? 'currentColor' : 'none'} />
                  <span>{story.likes ?? 0}</span>
                </button>

                <button
                  className={`${styles.engBtn} ${story.bookmarkedByMe ? styles.engActive : ''}`}
                  onClick={() => isAuthenticated() && bookmarkMutation.mutate()}
                  disabled={!isAuthenticated()}
                >
                  <Bookmark size={16} fill={story.bookmarkedByMe ? 'currentColor' : 'none'} />
                </button>

                <span className={styles.viewsStat}>
                  <Eye size={14} />
                  {story.views ?? 0} views
                </span>
              </div>
            </div>

            {/* Story metadata */}
            <div className={styles.sideCard}>
              <h3 className={styles.sideHeading}>Details</h3>
              {story.country && (
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Country</span>
                  <span>{story.country}</span>
                </div>
              )}
              {story.community && (
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Community</span>
                  <span>{story.community}</span>
                </div>
              )}
              {contributor?.discipline && (
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Discipline</span>
                  <span>{contributor.discipline}</span>
                </div>
              )}
              {story.archivedAt && (
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Archived</span>
                  <span>{new Date(story.archivedAt).toLocaleDateString()}</span>
                </div>
              )}
            </div>

            {/* Upload details — visible to owner, admin, facilitator */}
            {isOwnerOrAdmin && story.hasDocument && (
              <div className={styles.sideCard}>
                <h3 className={styles.sideHeading}>Document Upload</h3>
                {story.documentName && (
                  <div className={styles.detail}>
                    <span className={styles.detailKey}>File</span>
                    <span title={story.documentName} style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                      {story.documentName}
                    </span>
                  </div>
                )}
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Status</span>
                  <span style={{ color: 'var(--color-success, #16a34a)', fontWeight: 500 }}>Text extracted ✓</span>
                </div>
                <div className={styles.detail} style={{ flexDirection: 'column', gap: 6 }}>
                  <span className={styles.detailKey} style={{ marginBottom: 2 }}>Auto-detected</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.8rem' }}>
                    <span style={{ opacity: story.title ? 1 : 0.4 }}>
                      {story.title ? '✓' : '–'} Title{story.title ? `: ${story.title}` : ' (not detected)'}
                    </span>
                    <span style={{ opacity: story.sector ? 1 : 0.4 }}>
                      {story.sector ? '✓' : '–'} Sector{story.sector ? `: ${story.sector}` : ' (not detected)'}
                    </span>
                    <span style={{ opacity: story.country ? 1 : 0.4 }}>
                      {story.country ? '✓' : '–'} Country{story.country ? `: ${story.country}` : ' (not detected)'}
                    </span>
                  </div>
                </div>
                <div className={styles.detail}>
                  <span className={styles.detailKey}>Story status</span>
                  <span style={{
                    background: 'var(--color-surface-alt, #f3f4f6)',
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'capitalize',
                    letterSpacing: '0.02em',
                  }}>
                    {story.status.replace(/_/g, ' ')}
                  </span>
                </div>
                {story.submittedAt && (
                  <div className={styles.detail}>
                    <span className={styles.detailKey}>Submitted</span>
                    <span>{new Date(story.submittedAt).toLocaleDateString()}</span>
                  </div>
                )}
              </div>
            )}

            {/* Co-authors */}
            {story.coAuthors && story.coAuthors.length > 0 && (
              <div className={styles.sideCard}>
                <h3 className={styles.sideHeading}>Contributors</h3>
                {story.coAuthors.map(ca => (
                  <div key={ca.id} className={styles.coAuthor}>
                    <div className={styles.coAuthorName}>{ca.name}</div>
                    {ca.role && <div className={styles.coAuthorRole}>{ca.role}</div>}
                  </div>
                ))}
              </div>
            )}

            {/* Extraction feedback panel */}
            {canSeeExtraction && extraction && (
              <div className={styles.sideCard}>
                <ExtractionFeedbackPanel extraction={extraction} />
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
