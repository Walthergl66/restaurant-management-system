'use client'

import Logo from '@/shared/ui/Logo'
import styles from './SessionLoading.module.css'

export default function SessionLoading() {
  return (
    <div className={styles.screen}>
      <div className={styles.content} role="status" aria-live="polite" aria-label="Comprobando tu sesión">
        <Logo size={118} />

        <div className={styles.burger} aria-hidden="true">
          <span className={`${styles.steam} ${styles.steamOne}`} />
          <span className={`${styles.steam} ${styles.steamTwo}`} />
          <span className={`${styles.steam} ${styles.steamThree}`} />
          <span className={`${styles.layer} ${styles.topBun}`}>
            <i className={styles.sesameOne} />
            <i className={styles.sesameTwo} />
            <i className={styles.sesameThree} />
          </span>
          <span className={`${styles.layer} ${styles.lettuce}`} />
          <span className={`${styles.layer} ${styles.cheese}`} />
          <span className={`${styles.layer} ${styles.patty}`} />
          <span className={`${styles.layer} ${styles.bottomBun}`} />
        </div>

        <p className={styles.message}>Preparando tu espacio<span className={styles.ellipsis}>…</span></p>
        <span className={styles.track} aria-hidden="true"><span /></span>
      </div>
    </div>
  )
}
