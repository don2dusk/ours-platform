import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { storiesApi } from '../api/stories'
import { CategoryTabs } from '../components/stories/CategoryTabs'
import { StoryControls } from '../components/stories/StoryControls'
import { StoryGrid } from '../components/stories/StoryGrid'
import type { Sector, SortMode, ViewMode } from '../types'

export function HomePage() {
  const [sector, setSector] = useState<'all' | Sector>('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [view, setView] = useState<ViewMode>('masonry')
  const [viralActive, setViralActive] = useState(false)

  const { data: counts } = useQuery({
    queryKey: ['story-counts'],
    queryFn: () => storiesApi.getCounts().then(r => r.data),
    staleTime: 60_000,
  })

  return (
    <>
      <CategoryTabs active={sector} counts={counts} onChange={setSector} />
      <StoryControls
        sort={sort}
        view={view}
        viralActive={viralActive}
        onSortChange={s => { setSort(s); setViralActive(false) }}
        onViewChange={setView}
        onViralToggle={() => setViralActive(v => !v)}
      />
      <StoryGrid
        sector={sector}
        sort={sort}
        view={view}
        viralActive={viralActive}
      />
    </>
  )
}
