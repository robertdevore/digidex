# Performance measurements

Measured on the actual development Mac: Intel Core i7-9750H, 16 GB RAM, macOS 26.6.2, Rust 1.96.0, release builds. These are measured observations, not guarantees. Some database runs overlapped native compilation and suffered resource contention; compare raw receipts and scope before comparing runs.

## Reproduction

```sh
cargo build --release -p digidex-core --example benchmark
target/release/examples/benchmark /tmp/digidex-bench-one 1
target/release/examples/benchmark /tmp/digidex-bench-two 2
python3 scripts/acceptance-cli.py target/release/digidex
python3 scripts/benchmark-desktop.py
```

Benchmark profiles must not already exist. The desktop script uses the installed application with a fresh isolated profile and a system-only PATH, waits for the real React-to-Rust readiness receipt, measures six launches, and terminates only its own processes. It does not automate the UI or prove usability. The first launch is not a cold-cache measurement. Main-process RSS excludes WebKit helper processes. Short CPU samples do not establish a steady-state idle measurement.

## Dataset

Scale 1 contains 1,000 people, 1,000 organizations, 5,000 products, 100,000 evidence records, 10,000 conversations, 5,000 tasks, 5,000 opportunities and 25,000 relationships: 127,000 records total. Scale 2 doubles every category to 254,000 records and 50,000 relationships. These are synthetic isolated fixtures, never user records. Both runs import through the domain layer, verify backups, restore into clean profiles, and run integrity checks.

## Database measurements

The SQLite 3.54.1 measurements below include the indexed graph traversal and predate the restore change that clears stored API credentials. The baseline graph timings come from runs before graph-index optimization and the SQLite upgrade. The reproduction commands above generate fresh benchmark receipts.

The baseline graph operation took 360.67 ms at scale 1 and 706.54 ms at scale 2. Replacing the optional-parameter OR scan with indexed neighborhood queries reduced repeated graph medians to 6.88 ms and 7.49 ms respectively. The final complete-run measurements include the current indexed implementation and derive edges from explicit dossier references.

| Measurement | 127,000 records | 254,000 records |
|---|---:|---:|
| Import | 110.100 s | 157.430 s |
| Search median | 0.705 ms | 0.359 ms |
| Search p95 | 2.548 ms | 1.257 ms |
| Dossier median | 0.046 ms | 0.023 ms |
| First graph query | 14.459 ms | 148.105 ms |
| Backup | 5.933 s | 11.788 s |
| Clean restore | 10.631 s | 11.865 s |
| Database backup size | 121.066 MiB | 242.812 MiB |

Both final full runs passed backup/restore integrity. The first 2× graph query (148 ms) was slower than repeated-query medians; these full runs overlapped native compilation. Search and dossier figures measure native database calls; they do not include WebKit layout or interaction latency. Graph query latency is not rendering FPS.

## Targets and limitations

- Indexed search and dossier database operations are compared against 100 ms.
- Native CLI process startup plus `status` is compared against 150 ms.
- Installed process launch to first React effect is compared against 2 seconds; individual launches over budget must be reported even if the median passes.
- Graph frame cadence was sampled as described below; input-to-paint latency, total application/helper memory and genuine cold-cache startup remain unmeasured. No 60 FPS or total-memory claim is made.
- Apple Silicon artifacts are cross-built; performance on ARM hardware is not measured.
- Low disk space caused an initial benchmark failure before successful reruns. Only generated Digidex build/benchmark artifacts were cleaned. Failure is not counted as a passing measurement.

## Graph frame sampling

The installed app recorded 120 requestAnimationFrame intervals with 42 synthetic nodes and 41 edges: median 17 ms, p95 18 ms, mean 17.083 ms, equivalent mean cadence 58.54 FPS. This sample preceded the final non-overlapping radial layout change and does not measure input-to-paint latency or establish a 60 FPS guarantee. The Mac locked before the final layout screenshot/retest. The rendering fixture is separate from the 254,000-record database benchmark.

## Final installed Intel package

Final source commit a63106e: installed app binary matches the packaged Intel bundle by SHA-256. App size 9.50 MiB; Intel DMG 3.72 MiB. ARM app 8.97 MiB; ARM DMG 3.47 MiB. Both DMGs passed hdiutil verification. Intel is unsigned; ARM is only linker ad-hoc signed, with no Developer ID or notarization.

Six launches of the final installed app with system-only PATH recorded first launch 2,189.51 ms and warm median 1,707.55 ms (warm samples 1,612.72–1,873.49 ms). The five warm samples meet the 2-second target; the first sample exceeds it and is not a true cold-cache test. Main-process RSS samples were 53,992–59,208 KiB, short CPU samples 0.0–0.1%, excluding WebKit helpers. Native CLI status median was 23.60 ms, p95 30.57 ms, below the 150 ms target.
