# Umbra backend handoff

This is the backend guide for the integrated React console. See README for local accounts and Docker instructions. Use Node 22.12+ or 24. Never submit .env.

## Start and reproduce

    npm ci
    npm run train
    npm run build
    npm test
    npm start

In a second terminal run the following commands against the local SQL.js profile.

    npm run smoke
    npm run field
    node scripts/integration.cjs
    node scripts/replay.cjs evidence/meridian.json 4
    node scripts/replay.cjs evidence/meridian.json
    python3 scripts/verify.py evidence/meridian.json
    node scripts/experiment.cjs
    npm run evaluate

For assessment use PostgreSQL. From a clean folder with Docker Compose run the following.

    node scripts/setup.cjs
    docker compose up -d --build --wait
    export BASE_URL=http://127.0.0.1:8080
    node --env-file=.env scripts/integration.cjs
    node --env-file=.env scripts/rehearsal.cjs
    node --env-file=.env scripts/load.cjs > run.json

Generate credentials once. Keep them locally. The setup script refuses to replace .env. Use ops/Umbra.postman_collection.json with local variables. The API accepts POST /login with name and password. Use Authorization Bearer with the resulting token. Tokens expire after 45 minutes.

## Frontend contract

- GET /api/sky returns stations, weather, probabilities, model and candidate predictions in hypothesis order. Null indicates a MISS. Start and end are integer network ms. durationMs keeps precision.
- GET /api/calibration?zone=W or ?station=Gul filters held-out metrics. Empty groups have n=0 and null means.
- GET /api/search?exclude=Bannu and GET /api/score?sites=Bannu,Dadu return planning results. GET /api/compare?extra=1&exclude=Gul&sites=Bannu,Dadu returns original, revised optimum, greedy, threshold, constant and optional manual plan. A null threshold means no deployment. Preview calls use the current catalogue and never write.
- GET /api/night/meridian returns phase, version, frozen world, model, sites, reports, pending, posterior and verdict. Use any valid lowercase campaign slug. Append ?at=4 for history. Append /events for the journal, /review?omit=Gul for leave-one-out, /review?cloud=1 for all clouds or /export?at=4 for a portable publication. Review accepts at too. Use the stored world for old campaigns.
- POST /api/night/meridian accepts the action bodies in data/meridian.json with a unique key and the current version added. The director saves plans, locks and seals. Only observers report. All authenticated roles can read. Preserve the same command across timeouts. A 409 requires rechecking committed state before editing. A 401 requires sign-in. Save a new plan only in Draft.
- Live views poll every four seconds. Pin historical views to a fixed version. Never overwrite a private draft with polling results.

## Science and checks

The supplied synthetic data represents 12 stations over 120 nights. Training uses nights 1–75 in file order, 160 passes and learning rate 0.025. No randomness. Model features and learned weights are in data/model.json. A second model averages usability by cloud quintile of the percentage range. The constant uses the fitting mean. Development nights 76–90 selected logistic regression by Brier score. On 360 held-out records the scores were 0.175637 logistic, 0.190560 table and 0.252400 constant. See evidence/weather.json. Reproducibility tolerance is 1e-10. Weather measurements determine predictions at unfamiliar sites. Invalid or missing weather rejects startup. Zone filtering maps archive IDs to the loaded catalogue. A station contributes just 30 test examples before binning. Do not generalize these synthetic probabilities to real sky conditions.

The optimizer visits sorted subsets once and prunes only when a positive cost exceeds budget or the site limit is reached. Comparing against the global maximum avoids chains of near-ties. Stable sorting resolves cost and size before ASCII order. At 18 stations and 10 disks the synthetic upper case visited 31,179 sets in approximately one second here. This synchronous search can delay other requests on the same replica. The independent bit-mask test checks 20 seeded small instances to 1e-12 with exact site identity.

At 14 credits the best of 996 plans uses Bannu, Chitral, Dadu, Jhelum and Kaghan. Its score is 0.367525. Both the greedy and above-70% policies cost 13 and score 0.240717. They miss H1 versus H3. The constant model swaps Chitral and Kaghan for Gul and Indus. Model scores use different forecasts and cannot directly measure field success. Small calibration changes need not change the winning subset. One extra credit buys no improvement. Removing Bannu brings Gul in, with total score 0.364075 and largest absolute pair change +0.005598 for H6 versus H7.

The six-site experiment lists every feasible plan. Moving only Bannu to zone E raises the best score from 0.301952 to 0.310483 with the same winning pair. A common threshold makes redundant coverage worth only its maximum forecast. Independent thresholds can rescue an otherwise lost observation. Real weather dependence requires measurements.

## Meridian publication

Among seven simulated disks, H4 with centre 0 km and radius 10 km receives 99.8215% posterior support. The radius describes the favored model within this family. It is not a direct measurement of the asteroid. At decision 4 H4 had 60.1428% and the verdict was inconclusive. Corrected intervals in ms are Dadu −1490 to 10, Jhelum −240 to 1240 and Gul −1375 to 1125. Gul revision 2 supersedes CLOUD. The two clear misses constrain the boundary. The full distributions, reading effects, request IDs and operators are in evidence/meridian.json. All CLOUD returns the priors and an inconclusive verdict. Seek a clear reading where the leading disks disagree. Identical predictions leave relative odds at prior odds.

To reproduce a prefix, retain the opening world and model plus ordered commands through the requested version. Replay validates snapshots and stored responses. The Python calculation separately checks every posterior. The database keeps current state for resumption and the journal for audit and retry. Derived results can be recomputed. This release pins inputs on first accepted decision so draft and locked values remain consistent.

## Integrity and operations

The transaction takes a campaign-scoped PostgreSQL advisory lock before lookup, then locks the existing row. The 3 s wait bound prevents indefinite blocking. Distinct hashes proceed independently. Collisions can serialize unrelated names. See scripts/locks.cjs with DATABASE_URL set. One transaction writes state, command and response. The unique command key is scoped to campaign and validated against actor and complete payload. A trigger rejects journal updates and deletions. The composite unique index supports a single index scan in evidence/query.txt over 100,000 synthetic rows. Each insert also maintains the indexes and stores an entire snapshot and response. This trades space for simple replay.

Fresh PostgreSQL volumes apply schema.sql, 002.sql and 003.sql in sequence. For an existing v2 database back up first and apply 003.sql with psql -v ON_ERROR_STOP=1. This was checked with 420 decisions before and after. Legacy starter rows lack frozen inputs. Preserve the original data separately and use a fresh database for this release. SQL alterations alone cannot recover missing original calibration.

    docker compose exec -T db pg_dump -U sky --no-owner sky > backup.sql
    docker exec -i umbra-restore psql -U sky -v ON_ERROR_STOP=1 < backup.sql
    docker exec umbra-restore psql -U sky -Atc "select json_agg(d order by version) from (select campaign,version,key,actor,command::json,snapshot::json,response::json from decision where campaign='meridian') d" > restored.json
    node scripts/replay.cjs restored.json

Use an empty isolated PostgreSQL 17 instance named umbra-restore with user and database sky for the restore step. The independent instance produced the same replay output in evidence/restored.json. Keep backups private.

Redis keys use umbra:v2:campaign:version with 20 s TTL. Reads check the authoritative version in PostgreSQL first. New commits select a new key immediately. A warm hit avoids recalculation but still requires the database. Cache measurement showed a hit but no latency improvement in that sample. The offline rehearsal sealed successfully with Redis stopped. Database errors fail reads and health checks. Trace X-Request-Id in JSON logs and journal requestId. X-Node identifies the replica.

## Load and incident record

Two local Node 24 processes used PostgreSQL 17 and Redis 7 containers. Local NGINX used the supplied upstream policy with loopback addresses. The host CPU is recorded in the raw JSON. No full Compose image run was established. Each run warmed 100 reads then used 20 clients for 900 reads and 100 independent plan writes in deterministic order. Timings include response parsing. The first healthy run reached 78 operations/s, p95 reads 570 ms and zero errors. A recovery run reached 96 operations/s, p95 reads 416 ms and zero errors. The 500 ms target was inconsistent. Concurrent container work and CPU contention are possible contributors. No resource trace isolates the cause.

During the interrupted run west stopped about three seconds after starting the client. The restart was initiated 11 seconds later. Both nodes subsequently answered health requests. Four POST responses failed and their keys were missing. Retrying the exact commands restored one entry per key. See evidence/interrupted.json, outage.txt and recovery.txt. To repeat, stop one API during the workload, restart it, check X-Node and run node scripts/recover.cjs run.json against the same database. Use the same BASE_URL and credentials. The client records completed responses by replica. Dropped requests may have no node header.

The alert definitions cover fewer than two healthy replicas for 10 s and p95 above 500 ms for one minute over a two-minute window. Check scrape targets and database health, then restore the replica. For latency check locks and cache availability. Confirm two targets and sustained p95 recovery. An additional isolated run verified Grafana and triggered ReplicaLost. The alert cleared after restart. See evidence/alert.json, alert-recovered.json and grafana.png.

## Integrated verification

GET /api/night/:id/plans and /score use the campaign snapshot. The former accepts the same settings as /api/compare. The latter accepts sites. Run python tests/browser.py with Playwright and Chromium installed. It uses BASE_URL, DIRECTOR_PASSWORD, OBSERVER_PASSWORD and ANALYST_PASSWORD if provided. Use local defaults only for SQL.js. It creates an isolated campaign and saves screenshots. Tests cover the three roles in separate sessions, including a 390 px observer and a 1366 px director switching to mobile. See SUBMISSION.md for outstanding work.
