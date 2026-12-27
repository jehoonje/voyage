# 데이터베이스

`migrations/`의 파일을 이름순(`LC_ALL=C ls`)으로 모두 실행하면 빈 Supabase 프로젝트에서 운영 DB와 같은 구조가 만들어집니다.
2026년 12월 27일에 `20261227_region_firsts_places.sql`까지 실행한 결과를 운영 DB와 비교해 컬럼·제약·인덱스·정책·트리거·함수·권한이
모두 같은 것을 확인했습니다.

- `20261126_base.sql`은 **새 DB에만** 실행합니다. 운영 DB에는 이미 있는 내용입니다.
- 운영 DB의 적용 이력(`supabase_migrations`)은 이 폴더의 파일 이름과 다릅니다. 그래서 `supabase db push`는 쓰지 않고, 새 파일을 하나씩
  직접 적용합니다.
- 금칙어를 고칠 때는 `src/clean.js`와 새 마이그레이션의 `text_is_clean`을 함께 고칩니다. `node tools/clean-test.mjs`가 둘이 같은지 봅니다.
