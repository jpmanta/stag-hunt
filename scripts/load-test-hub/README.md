# Hub load test

Opens many WebSockets at once against the real `src/hub.js`, running locally (no login, no database, never production).

```
cd scripts/load-test-hub
npx wrangler dev --port 8702          # in one terminal
npm i ws && node load.mjs 8702 1000   # in another: port, number of people
```

It reports: time to connect everyone, presence messages sent during the join burst, time for one broadcast to reach everyone, time for everyone's ping to come back, and presence messages when half leave at once.
