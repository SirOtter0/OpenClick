# Performance on the local lab

## 1.1.0 · One fixed point across tabs

The [tab-switch checks](TEST_REPORT.md) requested 10 CPS with **Across tabs** and measured the receiver in the hidden document. In a 42-second window Firefox 162.0.1 and Chrome for Testing 160.0.8195.19 each delivered 42 actions to the original point. Neither delivered an action to the second tab. A separate [six-minute Firefox sample](evidence/1.1.0/soak-firefox.txt) recorded 351 hidden actions and 0.976 CPS between the first and last. The browser may throttle more aggressively, freeze or discard an inactive document. OpenClick skips overdue actions and leaves browser scheduling policies intact.

A [shorter Firefox check](evidence/1.1.0/window-firefox.txt) kept the source visible while changing tabs in a separate window. The same 10 CPS request yielded 10.000 CPS between the first and last of 123 sampled actions. These two observations illustrate the importance of page visibility. They are separate tests of different lengths.

## 1.0.0 · Archived timing study

The results below describe the original build and its ordinary pause-on-hide behavior. The new option was tested separately.

A rate is a request. The browser decides when it can run a task and the page decides what to do with an event. OpenClick skips overdue slots. The measurements below are observations on one Linux host, with a controlled page and ordinary browser protections.

## Results at a glance

Through 100 CPS the largest absolute relative error of the visible-tab medians was 1.797%. At 1,000 CPS the medians were 541.805 in Chromium and 597.209 in Firefox. There is no commercial speed cap. The 1 ms setting cannot guarantee 1,000 received actions per second.

| Requested CPS | Chromium CPS | Error % |  CPU % | Firefox CPS | Error % |  CPU % |
| ------------: | -----------: | ------: | -----: | ----------: | ------: | -----: |
|             1 |        1.000 |   0.019 |  4.057 |       1.000 |   0.020 |  4.949 |
|            10 |        9.998 |  -0.022 |  8.308 |      10.004 |   0.039 | 11.873 |
|            50 |       49.600 |  -0.799 | 13.252 |      49.793 |  -0.413 | 17.609 |
|           100 |       98.203 |  -1.797 | 18.198 |      98.845 |  -1.155 | 21.063 |
|           250 |      206.895 | -17.242 | 18.384 |     241.203 |  -3.519 | 32.016 |
|           500 |      337.081 | -32.584 | 17.214 |     444.204 | -11.159 | 38.183 |
|          1000 |      541.805 | -45.819 | 21.713 |     597.209 | -40.279 | 45.097 |

These are medians of five runs per cell. The tests use the same rate order in each browser. Individual runs, tail latencies and whole-process-tree memory appear in the [full tables](evidence/tables.md). The largest measured Escape-to-removal interval in this visible matrix was 1.8 ms in Chromium and 2 ms in Firefox. These figures start when the key event reaches the page.

## Scenario medians

All scenarios below request 100 CPS except track, which requests 200. Each row represents three trials per browser.

| Scenario | Chromium CPS | Error % |  CPU % | Firefox CPS | Error % |  CPU % |
| -------: | -----------: | ------: | -----: | ----------: | ------: | -----: |
|    popup |       99.262 |  -0.738 | 30.172 |      98.606 |  -1.394 | 28.207 |
|  dynamic |       99.385 |  -0.615 | 16.723 |      99.430 |  -0.570 | 20.460 |
|     load |       90.950 |  -9.050 | 38.676 |      97.840 |  -2.160 | 38.626 |
|    right |       99.248 |  -0.752 | 14.729 |      99.851 |  -0.149 | 22.454 |
|   middle |       99.074 |  -0.926 | 16.224 |      98.263 |  -1.737 | 24.714 |
|   double |       99.037 |  -0.963 | 15.981 |      98.389 |  -1.611 | 21.971 |
|    multi |       99.504 |  -0.496 | 15.724 |     100.000 |   0.000 | 18.227 |
|    track |      186.378 |  -6.811 | 19.716 |     193.688 |  -3.156 | 26.473 |

With the load fixture, median CPU use reached 38.676% of one core in Chromium and 38.626% in Firefox. The 2,000-step imported track completed at least one full alternating cycle in each of six runs. No session resumed simply because the tab became visible. The longest observed Escape-to-removal interval across these scenarios was 2.1 ms. It occurred in Chromium during double trial 1.

## Five minutes at 250 requested CPS

| Browser  | Actions | Received CPS | p95 gap ms |  CPU % | RSS start MiB | RSS end MiB | RSS peak MiB | Esc ms |
| -------- | ------: | -----------: | ---------: | -----: | ------------: | ----------: | -----------: | -----: |
| Chromium |  61,584 |      205.237 |      9.700 | 18.033 |     1,404.375 |   1,072.914 |    1,452.895 |  2.000 |
| Firefox  |  71,942 |      239.773 |      6.000 | 29.756 |     1,083.324 |   1,068.445 |    1,110.543 |  2.000 |

The first and fifth minute rates were 204.244 and 200.820 in Chromium and 243.379 and 243.228 in Firefox. The longest gaps were 86.8 and 257 ms respectively. Both sessions reached five minutes and stopped on Escape without a subsequent action. The receiver measured 235,495 logical actions across all 120 installed-extension trials. The 72 standalone timer trials, six idle measurements and six hidden-tab checks are separate.

The change in aggregate browser RSS from the first to the final sample was -331.461 MiB in Chromium and -14.879 MiB in Firefox. These short observations include changes to the browser process tree and the lab's own growing timestamps. They neither isolate memory attributable to OpenClick nor exclude a slower leak. The [minute-level tables](evidence/tables.md) preserve the variation within each run.

## Conditions

| Item             | Measurement setup                                                                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release binaries | 1.0.0 from [5ab4be5](https://github.com/SirOtter0/OpenClick/commit/5ab4be5d887476851020dfaa34a8cce44077d8be). Package hashes in each evidence file.                                                       |
| Host             | Debian 13 x86-64, Linux 6.18.64, AMD EPYC 9V74, three logical CPUs exposed, quota 200,000 µs per 100,000 µs period (two CPU equivalents), 8 GiB cgroup memory                                             |
| Chromium         | Chrome for Testing 160.0.8195.19 through direct CDP, unpacked MV3 build, 1380 × 777 CSS px, device scale 1                                                                                                |
| Firefox          | Stock Firefox 162.0.1 through WebDriver BiDi, temporary unsigned XPI, 1278 × 788 CSS px, device scale 1                                                                                                   |
| Test host        | Node.js 24.22.3, Xvfb 1420 × 970 × 24, xdotool keyboard and pointer input, disposable English browser profiles, loopback HTTP                                                                             |
| Scheduling       | Foreground by default, page marker enabled, native throttling, no timer flags, native tab visibility with no focus emulation, no page listener outside the local fixture. Both browsers exposed postTask. |
| Sampling         | One browser at a time. The lab records performance.now() timestamps on the receiving page. Browser and test driver processes share a machine. Other host activity and virtualization can affect timing.   |

## Full-path method

The browser opens the real popup and the test selects A using the browser command and a physical-input path on the virtual display. The harness changes the rate in the popup. Each run resets the page counters, issues the start command, waits for the first received event and samples browser resources for the nominal test period. Browser input, first-event detection and final stop add some time beyond the nominal period. The precise first-to-last span is recorded for every run. Only the popup-open trial discards opening and closing overhead from the rate sample.

- **Visible matrix.** Five repetitions for each of 1, 10, 50, 100, 250, 500 and 1,000 CPS, with the popup closed. The nominal window is 10.1 seconds at 1 CPS and 5.05 seconds otherwise. Before choosing a target there are three four-second idle resource samples per browser.
- **Scenarios.** Three four-second windows per case at 100 CPS. Keep the action popup open, move a pad and replace a small DOM subtree every 125 ms, run 120,000 sine operations every 25 ms, use right, middle or double actions, then alternate a document point and an HTML element. These are separate trials. The synthetic workload models some contention and does not represent every application.
- **Long sequence.** Import a real JSON file with 2,000 alternating click steps through the local review tab and native file chooser. Check it, confirm the import and close the tab. Request 200 CPS for 14.5 seconds, three times. Check every observed A/B position in the stored order and require at least one full cycle each time.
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
