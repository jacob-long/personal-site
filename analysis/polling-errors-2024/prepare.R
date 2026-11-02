# Run from the website root: Rscript analysis/polling-errors-2024/prepare.R
# Source: Silver Bulletin, February 2025 pollster-ratings archive.
suppressPackageStartupMessages({ library(dplyr); library(readr); library(readxl) })
root <- "analysis/polling-errors-2024"
out <- "static/data/polling-errors-2024"
dir.create(out, recursive = TRUE, showWarnings = FALSE)
raw <- read_excel(file.path(root, "source/rawpolls-2025.xlsx"),
                  col_types = "text")
numeric_fields <- c("year", "samplesize", "cand1_pct", "cand2_pct", "margin_poll",
                    "cand1_actual", "cand2_actual", "margin_actual", "bias", "error")
raw <- raw |> mutate(across(all_of(numeric_fields), ~ suppressWarnings(as.numeric(.x))),
                      race_year = as.integer(substr(race, 1, 4)),
                      polldate = as.Date(as.numeric(polldate), origin = "1899-12-30"),
                      electiondate = as.Date(as.numeric(electiondate), origin = "1899-12-30"))
eligible <- raw |> filter(race_year >= 2016, race_year <= 2024,
                         location %in% state.abb,
                         type_simple %in% c("Pres-G", "Sen-G", "Gov-G"))
excluded <- eligible |> filter(!((cand1_party == "DEM" & cand2_party == "REP") |
                                 (cand1_party == "REP" & cand2_party == "DEM")))
write_csv(excluded, file.path(root, "excluded-non-dem-rep.csv"))
corrections <- eligible |> filter(year != race_year)
write_csv(corrections, file.path(root, "corrected-cycle-labels.csv"))
d <- eligible |> filter((cand1_party == "DEM" & cand2_party == "REP") |
                         (cand1_party == "REP" & cand2_party == "DEM")) |>
  mutate(source_year = year,
         year = if_else(race_year %% 2 == 1, race_year + 1, race_year),
         direction = if_else(cand1_party == "DEM", 1, -1),
         # Source margins can retain precision beyond rounded candidate shares.
         poll_margin = direction * margin_poll,
         result_margin = direction * margin_actual,
         bias = poll_margin - result_margin,
         error = abs(bias),
         days = as.numeric(electiondate - polldate),
         log_n = log(samplesize / 800),
         partisan = case_when(is.na(partisan) ~ "No", partisan %in% c("D", "DEM") ~ "D",
                              partisan %in% c("R", "REP") ~ "R", TRUE ~ "Other"))
stopifnot(!anyDuplicated(d$poll_id_nate), !anyNA(d[c("bias", "error", "days", "log_n", "pollster_rating_id")]),
          all(as.integer(format(d$electiondate, "%Y")) == d$race_year |
                (d$race_year == 2020 & d$electiondate == as.Date("2021-01-05"))),
          all(d$days >= 0 & d$days <= 21), all(d$samplesize > 0),
          max(abs(d$margin_poll - (d$cand1_pct - d$cand2_pct))) < 0.11,
          max(abs(d$margin_actual - (d$cand1_actual - d$cand2_actual))) < 0.11)
write_csv(d, file.path(out, "analysis-polls.csv"))
summary <- d |> group_by(year) |>
  summarize(polls = n(), states = n_distinct(location), races = n_distinct(race),
            bias = mean(bias), error = mean(error), .groups = "drop")
write_csv(summary, file.path(out, "cycle-summary.csv"))
race_summary <- d |> group_by(year, location, type_simple) |>
  summarize(polls = n(), pollsters = n_distinct(pollster_rating_id),
            bias = mean(bias), error = mean(error), .groups = "drop")
write_csv(race_summary, file.path(out, "observed-by-office.csv"))
print(summary)
print(d |> filter(year == 2024) |> count(partisan))
cat("Excluded non-Democratic/Republican poll records:", nrow(excluded), "\n")
