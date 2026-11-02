# Render from verified model summaries; never refit during a Hugo build.
suppressPackageStartupMessages({ library(readr); library(dplyr); library(jsonlite); library(knitr) })
out <- "static/data/polling-errors-2024"
est <- read_csv(file.path(out, "state-estimates.csv"), show_col_types = FALSE)
avg <- read_csv(file.path(out, "state-averages.csv"), show_col_types = FALSE)
stopifnot(setequal(unique(avg$minimum_polls), c(1, 3, 5)),
          !anyDuplicated(est[c("location", "year")]),
          !anyDuplicated(avg[c("location", "minimum_polls")]))
for (rows in list(est, avg)) {
  for (measure in c("bias", "error")) {
    values <- rows[c(measure, paste0(measure, "_low"), paste0(measure, "_high"))]
    stopifnot(all(is.finite(as.matrix(values))),
              all(values[[2]] <= values[[1]]), all(values[[1]] <= values[[3]]))
  }
}
states <- data.frame(location = state.abb, name = state.name)
payload <- list(states = states, estimates = est, averages = avg,
                source = "Silver Bulletin, February 2025 archive",
                units = "percentage points", minimum_polls = 5)
write_json(payload, file.path(out, "maps.json"), dataframe = "rows",
           auto_unbox = TRUE, na = "null", digits = 6, pretty = TRUE)
opts_knit$set(root.dir = normalizePath("."))
knit("content/post/polling-errors-2024-results/index.Rmd",
     output = "content/post/polling-errors-2024-results/index.md", quiet = TRUE)
# Package the frozen source and scripts alongside the exact exported results.
root <- "analysis/polling-errors-2024"
bundle <- c(file.path(root, c("README.md", "prepare.R", "fit.R", "render.R",
                             "coverage.R", "coverage-comparison.csv", "presidential-coverage.csv",
                             "excluded-non-dem-rep.csv", "corrected-cycle-labels.csv", "session-info.txt",
                             "source/rawpolls-2025.xlsx")),
            "content/post/polling-errors-2024-results/index.Rmd",
            list.files(out, pattern = "\\.(csv|json|js|html)$", full.names = TRUE),
            "static/rmarkdown-libs/plotly-main-2.11.1/plotly-latest.min.js")
stopifnot(all(file.exists(bundle)))
archive <- file.path(out, "replication.zip")
if (file.exists(archive)) unlink(archive)
zip(archive, files = bundle, flags = "-q")
stopifnot(file.exists(archive))
