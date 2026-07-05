import { useEffect, useRef } from 'react'
import axios from 'axios'
import Masonry from 'react-masonry-css'
import type { SortMode, ViewMode, Sector } from '../../types'
import { useInfiniteStories } from '../../hooks/useInfiniteStories'
import { StoryCard } from './StoryCard'
import { SkeletonCard } from './SkeletonCard'
import styles from './StoryGrid.module.css'

// Turn a load failure into a specific, actionable message.
function describeLoadError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    // No HTTP response reached us → network / connectivity / timeout.
    if (!error.response) {
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return 'The request timed out. Please try again.'
      }
      return "Can't reach the server. Check your internet connection and try again."
    }
    const status = error.response.status
    if (status === 429) return 'Too many requests right now. Please wait a moment and try again.'
    if (status >= 500) return 'The server ran into a problem. Please try again in a moment.'
    return `We couldn't load stories (error ${status}). Please try again.`
  }
  return 'Something went wrong loading stories. Please try again.'
}

const MASONRY_BREAKPOINTS = {
  default: 3,
  1100: 2,
  700: 1,
}

const FOCUSED_BREAKPOINTS = {
  default: 1,
}

interface Props {
  sector: 'all' | Sector
  sort: SortMode
  view: ViewMode
  viralActive: boolean
  searchQuery?: string
}

export function StoryGrid({ sector, sort, view, viralActive, searchQuery }: Props) {
  const sentinelRef = useRef<HTMLDivElement>(null)

  const filters = {
    status: 'archived',
    ...(sector !== 'all' && { sector }),
    sort: viralActive ? 'most_viral' as const : sort,
    ...(searchQuery && { q: searchQuery }),
  }

  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } = useInfiniteStories(filters)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting && hasNextPage) fetchNextPage() },
      { rootMargin: '200px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasNextPage, fetchNextPage])

  const stories = data?.pages.flatMap(p => p.data) ?? []

  if (isError) {
    return (
      <div className={styles.error}>
        <p className={styles.errorTitle}>{describeLoadError(error)}</p>
        <button type="button" className={styles.retryBtn} onClick={() => refetch()}>
          Try again
        </button>
      </div>
    )
  }

  // Context-aware empty state: nothing existing vs. nothing matching a filter/search.
  const emptyMessage = searchQuery
    ? `No stories match “${searchQuery}”.`
    : sector !== 'all'
      ? 'No stories in this category yet.'
      : 'No stories have been published yet.'

  const breakpoints = view === 'masonry' ? MASONRY_BREAKPOINTS : FOCUSED_BREAKPOINTS

  return (
    <div className={styles.wrap}>
      {isLoading ? (
        <Masonry breakpointCols={breakpoints} className={styles.grid} columnClassName={styles.col}>
          {Array.from({ length: 9 }).map((_, i) => (
            <SkeletonCard key={i} height={160 + (i % 3) * 60} />
          ))}
        </Masonry>
      ) : stories.length === 0 ? (
        <div className={styles.empty}>{emptyMessage}</div>
      ) : (
        <Masonry breakpointCols={breakpoints} className={styles.grid} columnClassName={styles.col}>
          {stories.map(story => (
            <StoryCard key={story.id} story={story} />
          ))}
        </Masonry>
      )}

      <div ref={sentinelRef} className={styles.sentinel} />

      {isFetchingNextPage && (
        <div className={styles.loadMore}>
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCard key={i} height={200} />
          ))}
        </div>
      )}
    </div>
  )
}
