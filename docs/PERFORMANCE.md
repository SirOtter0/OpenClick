# Performance on the local lab

A rate is a request. The browser decides when it can run a task and the page decides what to do with an event. OpenClick skips overdue slots. The measurements below are observations on one Linux host, with a controlled page and ordinary browser protections.

## Results at a glance

Through 100 CPS the largest absolute relative error of the visible-tab medians was 0.102%. At 1,000 CPS the medians were 584.666 in Chromium and 746.709 in Firefox. There is no commercial speed cap. The 1 ms setting cannot guarantee 1,000 received actions per second.

| Requested CPS | Chromium CPS | Error % |  CPU % | Firefox CPS | Error % |  CPU % |
| ------------: | -----------: | ------: | -----: | ----------: | ------: | -----: |
|             1 |        1.000 |  -0.021 |  3.363 |       1.000 |   0.020 |  4.353 |
|            10 |       10.002 |   0.020 |  5.735 |      10.004 |   0.040 |  9.293 |
|            50 |       49.979 |  -0.041 | 10.282 |      50.010 |   0.020 |  9.889 |
|           100 |       99.898 |  -0.102 |  9.493 |     100.020 |   0.020 | 10.280 |
|           250 |      198.872 | -20.451 | 12.459 |     248.821 |  -0.472 | 14.434 |
|           500 |      346.745 | -30.651 | 14.633 |     486.040 |  -2.792 | 19.974 |
|          1000 |      584.666 | -41.533 | 14.629 |     746.709 | -25.329 | 26.102 |

These are medians of five runs per cell. The tests use the same rate order in each browser. Individual runs, tail latencies and whole-process-tree memory appear in the [full tables](evidence/tables.md). The largest measured Escape-to-removal interval in this visible matrix was 0.8 ms in Chromium and 2 ms in Firefox. These figures start when the key event reaches the page.

## Scenario medians

All scenarios below request 100 CPS except track, which requests 200. Each row represents three trials per browser.

| Scenario | Chromium CPS | Error % |  CPU % | Firefox CPS | Error % |  CPU % |
| -------: | -----------: | ------: | -----: | ----------: | ------: | -----: |
|    popup |      100.015 |   0.015 | 14.968 |      99.975 |  -0.025 | 18.217 |
|  dynamic |       99.762 |  -0.238 | 11.474 |      99.826 |  -0.174 | 16.966 |
|     load |       93.421 |  -6.579 | 33.143 |      99.629 |  -0.371 | 23.939 |
|    right |       99.059 |  -0.941 | 11.723 |     100.025 |   0.025 | 14.469 |
|   middle |       99.738 |  -0.262 | 11.720 |     100.074 |   0.074 | 12.187 |
|   double |       99.325 |  -0.675 | 11.968 |      99.553 |  -0.447 | 12.977 |
|    multi |       98.694 |  -1.306 | 15.967 |      99.214 |  -0.786 | 15.954 |
|    track |      188.349 |  -5.826 | 11.235 |     198.183 |  -0.909 | 13.925 |

With the load fixture, median CPU use reached 33.143% of one core in Chromium and 23.939% in Firefox. The 2,000-step imported track completed at least one full alternating cycle in each of six runs. No session resumed simply because the tab became visible. The longest observed Escape-to-removal interval across these scenarios was 2 ms. One occurrence was in Firefox during track trial 3.

## Five minutes at 250 requested CPS

| Browser  | Actions | Received CPS | p95 gap ms |  CPU % | RSS start MiB | RSS end MiB | RSS peak MiB | Esc ms |
| -------- | ------: | -----------: | ---------: | -----: | ------------: | ----------: | -----------: | -----: |
| Chromium |  59,534 |      198.413 |     12.100 | 11.036 |     1,408.852 |   1,083.625 |    1,459.129 |  2.200 |
| Firefox  |  74,347 |      247.784 |      5.000 | 15.456 |     1,080.754 |   1,076.453 |    1,107.223 |  0.000 |

The first and fifth minute rates were 196.507 and 199.524 in Chromium and 247.762 and 247.737 in Firefox. The longest gaps were 59.5 and 75 ms respectively. Both sessions reached five minutes and stopped on Escape without a subsequent action. The receiver measured 242,312 logical actions across all 120 installed-extension trials. The 72 standalone timer trials, six idle measurements and six hidden-tab checks are separate.

The change in aggregate browser RSS from the first to the final sample was -325.227 MiB in Chromium and -4.301 MiB in Firefox. These short observations include changes to the browser process tree and the lab's own growing timestamps. They neither isolate memory attributable to OpenClick nor exclude a slower leak. The [minute-level tables](evidence/tables.md) preserve the variation within each run.

## Conditions

| Item             | Measurement setup                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release binaries | 1.0.0 from [f9b7a7b](https://github.com/SirOtter0/OpenClick/commit/f9b7a7bf903fb31708921ed95c8a93f3b921f95a). Package hashes in each evidence file.                                                     |
| Host             | Debian 13 x86-64, Linux 6.18.64, AMD EPYC 9V74, three logical CPUs exposed, quota 200,000 µs per 100,000 µs period (two CPU equivalents), 8 GiB cgroup memory                                           |
| Chromium         | Chrome for Testing 160.0.8195.19 through direct CDP, unpacked MV3 build, 1380 × 777 CSS px, device scale 1                                                                                              |
| Firefox          | Stock Firefox 162.0.1 through WebDriver BiDi, temporary unsigned XPI, 1278 × 788 CSS px, device scale 1                                                                                                 |
| Test host        | Node.js 24.22.3, Xvfb 1420 × 970 × 24, xdotool keyboard and pointer input, disposable English browser profiles, loopback HTTP                                                                           |
| Scheduling       | Foreground by default, page marker enabled, native throttling, no timer flags, no forced browser focus, no page listener outside the local fixture. Both browsers exposed postTask.                     |
| Sampling         | One browser at a time. The lab records performance.now() timestamps on the receiving page. Browser and test driver processes share a machine. Other host activity and virtualization can affect timing. |

## Full-path method

The browser opens the real popup and the test selects A using the browser command and a physical-input path on the virtual display. The harness changes the rate in the popup. Each run resets the page counters, issues the start command, waits for the first received event and samples browser resources for the nominal test period. Browser input, first-event detection and final stop add some time beyond the nominal period. The precise first-to-last span is recorded for every run. Only the popup-open trial discards opening and closing overhead from the rate sample.

- **Visible matrix.** Five repetitions for each of 1, 10, 50, 100, 250, 500 and 1,000 CPS, with the popup closed. The nominal window is 10.1 seconds at 1 CPS and 5.05 seconds otherwise. Before choosing a target there are three four-second idle resource samples per browser.
- **Scenarios.** Three four-second windows per case at 100 CPS. Keep the action popup open, move a pad and replace a small DOM subtree every 125 ms, run 120,000 sine operations every 25 ms, use right, middle or double actions, then alternate a document point and an HTML element. These are separate trials. The synthetic workload models some contention and does not represent every application.
- **Long sequence.** Import a real JSON file with 2,000 alternating click steps through the file chooser. Request 200 CPS for 14.5 seconds, three times. Check every observed A/B position in the stored order and require at least one full cycle each time.
- **Visibility.** In three separate 100 CPS runs per browser, switch to another tab for four seconds and then return for one second. The before, hidden and returned counts matched in every trial. No action arrived while hidden. Explicit resume is tested independently in the lifecycle suite.
- **Sustained.** One uninterrupted five-minute sample at 250 requested CPS per browser. The long duration is for spotting drift and interruptions. It does not establish a bound on long-term memory use.

## Definitions

- The lab counts received, untrusted click or auxclick events. For a double action it uses the first click in each pair and verifies the dblclick count. For right clicks it verifies the additional contextmenu count. Trusted selection and recording interactions are excluded. This confirms reception by the fixture only.
- **Effective CPS** is `1000 × (n − 1) / (last − first)`, with times in milliseconds. **Signed error** is `100 × (observed / requested − 1)`. The reader uses full samples. Displayed rounded CPS can hide small nonzero errors.
- Each interval distribution includes the population standard deviation, mean absolute error from the requested interval, nearest-rank p05, p50, p95 and p99, maximum gap and count of zero differences at browser clock resolution. Reported medians summarize runs. Intervals are not pooled across repetitions. The popup's live scheduling-delay statistic is computed at dispatch against the intended deadline. These tables measure intervals at the receiver.
- **Stop latency** is the interval from trusted Escape keydown reaching the page's window listener to the MutationObserver detecting removal of the controls. It excludes OS input delivery, waits before that listener and shortcut routing. Zero is possible at the clock's resolution. The harness checks the final received timestamp against Escape, waits for removal and asserts the count stays stable for at least 160 ms.
- **CPU** comes from deltas in Linux process CPU ticks divided by elapsed sample time. 100% is one logical core. **RSS** sums the current browser process and descendants at the start, every second and at the end. Shared pages may count more than once. Sampling may miss short-lived processes and peaks. These are whole-browser measurements including the page, graphics, listeners and growing timestamp arrays. They cannot isolate extension memory. Process creation and termination can cause discontinuities.

## Scheduler choice

The separate primitive experiment ran each strategy for at least 2.2 seconds, three times per frequency and browser, at commit 9f35876 on 18 December. These tests called the timers directly on the lab thread, without resolving a target or dispatching a click. The same browser versions and quota were used. The network and scheduling protections were left on.

| Requested Hz | Chromium timeout | Chromium interval | Chromium task | Firefox timeout | Firefox interval | Firefox task |
| -----------: | ---------------: | ----------------: | ------------: | --------------: | ---------------: | -----------: |
|          100 |           98.178 |           100.000 |        80.091 |          97.995 |           98.540 |       97.539 |
|          250 |          241.840 |           250.000 |       197.623 |         240.328 |          240.000 |      238.399 |
|          500 |          243.504 |           251.137 |       335.229 |         241.128 |          243.071 |      464.302 |
|        1,000 |          243.526 |           251.704 |       631.622 |         241.364 |          242.273 |      864.939 |

Nested timers levelled off around 240–252 Hz at short intervals. Ordinary timers performed well at longer delays. A fixed interval cannot directly model a changing sequence of waits and overrides. The [clock](../src/core/clock.ts) therefore arms a single cancellable task. For a delay of at least four milliseconds it uses setTimeout. Below that threshold it prefers scheduler.postTask with a delay, with setTimeout as the fallback. It rechecks monotonic deadlines, rounds positive remaining delays to at least 1 ms, corrects small deviations and skips missed beats. The browser may still delay work. The scheduler does not spin, raise priority or synthesize catch-up bursts.

## Reproduce and inspect

The [complete tables and raw evidence](evidence/tables.md) include CPU, RSS, gaps, signed errors, counts, stop latency, idle measurements, tab checks and minute-level behavior. Each JSON file contains conditions, timings and per-process-tree samples. Each matching gzipped JSON stores measured timestamp offsets relative to the first action in integer microseconds. The archived time precision cannot exceed the underlying browser clock.

After a locked install and both production builds, follow [the browser setup](../CONTRIBUTING.md#installed-browser-tests-on-linux). Run each suite separately in a quiet environment.

```sh
pnpm test:browser benchmark both timers
pnpm test:browser benchmark both scenarios
pnpm test:browser benchmark both matrix
pnpm test:browser benchmark both soak
```

New runs write under ignored `artifacts/bench/`. The independent reader checks the versioned evidence under `docs/evidence/`. Run `node docs/tools/performance.mjs` to print its tables. With a matching 1.0.0 build, run `node docs/tools/performance.mjs --verify-build` to compare each installed-series package hash against dist as well. The original timer experiment used a different development build and is labeled separately.
