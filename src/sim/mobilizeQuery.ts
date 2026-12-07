import type { MobilizationOrder, MobilizeTarget, Save } from './types'

export function mobilizationsOf(save?: Pick<Save, 'mobilizations'> | null): MobilizationOrder[] {
  if (!save || !Array.isArray(save.mobilizations)) return []
  return save.mobilizations
}

export function mobilizingWorkerIds(save?: Pick<Save, 'mobilizations'> | null): Set<string> {
  const ids = new Set<string>()
  for (const order of mobilizationsOf(save)) {
    for (const id of order.workerIds) ids.add(id)
  }
  return ids
}

export function isWorkerMobilizing(save: Pick<Save, 'mobilizations'> | null | undefined, workerId: string): boolean {
  if (!workerId) return false
  for (const order of mobilizationsOf(save)) {
    if (order.workerIds.includes(workerId)) return true
  }
  return false
}

export function findMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  predicate: (target: MobilizeTarget, order: MobilizationOrder) => boolean,
): MobilizationOrder | null {
  for (const order of mobilizationsOf(save)) {
    if (predicate(order.target, order)) return order
  }
  return null
}

export function bountyMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  encounterId: string,
): MobilizationOrder | null {
  return findMobilization(save, (t) => t.scene === 'bounty' && t.encounterId === encounterId)
}

export function dungeonMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  encounterId: string,
): MobilizationOrder | null {
  return findMobilization(save, (t) => t.scene === 'dungeon' && t.encounterId === encounterId)
}

export function encounterMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  encounterId: string,
): MobilizationOrder | null {
  return findMobilization(
    save,
    (t) => (t.scene === 'bounty' || t.scene === 'dungeon') && t.encounterId === encounterId,
  )
}

export function hasEncounterMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  encounterId: string,
): boolean {
  return encounterMobilization(save, encounterId) != null
}

export function treasureMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  mineId: string,
): MobilizationOrder | null {
  return findMobilization(save, (t) => t.scene === 'treasure' && t.mineId === mineId)
}

export function herbPlotMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
  plotIndex: number,
): MobilizationOrder | null {
  return findMobilization(save, (t) => t.scene === 'herb' && t.plotIndex === plotIndex)
}

export function beastMobilization(
  save: Pick<Save, 'mobilizations'> | null | undefined,
): MobilizationOrder | null {
  return findMobilization(save, (t) => t.scene === 'beast')
}
