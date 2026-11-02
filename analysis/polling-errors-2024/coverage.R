# Optional audit against the previous post's 538 source, from website root.
suppressPackageStartupMessages({ library(dplyr); library(readr) })
old <- read_csv("content/post/polling-error-files/raw_polls(1).csv", show_col_types = FALSE) |>
  filter(cycle >= 2016, location %in% state.abb,
         type_simple %in% c("Pres-G", "Sen-G", "Gov-G"),
         (cand1_party == "DEM" & cand2_party == "REP") |
         (cand1_party == "REP" & cand2_party == "DEM")) |>
  mutate(year = cycle + cycle %% 2)
new <- read_csv("static/data/polling-errors-2024/analysis-polls.csv", show_col_types = FALSE)
count_coverage <- function(d, label) {
  d |> count(year, location) |> group_by(year) |>
    summarize(records = sum(n), states_1 = n(), states_3 = sum(n >= 3),
              states_5 = sum(n >= 5), .groups = "drop") |> mutate(source = label)
}
coverage <- bind_rows(
  count_coverage(old, "Old 538: all included dates"),
  count_coverage(filter(old, time_to_election <= 21), "Old 538: last 21 days"),
  count_coverage(new, "Silver Bulletin: last 21 days"))
write_csv(coverage, "analysis/polling-errors-2024/coverage-comparison.csv")
print(coverage, n = Inf)
presidential <- new |> filter(type_simple == "Pres-G") |>
  group_by(year) |> summarize(records = n(), states = n_distinct(location),
                              pollsters = n_distinct(pollster_rating_id), .groups = "drop")
write_csv(presidential, "analysis/polling-errors-2024/presidential-coverage.csv")
