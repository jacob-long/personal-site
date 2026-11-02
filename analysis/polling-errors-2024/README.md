# Polling error update through 2024

New installment of the site's polling-error series. The source post is
`content/post/polling-errors-2024-results/index.Rmd`; `index.md` is generated.
The installment is published November 1, 2026. The two earlier installments
remain historical records, with links and the project card pointing to this update.

## Reproduce

Run from the website root with R and CmdStan available:

```sh
Rscript analysis/polling-errors-2024/prepare.R
Rscript analysis/polling-errors-2024/fit.R
Rscript analysis/polling-errors-2024/render.R
hugo --buildDrafts
```

Packages: brms, cmdstanr, posterior, dplyr, readr, readxl, jsonlite, knitr.
`session-info.txt` records the versions actually used. The normal Hugo build
does not run R or access a polling service. The source XLSX and derived CSV/JSON
files are included in the project; the large fitted R object, fit log, and per-parameter
diagnostics are local cached intermediates. `fit.R` validates convergence before
exporting map estimates. A changed formula/data/prior triggers a fresh fit.

## Source and permission

Nate Silver and Eli McKown-Dawson, *Silver Bulletin pollster ratings 2025 archive*.
Original release February 17, 2025; archived page January 14, 2026.

Page: https://www.natesilver.net/p/pollster-ratings-archive-2025

Workbook: https://www.natesilver.net/api/v1/file/433d805a-6eb9-4c19-a5a7-4c883725d59b.xlsx

Retrieved October 21, 2026. Original filename: `Rawpolls_021325.xlsx`.
Local snapshot: `source/rawpolls-2025.xlsx` (12,306 records).
SHA-256: `10bea6c525165ef651bba771a6d4d2a0fe00073ff2faa72f1b8901de2e50fb84`.

The archive permits free reuse for any purpose with attribution to Silver
Bulletin. The January 2026 release also contains 2025 contests; the frozen
February 2025 release is used to keep this analysis focused on 2024. Do not
append new rows to the older 538 file and assume the two archives are identical.

Contextual corroboration: AAPOR (2025), *Task force on 2024 pre-election polling:
An evaluation of the 2024 general election polls*, pp. 4–5.
https://aapor.org/wp-content/uploads/2025/10/AAPOR-Task-Force-on-2024-Pre-Election-Polling_Report.pdf
Its two-week final window and different inclusion rules mean its estimates are
not directly interchangeable with ours. The report was downloaded and its full
text inspected. Its code repository is https://github.com/umisrcps/aapor_preelection_2024.

Map geometry: https://cdn.plot.ly/usa_110m.json, downloaded October 21, 2026.
The map reuses the site's existing MIT-licensed Plotly 2.11.1 asset and loads
topology locally. No map or polling API is required at view time.

## Inclusion and interpretation

- Contest years 2016–2024, taken from the source's race identifier; odd-year
  contests roll forward to the following even year. January 2021 Georgia
  runoffs remain in the 2020 cycle. Three Monmouth records have an erroneous
  source `year` of 2024 despite 2022 race IDs and election dates. They are assigned
  to 2022, with original values preserved in `source_year` and the affected rows
  listed in `corrected-cycle-labels.csv`.
- Only the 50 states and Pres-G, Sen-G, Gov-G contest types.
- Both listed candidates must be DEM/REP (in either order). There are 32
  excluded otherwise-eligible records, saved in `excluded-non-dem-rep.csv`.
- Archive's recorded `polldate` within 21 days of the contest; all 3,008 retained records
  satisfy this, have positive sample sizes, and unique source poll IDs. This is
  the source's date field, not a separately reconstructed end-of-fieldwork date.
  The inherited 538 [codebook](https://github.com/fivethirtyeight/data/blob/master/pollster-ratings/README_PRE2024.md)
  defines `polldate` as the median field date.
- Candidate margins retain the source's precision. Signs are explicitly oriented
  D minus R; bias is poll margin minus result margin, error is its absolute value.
- No national polls, DC, territories, congressional districts, primary polls,
  House polls, or 2025 results. Same sample for both outcomes.
- D/DEM and R/REP partisanship codes are harmonized. Missing is No; the three
  mixed/other-party records are Other. These are archive classifications, not judgments
  inferred from the error's direction.
- The source controls which releases and variants it includes. Records should
  not be assumed to be independent surveys or a census of public releases.

The multivariate Gaussian model preserves the previous installment's grouping
structure, with centered sample size, explicit regularizing priors, a fixed
random seed, and four chains. It refits every cycle from the replacement archive.
Each chain has 1,500 warmup and 3,000 retained iterations. The generated Stan
likelihood is evaluated as a marginal normal for bias and a conditional normal
for absolute error. This is algebraically identical to the bivariate normal,
with the same residual correlation; `fit.R` checks that identity numerically.
This factorization and compiler optimization substantially reduce runtime.
Both outcomes use normal(0,5) coefficient priors, exponential(1/3) group SD priors,
and half Student-t(3,0,5) residual SD priors. Intercept priors are Student-t(3,0,5)
for bias and Student-t(3,3,5) for absolute error; correlations use LKJ(2).

Predictions condition on state/cycle effects at nonpartisan, n=800, days=0,
with pollster effects set to zero. Map intervals are 95% posterior credible
intervals for these expected values, not prediction intervals for a new poll.
By default withhold states with fewer than five records per cycle; readers can
select minimums of one or three. The model always uses all included records.
Overall averages use only cycles eligible at the selected threshold, weighted by counts; intervals are computed from weighted
posterior draws, preserving covariance across cycle estimates. Zero is a real
value, never a missing-data code. Numeric map scales are fixed across cycles;
colors saturate at ±8 points for bias and 12 points for error, but hover/table
values show the full values.

The model treats absolute error as approximately Gaussian, omits office-specific
effects, and does not fully model same-race dependence. It is a historical
standardization, not a forecast or causal account of nonresponse.

## Coverage audit

`Rscript analysis/polling-errors-2024/coverage.R` compares the old local 538
file and the replacement under common geography/office/candidate restrictions.
This optional audit requires `content/post/polling-error-files/raw_polls(1).csv`
from the website checkout; its output is also included in the replication archive.
The prior Rmd described a 21-day window but did not impose that limit on its
input, which includes polls up to 61 days out. For 2020, the old source has
1,502 included records over the wider window versus 808 inside 21 days. Silver
Bulletin has 833. Both 21-day sources give 33 states with at least five records;
the old wider window gives 43. For 2022, the 21-day record counts are 459 and
465 after correcting the three cycle labels, and both yield 23 states above the five-record display threshold. The
archives are not identical: 2016 has 846 late records in the old source versus
755 in Silver Bulletin. These comparisons support recent coverage continuity,
not a claim that either archive exhaustively enumerates all polls.

For the 2023–24 cycle, thresholds of one, three, and five yield 37, 26, and 23
states. Calendar 2024 alone has qualifying data in 35 states; the Kentucky and
Mississippi gubernatorial polls from 2023 account for the other two states.
This does not affect the count at the five-poll threshold. AAPOR's independent
two-week presidential-only audit reports 15 states with zero polls and 11 with
one or two (p. 43), versus at least one poll in every state in 2016 and 2020,
supporting genuine geographic concentration in 2024. In this archive, presidential
records alone fall from 488 across all 50 states in 2020 to 315 across 35 states
in 2024 (`presidential-coverage.csv`). SurveyMonkey and Swayable account for 25
of the 44 presidential records in 2020 in the 15 states with no such 2024 records;
neither firm has presidential records in this archive for 2024. This describes
the archive and does not establish that the firms stopped conducting surveys.

## Files for readers

`static/data/polling-errors-2024/` contains included records, descriptive summaries,
adjusted state estimates/averages, convergence summaries, and the interactive map.
`render.R` regenerates `replication.zip` with this analysis directory's scripts,
source snapshot, post source, session information, exported results, and map assets
without the model cache. The archive preserves project-relative paths so the
analysis can run from its unpacked root. Building the full post still uses this
website's Hugo configuration and theme. To inspect only the maps, serve the
unpacked `static/` directory with a local HTTP server and open
`/data/polling-errors-2024/explorer.html`.
