-- The word check reads word by word now (the same as src/clean.js, which says how): spaces used to be taken out first, so
-- 모자 위에, 의자 위, 다시 발견, 아저씨 발자국, 유리병 신기해 and wash it were all turned down as rude, and so was grape.
-- Letters standing one by one are still put together (ㅅ ㅂ, f u c k), and so is a word with punctuation or digits in it.
-- Every check that uses it stays as it is; nothing already kept is looked at again.
create or replace function public.text_is_clean(t text)
returns boolean language sql immutable set search_path = '' as $$
  select t is null or regexp_replace(
      btrim(regexp_replace(regexp_replace(s, '[[:punct:]0-9]', '', 'g'), '[[:space:]]+', ' ', 'g')) || ' ' ||
      regexp_replace(btrim(regexp_replace(s, '[[:space:][:punct:]0-9]+', ' ', 'g')), '(?<![^ ])([^ ]) (?=[^ ]( |$))', '\1', 'g'),
      '(시발[점역]|다시발|(저|가|꽃|홀)씨[발벌]|[리물]병신|[건한]강간|[머언미]니미|졸라[맨매서]|[가-힣]자위|자위[에로의대권]|야동[쪽네굴]|[a-z]rape|rapeseed|dickens|dickinson|scunthorpe|mishit|shitake|fukuoka|fukushima|pussycat|pussywillow)', ' ', 'g')
    !~ '(씨발|씨빨|씨벌|시발|( |^)[씨시] 발(놈|년|새끼)|ㅅㅂ|ㅆㅂ|ㅆㅃ|병신|븅신|빙신|ㅂㅅ|좆|좃|존나|졸라|ㅈㄴ|개새끼|개새기|개색기|개색끼|개쌔끼|니미|느금|니애미|느개비|엠창|섹스|자위|강간|창녀|야동|fuck|fu ck|f uck|fuk|shit|bitch|cunt|nigger|nigga|faggot|whore|slut|asshole|dick|pussy|porn|rape)'
  from (select regexp_replace(lower(t), '[''’]', ' ', 'g') as s) q;
$$;
