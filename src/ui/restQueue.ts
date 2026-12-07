import { restingWorkers } from '../sim/assign'
import { isWorkerMobilizing } from '../sim/mobilizeQuery'
import type { Save, Worker } from '../sim/types'
import { isFullWorkshopHp } from '../sim/workshopHp'

export const REST_HEAD_BADGE = '队首'
export const REST_BLOCK_BADGE = '堵队'
export const REST_RALLY_BADGE = '待出战'

export type RestQueueBadge = typeof REST_HEAD_BADGE | typeof REST_BLOCK_BADGE

export type RestQueueRow = {
  worker: Worker
  id: string
  order: number
  /** 只有第 1 行可派候选有徽章。满血是「队首」，未满血（含劳损）是「堵队」。队首不写数字。 */
  badge: RestQueueBadge | null
  /** 队首堵住时，其后压暗。队首自己与待出战苦工不压。 */
  dim: boolean
  /** 队首为 null。其后是「2」「3」「4」…，跟着休息队列走。 */
  orderMark: string | null
  /** 未满血或仍有劳损（不能派）时序号用灰字。满血可派为 false。 */
  orderMuted: boolean
  /** 是否已被战斗 / 外勤预约为「待出战」。 */
  mobilizing?: boolean
}

/** 弹层标题只写地方名。可派人数在底栏营地圆钮上。 */
export function restZoneTitle(_count: number): string {
  return '营地'
}

/** 队首只留「队首 / 堵队」，不写 1。后面按队列位置写 2、3、4… */
export function restQueueOrderMark(order: number): string | null {
  if (order <= 1) return null
  return String(order)
}

/** 满血可派用白字。未满血或仍有劳损（不能派）用灰字。 */
export function restQueueOrderMuted(worker: Worker): boolean {
  return !isFullWorkshopHp(worker)
}

/**
 * 与 `restingWorkers` 同序。首位满血非待出战者标「队首」（派工自动越过前方残血者）。
 * 仅当全营无任何满血可派苦工时，首位非待出战残血者标「堵队」。
 */
export function restQueueRows(save: Save): RestQueueRow[] {
  const list = restingWorkers(save)
  const readyIdx = list.findIndex((w) => !isWorkerMobilizing(save, w.id) && isFullWorkshopHp(w))
  const firstNonMobIdx = list.findIndex((w) => !isWorkerMobilizing(save, w.id))
  const allBlocked = readyIdx < 0 && firstNonMobIdx >= 0
  let dispatchRank = 0
  return list.map((worker, index) => {
    const mobilizing = isWorkerMobilizing(save, worker.id)
    if (mobilizing) {
      return {
        worker,
        id: worker.id,
        order: index + 1,
        badge: null,
        dim: false,
        orderMark: null,
        orderMuted: restQueueOrderMuted(worker),
        mobilizing: true,
      }
    }
    dispatchRank += 1
    const badge =
      index === readyIdx
        ? REST_HEAD_BADGE
        : allBlocked && index === firstNonMobIdx
          ? REST_BLOCK_BADGE
          : null
    return {
      worker,
      id: worker.id,
      order: dispatchRank,
      badge,
      dim: allBlocked && index > firstNonMobIdx,
      orderMark: restQueueOrderMark(dispatchRank),
      orderMuted: restQueueOrderMuted(worker),
    }
  })
}
