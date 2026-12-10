-- Igloos can be three times bigger now (up to 240 blocks, eight characters each: iglooBlocks.js MAX_BLOCKS)
alter table public.homes drop constraint if exists homes_shape_check;
alter table public.homes add constraint homes_shape_check check (shape ~ '^([0-9a-f]{1,32}|w[A-Za-z0-9_-]{0,1920})$');
