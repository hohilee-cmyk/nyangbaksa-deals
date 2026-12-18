/* 냥박사 오늘의 특가 공용 설정 — 방문·클릭 집계(analytics.js)
   ─────────────────────────────────────────────────────────────────────────────
   온핏과 같은 Supabase 프로젝트를 쓰고, 표의 site 칸으로 'nyangbaksa' 로 구분한다.
   Supabase 프로젝트를 만든 뒤 아래 두 값을 채워 넣으면 특가 페이지 하단의
   "전체 방문자 수 · 카드별 클릭 수" 표시가 자동으로 켜집니다.
     1) supabaseUrl    : 예) 'https://abcdefghijkl.supabase.co'
     2) supabaseAnonKey: Settings → API 의 anon public key
   비어 있으면 기록은 이 브라우저(localStorage)에만 쌓이고, 하단 통계는 표시하지 않습니다.
   ※ service_role 키(비밀 키)는 절대 여기에 넣지 마세요.
   ───────────────────────────────────────────────────────────────────────────── */
window.ONFIT_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: ''
};
