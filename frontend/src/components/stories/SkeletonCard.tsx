import styles from './SkeletonCard.module.css'

interface Props {
  height?: number
}

export function SkeletonCard({ height = 240 }: Props) {
  return (
    <div className={styles.card} style={{ marginBottom: 20 }}>
      <div className={styles.image} style={{ height }} />
      <div className={styles.body}>
        <div className={styles.row}>
          <div className={`${styles.skel} ${styles.avatar}`} />
          <div className={`${styles.skel} ${styles.author}`} />
        </div>
        <div className={`${styles.skel} ${styles.title}`} />
        <div className={`${styles.skel} ${styles.titleShort}`} />
        <div className={`${styles.skel} ${styles.desc}`} />
        <div className={`${styles.skel} ${styles.descShort}`} />
        <div className={styles.stats}>
          <div className={`${styles.skel} ${styles.stat}`} />
          <div className={`${styles.skel} ${styles.stat}`} />
          <div className={`${styles.skel} ${styles.stat}`} />
        </div>
      </div>
    </div>
  )
}
