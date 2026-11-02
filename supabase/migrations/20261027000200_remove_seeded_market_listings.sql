-- 20260805000000_market_listings.sql seeded five "active" listings with no
-- seller, invented prices and escrow flags. Every signed-in user saw them as
-- real offers. Real listings always have a seller (the insert policy requires
-- seller_id = auth.uid()), so rows with no seller are exactly the seed.
delete from public.market_listings where seller_id is null;
