# Blacksmith CLI Fixtures

Sanitized JSON examples of Blacksmith CLI output, used by the unit tests for
the normalizers in `../schemas/`.

These were synthesized from the fields documented at
https://docs.blacksmith.sh/blacksmith-cli/ — when you have the CLI installed
and authenticated, refresh them from real (sanitized) output, e.g.:

```bash
blacksmith jobs list --since 24h --limit 3 --format json > jobs-list.json
blacksmith jobs diagnose rightsize --since 30d --format json > rightsize.json
blacksmith usage --since 30d --format json > usage.json
blacksmith runners catalog --format json > runners-catalog.json
blacksmith jobs aggregate --since 14d --format json > aggregate.json
blacksmith jobs sample --workflow ci.yml --axis duration --format json > sample.json
blacksmith jobs stats <job_id> --format json > stats.json
blacksmith jobs tests <job_id> --format json > tests.json
blacksmith jobs steps <job_id> --format json > steps.json
blacksmith logs search --query 'level:error' --since 24h --format json > logs-search.json
blacksmith logs histogram --query 'level:error' --since 7d --format json > logs-histogram.json
blacksmith usage storage --since 30d --breakdown-by repo --format json > usage-storage.json
blacksmith cache list --repo <owner/repo> --format json > cache-list.json
blacksmith stickydisk list --repo <owner/repo> --format json > stickydisk-list.json
```

The normalizers are intentionally defensive (the CLI auto-updates), so tests
assert on normalized output rather than raw field names.
