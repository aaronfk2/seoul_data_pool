import { geoIdentity, max } from 'd3'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { TopologyData, TopologyFeatureProperties } from '../data'

type MapMode = 'sequential' | 'swing'

interface SeoulMapProps {
  topology: TopologyData
  values: Record<string, number>
  selectedDistrictCode?: string
  onSelect?: (districtCode: string) => void
  mode?: MapMode
  width?: number
  height?: number
  compact?: boolean
}

function clamp(value: number, minValue: number, maxValue: number) {
  return Math.max(minValue, Math.min(maxValue, value))
}

function interpolateHex(start: string, end: string, t: number) {
  const normalized = clamp(t, 0, 1)
  const toRgb = (hex: string) => [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ]

  const [sr, sg, sb] = toRgb(start)
  const [er, eg, eb] = toRgb(end)
  const rgb = [
    Math.round(sr + (er - sr) * normalized),
    Math.round(sg + (eg - sg) * normalized),
    Math.round(sb + (eb - sb) * normalized),
  ]

  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
}

function colorForValue(value: number | undefined, values: number[], mode: MapMode) {
  if (value === undefined || Number.isNaN(value)) {
    return '#d9ddd3'
  }

  if (mode === 'swing') {
    const maxAbs = max(values, (item) => Math.abs(item)) ?? 1
    if (value >= 0) {
      return interpolateHex('#fee7d0', '#d9682c', value / maxAbs)
    }
    return interpolateHex('#d8e7ec', '#1d5a73', Math.abs(value) / maxAbs)
  }

  const maxValue = max(values) ?? 1
  return interpolateHex('#f3efe2', '#c6552d', value / maxValue)
}

export function SeoulMap({
  topology,
  values,
  selectedDistrictCode,
  onSelect,
  mode = 'sequential',
  width = 560,
  height = 560,
  compact = false,
}: SeoulMapProps) {
  const collection = feature(
    topology as never,
    topology.objects.districts as never,
  ) as unknown as GeoJSON.FeatureCollection<
    GeoJSON.Geometry,
    TopologyFeatureProperties
  >

  const projection = geoIdentity()
    .reflectY(true)
    .fitSize([width, height], collection as never)
  const path = geoPath(projection)
  const allValues = Object.values(values)

  return (
    <svg
      className={`seoul-map ${compact ? 'is-compact' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="서울 자치구 지도"
    >
      <g>
        {collection.features.map((featureItem) => {
          const districtCode = featureItem.properties.district_code
          const pathData = path(featureItem) ?? ''
          const value = values[districtCode]
          const isSelected = districtCode === selectedDistrictCode

          return (
            <path
              key={districtCode}
              d={pathData}
              fill={colorForValue(value, allValues, mode)}
              stroke={isSelected ? '#201711' : 'rgba(32, 23, 17, 0.38)'}
              strokeWidth={isSelected ? 3 : 1.15}
              className={onSelect ? 'is-clickable' : ''}
              onClick={() => onSelect?.(districtCode)}
            >
              <title>
                {featureItem.properties.name}
                {value !== undefined ? `: ${value.toLocaleString('ko-KR')}` : ''}
              </title>
            </path>
          )
        })}
      </g>
    </svg>
  )
}
