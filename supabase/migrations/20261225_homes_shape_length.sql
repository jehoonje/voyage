-- No home could be saved: Postgres takes no repeat count over 255 in a regular expression, so the shape check
-- ('…{0,1920}', and '…{0,880}' before it) was itself an error (2201B) on every row, a house's plain '0' too.
-- The same rule, with the length counted apart: a few hex digits, or 'w' and up to 240 blocks of eight characters
-- (iglooBlocks.js MAX_BLOCKS). One statement, so the table is never without the check.
alter table public.homes
  drop constraint if exists homes_shape_check,
  add constraint homes_shape_check check (shape ~ '^([0-9a-f]{1,32}|w[A-Za-z0-9_-]*)$' and char_length(shape) <= 1921);
