# 서울의 낮 중심지 vs 밤 중심지

서울 공개데이터를 바탕으로 `서울의 낮 중심지`와 `서울의 밤 중심지`가 어떻게 달라지는지 보여주는 스크롤형 인포그래픽 웹페이지입니다. 프론트엔드는 `Vite + React + TypeScript`, 데이터 파이프라인은 Python 스크립트로 구성했습니다.

## 핵심 구성

- `public/data/district-summary.json`
  - 자치구별 낮/밤 평균 생활인구, 거주인구 대비 배율, 스윙, 유형 분류
- `public/data/hourly-profile.json`
  - 자치구별 24시간 평균 생활인구 프로파일
- `public/data/flow-explainers.json`
  - 자치구별 이동목적 설명 데이터
- `public/data/seoul-districts.topo.json`
  - 서울 25개 자치구 경계 TopoJSON

## 실행

```bash
npm install
npm run data:fetch
npm run data:build
npm run dev
```

배포용 빌드는 아래 순서입니다.

```bash
npm run data:build
npm run build
```

## 데이터 원본

- 서울특별시 `자치구 단위 서울 생활인구(내국인)` 2024 연간 파일
- 서울특별시 `수도권 생활이동 (출발-도착지 기준)` 최신 공개 파일
- 서울특별시 `주민등록인구(월별 구별)` 2024년 12월 스냅샷
- 국가데이터처 `SGIS 행정구역 통계 및 경계` 2025년 기준 경계

상세한 수집 경로와 라이선스 메모는 아래 문서를 참고하시면 됩니다.

- [데이터 원본 체크리스트](./docs/data-source-checklist.md)
- [데이터 라이선스 로그](./docs/data-license-log.md)

## 현재 구현 기준

- `weekday_day_avg`: 평일 11시~14시 평균 생활인구
- `weekday_night_avg`: 평일 20시~23시 평균 생활인구
- `day_lift`, `night_lift`: 자치구 주민등록인구 대비 생활인구 배율
- `center_type`: `day_lift - night_lift` 차이를 기준으로 `업무형 / 주거형 / 혼합형` 분류

이동목적 설명 카드는 공개 파일 접근 제약 때문에 `최신 공개 일일 생활이동 스냅샷`을 사용합니다. 거주 기준선은 `서울시 주민등록인구(월별 구별) 2024년 12월`을 사용합니다.
