export interface DistrictSummary {
  district_code: string
  sgis_code: string
  name: string
  resident_population: number
  weekday_day_avg: number
  weekday_night_avg: number
  day_lift: number
  night_lift: number
  swing: number
  center_type: '업무형' | '주거형' | '혼합형'
  peak_hour: number
  peak_population: number
}

export interface HourlyPoint {
  hour: number
  avg_population: number
  lift: number
}

export interface HourlyProfile {
  district_code: string
  name: string
  resident_population: number
  hourly: HourlyPoint[]
}

export interface PurposeBreakdown {
  purpose_code: number
  label: string
  count: number
  share: number
}

export interface FlowExplainer {
  district_code: string
  name: string
  snapshot_date: string
  day_total: number
  night_total: number
  day_purposes: PurposeBreakdown[]
  night_purposes: PurposeBreakdown[]
}

export interface MetadataSource {
  name: string
  url: string
  license: string
}

export interface Metadata {
  generated_at: string
  year_basis: string
  flow_snapshot_date: string
  notes: string[]
  sources: MetadataSource[]
}

export interface TopologyFeatureProperties {
  district_code: string
  sgis_code: string
  name: string
}

export interface TopologyData {
  type: 'Topology'
  objects: {
    districts: unknown
  }
}

export interface AppData {
  summary: DistrictSummary[]
  hourly: HourlyProfile[]
  flow: FlowExplainer[]
  metadata: Metadata
  topology: TopologyData
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    throw new Error(`${path} 불러오기에 실패했습니다.`)
  }
  return response.json() as Promise<T>
}

export async function loadAppData(): Promise<AppData> {
  const [summary, hourly, flow, metadata, topology] = await Promise.all([
    fetchJson<DistrictSummary[]>('/data/district-summary.json'),
    fetchJson<HourlyProfile[]>('/data/hourly-profile.json'),
    fetchJson<FlowExplainer[]>('/data/flow-explainers.json'),
    fetchJson<Metadata>('/data/metadata.json'),
    fetchJson<TopologyData>('/data/seoul-districts.topo.json'),
  ])

  return { summary, hourly, flow, metadata, topology }
}
