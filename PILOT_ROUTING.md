# Aarohi: admission-first school reception
- 14-day pilot: new admissions only for lead conversion. Existing parents can receive approved generic facts; private records and complaints require human help. Other callers route to department metadata.
- Unknown intents stay unclassified; no fake leads, visits, transfers, notifications or recovered missed calls. No real contact data, backend writes or paid services in preflight.
- Existing fictional-school recordings are reused. New general greeting and department-specific recordings still require generation; existing counselor fallback is not a transfer. Safe deployment remains LIVE_ENABLED=false.
- KPI aggregation is tested locally with unique call ID, confirmed tour receipt and actual missed-call recovery outcomes; not connected to Phase 1.
- Run python -m unittest test_reception for synthetic routing tests.
