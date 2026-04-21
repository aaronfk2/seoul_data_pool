import { line, max, scaleLinear } from 'd3'
import type { HourlyPoint } from '../data'

interface HourlyLineChartProps {
  hourly: HourlyPoint[]
  selectedHour: number
}

export function HourlyLineChart({
  hourly,
  selectedHour,
}: HourlyLineChartProps) {
  const width = 520
  const height = 220
  const paddingX = 18
  const paddingY = 18
  const maxValue = max(hourly, (point) => point.avg_population) ?? 1

  const x = scaleLinear().domain([0, 23]).range([paddingX, width - paddingX])
  const y = scaleLinear().domain([0, maxValue]).range([height - paddingY, paddingY])

  const pathData =
    line<HourlyPoint>()
      .x((point) => x(point.hour))
      .y((point) => y(point.avg_population))(hourly) ?? ''

  const selectedPoint =
    hourly.find((point) => point.hour === selectedHour) ?? hourly[0]

  return (
    <svg
      className="hourly-line-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="24시간 생활인구 추이"
    >
      <path d={pathData} fill="none" stroke="#cb5b32" strokeWidth="4" />
      <line
        x1={x(selectedHour)}
        x2={x(selectedHour)}
        y1={paddingY}
        y2={height - paddingY}
        stroke="rgba(28, 26, 22, 0.18)"
        strokeDasharray="4 6"
      />
      <circle
        cx={x(selectedPoint.hour)}
        cy={y(selectedPoint.avg_population)}
        r="7"
        fill="#201711"
      />
      {hourly.map((point) => (
        <text
          key={point.hour}
          x={x(point.hour)}
          y={height - 2}
          className={point.hour === selectedHour ? 'tick active' : 'tick'}
          textAnchor="middle"
        >
          {point.hour}
        </text>
      ))}
    </svg>
  )
}
