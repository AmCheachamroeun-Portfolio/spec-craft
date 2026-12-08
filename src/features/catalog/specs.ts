import type { CatalogItem } from './catalog'

export interface SpecRow {
  /** Translation key suffix: `spec.<key>`. */
  key: string
  value: string
}

const n = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)

const gb = (value: number) => (value >= 1000 ? `${n(value / 1000)} TB` : `${n(value)} GB`)

/** Specification rows shown in the part details panel. Units are SI and shown as published. */
export function specRows(item: CatalogItem): SpecRow[] {
  switch (item.category) {
    case 'cpu':
      return [
        { key: 'socket', value: item.socket },
        { key: 'family', value: item.family },
        { key: 'cores', value: item.coreLayout ? `${item.cores} (${item.coreLayout})` : String(item.cores) },
        { key: 'threads', value: String(item.threads) },
        { key: 'baseClock', value: `${n(item.baseClockGhz)} GHz` },
        { key: 'boostClock', value: `${n(item.boostClockGhz)} GHz` },
        { key: 'tdp', value: `${n(item.tdpW)} W` },
        { key: 'maxPower', value: `${n(item.maxPowerW)} W` },
        { key: 'memoryTypes', value: item.memoryTypes.join(' / ') },
        { key: 'maxMemory', value: gb(item.maxMemoryGB) },
        { key: 'integratedGraphics', value: item.integratedGraphics ? 'yes' : 'no' },
        { key: 'pcie', value: `Gen ${item.pcieGeneration}` },
      ]
    case 'motherboard':
      return [
        { key: 'socket', value: item.socket },
        { key: 'chipset', value: item.chipset },
        { key: 'formFactor', value: item.formFactor },
        { key: 'memoryType', value: `${item.memoryType} · ${item.memorySlots} slots` },
        { key: 'maxMemory', value: gb(item.maxMemoryGB) },
        { key: 'm2Slots', value: String(item.m2Slots) },
        { key: 'sataPorts', value: String(item.sataPorts) },
        { key: 'wifi', value: item.wifi ? 'yes' : 'no' },
      ]
    case 'ram':
      return [
        { key: 'memoryType', value: item.memoryType },
        { key: 'kit', value: `${item.modules} × ${gb(item.capacityPerModuleGB)}` },
        { key: 'capacity', value: gb(item.modules * item.capacityPerModuleGB) },
        { key: 'speed', value: `${n(item.speedMTs)} MT/s` },
        { key: 'latency', value: `CL${n(item.casLatency)}` },
        ...(item.heightMm ? [{ key: 'height', value: `${n(item.heightMm)} mm` }] : []),
        { key: 'rgb', value: item.rgb ? 'yes' : 'no' },
      ]
    case 'storage':
      return [
        { key: 'storageType', value: item.storageType },
        { key: 'formFactor', value: item.formFactor === 'm2-2280' ? 'M.2 2280' : `${item.formFactor}″` },
        { key: 'interface', value: item.interface },
        { key: 'capacity', value: gb(item.capacityGB) },
        ...(item.pcieGeneration ? [{ key: 'pcie', value: `Gen ${item.pcieGeneration}` }] : []),
        ...(item.seqReadMBs ? [{ key: 'seqRead', value: `${n(item.seqReadMBs)} MB/s` }] : []),
        ...(item.seqWriteMBs ? [{ key: 'seqWrite', value: `${n(item.seqWriteMBs)} MB/s` }] : []),
      ]
    case 'gpu':
      return [
        { key: 'chip', value: item.chip },
        { key: 'memory', value: `${n(item.memoryGB)} GB ${item.memoryType}` },
        { key: 'tgp', value: `${n(item.tgpW)} W` },
        { key: 'recommendedPsu', value: `${n(item.recommendedPsuW)} W` },
        { key: 'connectors', value: item.powerConnectors.join(', ') },
        { key: 'length', value: `${n(item.lengthMm)} mm` },
        { key: 'height', value: `${n(item.heightMm)} mm` },
        { key: 'slotWidth', value: `${n(item.slotWidth)} slots` },
        { key: 'dimensionBasis', value: item.dimensionBasis },
      ]
    case 'psu':
      return [
        { key: 'wattage', value: `${n(item.wattage)} W` },
        { key: 'formFactor', value: item.formFactor },
        { key: 'efficiency', value: item.efficiency },
        { key: 'modular', value: item.modular },
        { key: 'native16Pin', value: item.native16Pin ? 'yes' : 'no' },
        ...(item.lengthMm ? [{ key: 'psuLength', value: `${n(item.lengthMm)} mm` }] : []),
      ]
    case 'case':
      return [
        { key: 'formFactors', value: item.formFactors.join(', ') },
        { key: 'psuFormFactors', value: item.psuFormFactors.join(', ') },
        { key: 'dimensions', value: `${n(item.widthMm)} × ${n(item.heightMm)} × ${n(item.depthMm)} mm` },
        { key: 'maxGpuLength', value: `${n(item.maxGpuLengthMm)} mm` },
        { key: 'maxCoolerHeight', value: `${n(item.maxCoolerHeightMm)} mm` },
        ...(item.maxPsuLengthMm ? [{ key: 'maxPsuLength', value: `${n(item.maxPsuLengthMm)} mm` }] : []),
        { key: 'expansionSlots', value: String(item.expansionSlots) },
        { key: 'bays', value: `${item.bays35} × 3.5″ · ${item.bays25} × 2.5″` },
      ]
    case 'cooler':
      return [
        { key: 'coolerType', value: item.coolerType },
        { key: 'sockets', value: item.sockets.join(', ') },
        ...(item.heightMm ? [{ key: 'height', value: `${n(item.heightMm)} mm` }] : []),
        ...(item.radiatorSizeMm ? [{ key: 'radiator', value: `${n(item.radiatorSizeMm)} mm` }] : []),
        ...(item.radiatorThicknessMm ? [{ key: 'radiatorThickness', value: `${n(item.radiatorThicknessMm)} mm` }] : []),
        { key: 'fans', value: `${item.fanCount} × ${n(item.fanSizeMm)} mm` },
        ...(item.ratedTdpW ? [{ key: 'ratedTdp', value: `${n(item.ratedTdpW)} W` }] : []),
        ...(item.ramClearanceMm ? [{ key: 'ramClearance', value: `${n(item.ramClearanceMm)} mm` }] : []),
      ]
    case 'fan':
      return [
        { key: 'size', value: `${item.sizeMm} mm` },
        { key: 'thickness', value: `${n(item.thicknessMm)} mm` },
        { key: 'maxRpm', value: `${n(item.maxRpm)} RPM` },
        { key: 'power', value: `${n(item.powerW)} W` },
        { key: 'rgb', value: item.rgb ? 'yes' : 'no' },
      ]
    case 'accessory':
      return [
        { key: 'accessoryType', value: item.accessoryType },
        { key: 'power', value: `${n(item.powerW)} W` },
      ]
  }
}

/** One-line summary used in pickers and lists. */
export function specSummary(item: CatalogItem): string {
  switch (item.category) {
    case 'cpu':
      return `${item.cores}C/${item.threads}T · ${item.socket} · ${n(item.tdpW)} W`
    case 'motherboard':
      return `${item.socket} · ${item.chipset} · ${item.formFactor} · ${item.memoryType}`
    case 'ram':
      return `${item.modules}×${n(item.capacityPerModuleGB)} GB ${item.memoryType}-${n(item.speedMTs)} CL${n(item.casLatency)}`
    case 'storage':
      return `${gb(item.capacityGB)} · ${item.storageType === 'nvme-ssd' ? 'NVMe' : item.storageType === 'sata-ssd' ? 'SATA SSD' : 'HDD'} · ${item.formFactor === 'm2-2280' ? 'M.2' : `${item.formFactor}″`}`
    case 'gpu':
      return `${n(item.memoryGB)} GB · ${n(item.tgpW)} W · ${n(item.lengthMm)} mm`
    case 'psu':
      return `${n(item.wattage)} W · ${item.efficiency} · ${item.formFactor}`
    case 'case':
      return `${item.formFactors.join('/')} · ${n(item.widthMm)}×${n(item.heightMm)}×${n(item.depthMm)} mm`
    case 'cooler':
      return item.coolerType === 'aio'
        ? `AIO ${n(item.radiatorSizeMm ?? 0)} mm · ${item.fanCount}×${n(item.fanSizeMm)} mm`
        : `Air · ${n(item.heightMm ?? 0)} mm · ${item.fanCount}×${n(item.fanSizeMm)} mm`
    case 'fan':
      return `${item.sizeMm} mm · ${n(item.maxRpm)} RPM${item.rgb ? ' · RGB' : ''}`
    case 'accessory':
      return item.accessoryType === 'pcie-wifi' ? 'PCIe Wi-Fi' : item.accessoryType
  }
}
