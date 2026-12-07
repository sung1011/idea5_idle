import { restingWorkers } from './assign'
import { isWorkerMobilizing } from './mobilizeQuery'
import type { Save } from './types'
import { isFullWorkshopHp } from './workshopHp'

/** 底栏营地圆钮。堵优先于可派；两边都没有才是安静木色。 */
export type CampDockTone = 'blocked' | 'ready' | 'quiet'

/**
 * 营地里满血、可立即派出的人。
 * 回血（hp 未到上限）、有劳损、待出战、战斗、夺宝、割草、困兽都不算。
 */
export function dispatchableCampWorkers(save: Save) {
  return restingWorkers(save).filter(
    (worker) => !isWorkerMobilizing(save, worker.id) && isFullWorkshopHp(worker),
  )
}

export function campDockCount(save: Save): number {
  return dispatchableCampWorkers(save).length
}

/** 营地无任何满血可派苦工、且有残血/劳损苦工在恢复时才算堵。只要有人满血可派就不堵。 */
export function campQueueBlocked(save: Save): boolean {
  const pool = restingWorkers(save).filter((w) => !isWorkerMobilizing(save, w.id))
  if (!pool.length) return false
  return !pool.some((w) => isFullWorkshopHp(w))
}

export function campDockTone(save: Save): CampDockTone {
  if (campDockCount(save) > 0) return 'ready'
  if (campQueueBlocked(save)) return 'blocked'
  return 'quiet'
}
