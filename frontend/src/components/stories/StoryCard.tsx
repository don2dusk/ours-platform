import { Link } from 'react-router-dom'
import { Eye, MessageCircle, Heart, BadgeCheck } from 'lucide-react'
import type { Story } from '../../types'
import styles from './StoryCard.module.css'

interface Props {
  story: Story
}

const SECTOR_LABELS: Record<string, string> = {
  health: 'Health', housing: 'Housing', infrastructure: 'Infrastructure',
  culture: 'Culture', education: 'Education', nutrition: 'Nutrition',
  history: 'History', research: 'Research', architecture: 'Architecture',
  ecology: 'Ecology', other: 'Other',
}

export function StoryCard({ story }: Props) {
  const initials = story.contributor?.user.fullName
    ?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'

  const isVerified = story.status === 'archived'

  return (
    <Link to={`/stories/${story.id}`} className={styles.card}>
      <div className={styles.imageWrap}>
        {story.featuredImageUrl ? (
          <img src={story.featuredImageUrl} alt={story.title ?? ''} className={styles.image} loading="lazy" />
        ) : (
          <div className={styles.imagePlaceholder} />
        )}
        {story.sector && (
          <span className={`${styles.sectorPill} ${styles[`sector_${story.sector}`]}`}>
            {SECTOR_LABELS[story.sector]}
          </span>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.meta}>
          <div className={styles.avatar}>{initials}</div>
          <span className={styles.authorName}>{story.contributor?.user.fullName}</span>
          {isVerified && (
            <span className={styles.verified}>
              <BadgeCheck size={13} />
              Archived
            </span>
          )}
        </div>

        <h3 className={styles.title}>{story.title ?? 'Untitled Story'}</h3>

        {story.culturalPrinciple && (
          <p className={styles.description}>{story.culturalPrinciple}</p>
        )}

        <div className={styles.stats}>
          <span className={styles.stat}>
            <Eye size={12} />
            {story.views ?? 0}
          </span>
          <span className={styles.stat}>
            <MessageCircle size={12} />
            {story.commentsCount ?? 0}
          </span>
          <span className={styles.stat}>
            <Heart size={12} />
            {story.likes ?? 0}
          </span>
        </div>
      </div>
    </Link>
  )
}
