BEGIN;
CREATE TEMP TABLE bench (LIKE decision INCLUDING ALL);
INSERT INTO bench (campaign,version,key,actor,command,snapshot,"at") SELECT 'campaign-'||(n/100),1+n%100,n::text,'director','{}','{}','synthetic' FROM generate_series(0,99999) n;
ANALYZE bench;
EXPLAIN (ANALYZE,BUFFERS) SELECT snapshot FROM bench WHERE campaign='campaign-501' AND version=25;
ROLLBACK;
