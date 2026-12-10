-- An igloo is now built freely, block by block: its shape is 'w' and eight base-64 characters a block (iglooBlocks.js),
-- up to 110 blocks. (The old few hex digits still pass, for any saved before.)
alter table public.homes drop constraint if exists homes_shape_check;
alter table public.homes add constraint homes_shape_check check (shape ~ '^([0-9a-f]{1,32}|w[A-Za-z0-9_-]{0,880})$');
