import styles from './CategoryTabs.module.css'
import type { Sector, StoryCounts } from '../../types'

const TABS: { key: 'all' | Sector; label: string }[] = [
  { key: 'all', label: 'All Stories' },
  { key: 'health', label: 'Health' },
  { key: 'housing', label: 'Housing' },
  { key: 'infrastructure', label: 'Infrastructure' },
  { key: 'culture', label: 'Culture' },
  { key: 'education', label: 'Education' },
  { key: 'nutrition', label: 'Nutrition' },
  { key: 'history', label: 'History' },
  { key: 'research', label: 'Research' },
  { key: 'architecture', label: 'Architecture' },
  { key: 'ecology', label: 'Ecology' },
  { key: 'other', label: 'Other' },
]

interface Props {
  active: 'all' | Sector
  counts?: StoryCounts
  onChange: (tab: 'all' | Sector) => void
}

export function CategoryTabs({ active, counts, onChange }: Props) {
  return (
    <div className={styles.wrap}>
      <div className={styles.track}>
        {TABS.map(tab => (
          <button
            key={tab.key}
            className={`${styles.tab} ${active === tab.key ? styles.active : ''}`}
            onClick={() => onChange(tab.key)}
          >
            {tab.label}
            {counts && counts[tab.key] != null && (
              <span className={styles.count}>{counts[tab.key]}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
