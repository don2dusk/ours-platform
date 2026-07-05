import { LayoutGrid, Square, SlidersHorizontal } from 'lucide-react'
import type { SortMode, ViewMode } from '../../types'
import styles from './StoryControls.module.css'

interface Props {
  sort: SortMode
  view: ViewMode
  viralActive: boolean
  onSortChange: (s: SortMode) => void
  onViewChange: (v: ViewMode) => void
  onViralToggle: () => void
}

export function StoryControls({ sort, view, viralActive, onSortChange, onViewChange, onViralToggle }: Props) {
  return (
    <div className={styles.bar}>
      <div className={styles.left}>
        <button
          className={`${styles.viralBtn} ${viralActive ? styles.viralActive : ''}`}
          onClick={onViralToggle}
        >
          MOST VIRAL
        </button>

        <button className={styles.filterBtn}>
          <SlidersHorizontal size={13} />
          Filter
        </button>
      </div>

      <div className={styles.right}>
        <select
          className={styles.sortSelect}
          value={sort}
          onChange={e => onSortChange(e.target.value as SortMode)}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="most_viral">Most Viral</option>
        </select>

        <div className={styles.viewToggle}>
          <button
            className={`${styles.viewBtn} ${view === 'masonry' ? styles.viewActive : ''}`}
            onClick={() => onViewChange('masonry')}
            aria-label="Masonry view"
          >
            <LayoutGrid size={15} />
          </button>
          <button
            className={`${styles.viewBtn} ${view === 'focused' ? styles.viewActive : ''}`}
            onClick={() => onViewChange('focused')}
            aria-label="Focused view"
          >
            <Square size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}
