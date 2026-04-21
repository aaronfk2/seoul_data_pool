import { useEffect, useState } from 'react'
import type {
  AppData,
  DistrictSummary,
  FlowExplainer,
} from './data'
import { loadAppData } from './data'
import { SeoulMap } from './components/SeoulMap'
import { HourlyLineChart } from './components/HourlyLineChart'

type HeroMode = 'day' | 'night'
type DetailMetric = 'hourly_population' | 'hourly_lift' | 'swing'

const numberFormatter = new Intl.NumberFormat('ko-KR')

function formatCompact(value: number) {
  return `${Math.round(value).toLocaleString('ko-KR')}명`
}

function formatRatio(value: number) {
  return `${value.toFixed(2)}배`
}

function sortBy(summary: DistrictSummary[], key: keyof DistrictSummary, limit = 5) {
  return [...summary]
    .sort((left, right) => Number(right[key]) - Number(left[key]))
    .slice(0, limit)
}

function topPurposeLabel(flow: FlowExplainer, period: 'day' | 'night') {
  const list = period === 'day' ? flow.day_purposes : flow.night_purposes
  return list[0]?.label ?? '데이터 없음'
}

function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [heroMode, setHeroMode] = useState<HeroMode>('day')
  const [detailMetric, setDetailMetric] = useState<DetailMetric>('hourly_lift')
  const [selectedHour, setSelectedHour] = useState(22)
  const [selectedDistrictCode, setSelectedDistrictCode] = useState('11680')

  useEffect(() => {
    let active = true

    loadAppData()
      .then((payload) => {
        if (!active) {
          return
        }
        setData(payload)
        if (!payload.summary.find((item) => item.district_code === selectedDistrictCode)) {
          setSelectedDistrictCode(payload.summary[0]?.district_code ?? '')
        }
      })
      .catch((loadError) => {
        if (!active) {
          return
        }
        setError(
          loadError instanceof Error
            ? loadError.message
            : '데이터를 불러오는 중 오류가 발생했습니다.',
        )
      })

    return () => {
      active = false
    }
  }, [selectedDistrictCode])

  if (error) {
    return (
      <main className="app-shell">
        <section className="error-panel">
          <p className="eyebrow">데이터 로딩 오류</p>
          <h1>정적 데이터 자산을 아직 찾지 못했습니다.</h1>
          <p>{error}</p>
          <p>`npm run data:build`를 먼저 실행해 주세요.</p>
        </section>
      </main>
    )
  }

  if (!data) {
    return (
      <main className="app-shell">
        <section className="loading-panel">
          <p className="eyebrow">서울 공개데이터 관찰실</p>
          <h1>낮과 밤의 서울 지도를 불러오는 중입니다.</h1>
        </section>
      </main>
    )
  }

  const dayFocus = data.summary.map((item) => ({
    ...item,
    focus_value: Number((item.day_lift / Math.max(item.night_lift, 0.001)).toFixed(3)),
  }))
  const nightFocus = data.summary.map((item) => ({
    ...item,
    focus_value: Number((item.night_lift / Math.max(item.day_lift, 0.001)).toFixed(3)),
  }))

  const topDay = [...dayFocus].sort(
    (left, right) => right.focus_value - left.focus_value,
  )[0]
  const topNight = [...nightFocus].sort(
    (left, right) => right.focus_value - left.focus_value,
  )[0]
  const positiveSwing = sortBy(data.summary, 'swing', 3)
  const negativeSwing = [...data.summary]
    .sort((left, right) => left.swing - right.swing)
    .slice(0, 3)

  const summaryByCode = Object.fromEntries(
    data.summary.map((item) => [item.district_code, item]),
  )
  const hourlyByCode = Object.fromEntries(
    data.hourly.map((item) => [item.district_code, item]),
  )
  const flowByCode = Object.fromEntries(
    data.flow.map((item) => [item.district_code, item]),
  )

  const selectedSummary = summaryByCode[selectedDistrictCode] ?? data.summary[0]
  const selectedHourly = hourlyByCode[selectedDistrictCode] ?? data.hourly[0]
  const selectedFlow = flowByCode[selectedDistrictCode] ?? data.flow[0]

  const heroValues = Object.fromEntries(
    (heroMode === 'day' ? dayFocus : nightFocus).map((item) => [
      item.district_code,
      item.focus_value,
    ]),
  )
  const dayValues = Object.fromEntries(
    dayFocus.map((item) => [item.district_code, item.focus_value]),
  )
  const nightValues = Object.fromEntries(
    nightFocus.map((item) => [item.district_code, item.focus_value]),
  )
  const detailValues = Object.fromEntries(
    data.hourly.map((item) => {
      const point = item.hourly.find((hourlyPoint) => hourlyPoint.hour === selectedHour)
      const value =
        detailMetric === 'hourly_population'
          ? point?.avg_population ?? 0
          : detailMetric === 'hourly_lift'
            ? point?.lift ?? 0
            : summaryByCode[item.district_code]?.swing ?? 0
      return [item.district_code, value]
    }),
  )

  const selectedHourPoint =
    selectedHourly.hourly.find((item) => item.hour === selectedHour) ??
    selectedHourly.hourly[0]
  const heroLead = heroMode === 'day' ? topDay : topNight

  return (
    <main className="app-shell">
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">서울 공개데이터로 보는 도시의 리듬</p>
          <h1>
            서울은 밤이 되면
            <br />
            중심이 바뀝니다.
          </h1>
          <p className="hero-description">
            2024년 자치구 단위 생활인구를 평일 낮 11시~14시와 밤 20시~23시로
            나눠보면, 절대 규모보다 `낮에 더 강한 구`와 `밤에 더 강한 구`가 더
            분명하게 갈립니다.
          </p>
          <div className="hero-toggle">
            <button
              className={heroMode === 'day' ? 'active' : ''}
              onClick={() => setHeroMode('day')}
            >
              평일 낮 중심
            </button>
            <button
              className={heroMode === 'night' ? 'active' : ''}
              onClick={() => setHeroMode('night')}
            >
              평일 밤 중심
            </button>
          </div>
          <div className="highlight-card">
            <span className="badge">{heroMode === 'day' ? '낮 우세 구' : '밤 우세 구'}</span>
            <strong>{heroLead.name}</strong>
            <p>
              {heroMode === 'day' ? '낮 우세 지수' : '밤 우세 지수'}가{' '}
              {formatRatio(heroLead.focus_value)}까지 올라갑니다.
            </p>
          </div>
        </div>

        <div className="hero-map-panel">
          <SeoulMap
            topology={data.topology}
            values={heroValues}
            selectedDistrictCode={selectedDistrictCode}
            onSelect={setSelectedDistrictCode}
            width={620}
            height={620}
          />
          <div className="legend-row">
            <span>낮은 배율</span>
            <div className="legend-gradient warm" />
            <span>높은 배율</span>
          </div>
          <div className="hero-stat-grid">
            <article>
              <p className="mini-label">낮 우세</p>
              <strong>{topDay.name}</strong>
              <span>{formatRatio(topDay.focus_value)}</span>
            </article>
            <article>
              <p className="mini-label">밤 우세</p>
              <strong>{topNight.name}</strong>
              <span>{formatRatio(topNight.focus_value)}</span>
            </article>
          </div>
        </div>
      </section>

      <section className="story-section">
        <div className="section-header">
          <p className="eyebrow">Section 1</p>
          <h2>낮 지도와 밤 지도는 다른 질문을 던집니다</h2>
          <p>
            낮 지도는 `낮에 상대적으로 더 붐비는 구`, 밤 지도는 `밤에 상대적으로 더 남는 구`
            를 보여줍니다.
          </p>
        </div>
        <div className="dual-map-grid">
          <article className="map-card">
            <header>
              <span className="kicker">평일 낮 11시~14시</span>
              <strong>낮 우세 중심지</strong>
            </header>
            <SeoulMap
              topology={data.topology}
              values={dayValues}
              selectedDistrictCode={selectedDistrictCode}
              onSelect={setSelectedDistrictCode}
              compact
              width={420}
              height={420}
            />
            <ol className="ranking-list">
              {[...dayFocus]
                .sort((left, right) => right.focus_value - left.focus_value)
                .slice(0, 5)
                .map((item, index) => (
                <li key={item.district_code}>
                  <span>
                    {index + 1}. {item.name}
                  </span>
                  <strong>{formatRatio(item.focus_value)}</strong>
                </li>
                ))}
            </ol>
          </article>

          <article className="map-card night">
            <header>
              <span className="kicker">평일 밤 20시~23시</span>
              <strong>밤 우세 중심지</strong>
            </header>
            <SeoulMap
              topology={data.topology}
              values={nightValues}
              selectedDistrictCode={selectedDistrictCode}
              onSelect={setSelectedDistrictCode}
              compact
              width={420}
              height={420}
            />
            <ol className="ranking-list">
              {[...nightFocus]
                .sort((left, right) => right.focus_value - left.focus_value)
                .slice(0, 5)
                .map((item, index) => (
                <li key={item.district_code}>
                  <span>
                    {index + 1}. {item.name}
                  </span>
                  <strong>{formatRatio(item.focus_value)}</strong>
                </li>
                ))}
            </ol>
          </article>
        </div>
      </section>

      <section className="story-section alt-surface">
        <div className="section-header">
          <p className="eyebrow">Section 2</p>
          <h2>낮-밤 스윙으로 보면 구의 성격이 갈립니다</h2>
          <p>
            동일한 자치구라도 낮 생활인구와 밤 생활인구의 차이가 크면 `업무형`,
            반대로 밤이 더 두드러지면 `주거형`으로 읽을 수 있습니다.
          </p>
        </div>

        <div className="type-grid">
          {(['업무형', '주거형', '혼합형'] as const).map((type) => (
            <article key={type} className="type-card">
              <span
                className={`badge ${
                  type === '업무형' ? 'warm' : type === '주거형' ? 'cool' : 'neutral'
                }`}
              >
                {type}
              </span>
              <ul className="pill-list">
                {data.summary
                  .filter((item) => item.center_type === type)
                  .map((item) => (
                    <li key={item.district_code}>{item.name}</li>
                  ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="swing-grid">
          <article className="swing-panel">
            <header>
              <strong>낮으로 기우는 구</strong>
              <span>평일 낮 평균이 밤보다 더 많은 곳</span>
            </header>
            {positiveSwing.map((item) => (
              <div key={item.district_code} className="bar-row">
                <span>{item.name}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill warm"
                    style={{ width: `${Math.min(Math.abs(item.swing) / 1800, 100)}%` }}
                  />
                </div>
                <strong>{formatCompact(item.swing)}</strong>
              </div>
            ))}
          </article>

          <article className="swing-panel">
            <header>
              <strong>밤으로 기우는 구</strong>
              <span>평일 밤 평균이 낮보다 더 많은 곳</span>
            </header>
            {negativeSwing.map((item) => (
              <div key={item.district_code} className="bar-row">
                <span>{item.name}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill cool"
                    style={{ width: `${Math.min(Math.abs(item.swing) / 1800, 100)}%` }}
                  />
                </div>
                <strong>{formatCompact(Math.abs(item.swing))}</strong>
              </div>
            ))}
          </article>
        </div>
      </section>

      <section className="story-section">
        <div className="section-header">
          <p className="eyebrow">Section 3</p>
          <h2>시간대 슬라이더로 서울의 리듬을 따라가 보기</h2>
          <p>
            선택한 시각의 생활인구 또는 배율을 지도에 올리고, 오른쪽 패널에서 개별
            자치구의 24시간 곡선을 확인할 수 있습니다.
          </p>
        </div>

        <div className="control-row">
          <label>
            시간대
            <input
              type="range"
              min="0"
              max="23"
              value={selectedHour}
              onChange={(event) => setSelectedHour(Number(event.target.value))}
            />
            <span>{selectedHour}시</span>
          </label>
          <div className="segmented">
            <button
              className={detailMetric === 'hourly_population' ? 'active' : ''}
              onClick={() => setDetailMetric('hourly_population')}
            >
              시간대 인구
            </button>
            <button
              className={detailMetric === 'hourly_lift' ? 'active' : ''}
              onClick={() => setDetailMetric('hourly_lift')}
            >
              거주인구 대비
            </button>
            <button
              className={detailMetric === 'swing' ? 'active' : ''}
              onClick={() => setDetailMetric('swing')}
            >
              낮-밤 차이
            </button>
          </div>
        </div>

        <div className="detail-grid">
          <article className="detail-map-card">
            <SeoulMap
              topology={data.topology}
              values={detailValues}
              selectedDistrictCode={selectedDistrictCode}
              onSelect={setSelectedDistrictCode}
              mode={detailMetric === 'swing' ? 'swing' : 'sequential'}
              width={520}
              height={520}
            />
            <div className="legend-row">
              <span>{detailMetric === 'swing' ? '밤 우세' : '낮음'}</span>
              <div
                className={`legend-gradient ${detailMetric === 'swing' ? 'diverging' : 'warm'}`}
              />
              <span>{detailMetric === 'swing' ? '낮 우세' : '높음'}</span>
            </div>
          </article>

          <article className="detail-panel">
            <div className="detail-head">
              <div>
                <p className="eyebrow">{selectedSummary.center_type}</p>
                <h3>{selectedSummary.name}</h3>
              </div>
              <button className="ghost-chip">{selectedSummary.peak_hour}시 피크</button>
            </div>

            <div className="stat-cards">
              <div>
                <span>거주인구</span>
                <strong>{formatCompact(selectedSummary.resident_population)}</strong>
              </div>
              <div>
                <span>{selectedHour}시 생활인구</span>
                <strong>{formatCompact(selectedHourPoint.avg_population)}</strong>
              </div>
              <div>
                <span>{selectedHour}시 배율</span>
                <strong>{formatRatio(selectedHourPoint.lift)}</strong>
              </div>
            </div>

            <HourlyLineChart hourly={selectedHourly.hourly} selectedHour={selectedHour} />

            <div className="detail-copy">
              <p>
                낮 평균은 <strong>{formatCompact(selectedSummary.weekday_day_avg)}</strong>,
                밤 평균은 <strong>{formatCompact(selectedSummary.weekday_night_avg)}</strong>
                입니다.
              </p>
              <p>
                낮-밤 차이는 <strong>{formatCompact(Math.abs(selectedSummary.swing))}</strong>
                이며, 현재 분류는 <strong>{selectedSummary.center_type}</strong>입니다.
              </p>
            </div>
          </article>
        </div>
      </section>

      <section className="story-section alt-surface">
        <div className="section-header">
          <p className="eyebrow">Section 4</p>
          <h2>왜 사람들이 그 구로 가는가</h2>
          <p>
            이동목적 데이터는 최신 공개 일일 스냅샷을 사용했습니다. 선택한 자치구의 낮
            유입과 밤 유입을 목적별로 나눠보면, 중심지의 이유가 보다 선명해집니다.
          </p>
        </div>

        <div className="flow-card">
          <header>
            <div>
              <p className="eyebrow">이동목적 카드</p>
              <h3>{selectedFlow.name}</h3>
            </div>
            <span className="ghost-chip">스냅샷 {selectedFlow.snapshot_date}</span>
          </header>

          <div className="flow-summary-grid">
            <article>
              <span>낮 유입의 핵심 목적</span>
              <strong>{topPurposeLabel(selectedFlow, 'day')}</strong>
              <p>{numberFormatter.format(selectedFlow.day_total)}건 규모</p>
            </article>
            <article>
              <span>밤 유입의 핵심 목적</span>
              <strong>{topPurposeLabel(selectedFlow, 'night')}</strong>
              <p>{numberFormatter.format(selectedFlow.night_total)}건 규모</p>
            </article>
          </div>

          <div className="flow-breakdown-grid">
            <div>
              <h4>낮 목적 구성</h4>
              {selectedFlow.day_purposes.slice(0, 5).map((item) => (
                <div key={`day-${item.purpose_code}`} className="bar-row">
                  <span>{item.label}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill warm"
                      style={{ width: `${item.share * 100}%` }}
                    />
                  </div>
                  <strong>{Math.round(item.share * 100)}%</strong>
                </div>
              ))}
            </div>

            <div>
              <h4>밤 목적 구성</h4>
              {selectedFlow.night_purposes.slice(0, 5).map((item) => (
                <div key={`night-${item.purpose_code}`} className="bar-row">
                  <span>{item.label}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill cool"
                      style={{ width: `${item.share * 100}%` }}
                    />
                  </div>
                  <strong>{Math.round(item.share * 100)}%</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="story-section source-section">
        <div className="section-header">
          <p className="eyebrow">Section 5</p>
          <h2>방법론, 한계, 출처</h2>
          <p>
            이 페이지는 완벽한 현장 계수표가 아니라, 도시 리듬을 읽는 `좋은 가설 생성기`
            로 설계했습니다.
          </p>
        </div>

        <div className="notes-grid">
          <article className="source-card">
            <h3>방법론</h3>
            <ul className="source-list">
              <li>생활인구는 2024년 자치구 단위 평일 평균으로 집계했습니다.</li>
              <li>낮은 11시~14시, 밤은 20시~23시 평균입니다.</li>
              <li>거주인구 기준선은 서울시 주민등록인구(월별 구별) 2024년 12월 합계를 사용했습니다.</li>
            </ul>
          </article>

          <article className="source-card">
            <h3>한계</h3>
            <ul className="source-list">
              {data.metadata.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </article>

          <article className="source-card">
            <h3>출처</h3>
            <ul className="source-list">
              {data.metadata.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.name}
                  </a>
                  <span>{source.license}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <footer className="page-footer">
          <span>데이터 기준 연도: {data.metadata.year_basis}</span>
          <span>생성 시각: {data.metadata.generated_at}</span>
        </footer>
      </section>
    </main>
  )
}

export default App
