# Run from website root after prepare.R. Cached fits are local, not published.
suppressPackageStartupMessages({ library(brms); library(cmdstanr); library(dplyr); library(readr); library(posterior) })
root <- "analysis/polling-errors-2024"
out <- "static/data/polling-errors-2024"
d <- read_csv(file.path(out, "analysis-polls.csv"), show_col_types = FALSE) |>
  mutate(year = factor(year), partisan = relevel(factor(partisan), "No"),
         pollster_rating_id = factor(pollster_rating_id), location = factor(location))
# Preserve the previous post's joint model and grouping structure. Center sample
# size at 800; use proper, weakly regularizing priors and four chains.
form <- mvbf(
  bias ~ partisan + log_n + days + (1 | pollster_rating_id/year) +
    (1 | location/year) + (partisan | year),
  error ~ partisan + log_n + days + (1 | pollster_rating_id/year) +
    (1 | location/year) + (partisan | year), rescor = TRUE)
priors <- c(
  prior(normal(0, 5), class = b, resp = bias),
  prior(normal(0, 5), class = b, resp = error),
  prior(student_t(3, 0, 5), class = Intercept, resp = bias),
  prior(student_t(3, 3, 5), class = Intercept, resp = error),
  prior(exponential(0.333333), class = sd, resp = bias),
  prior(exponential(0.333333), class = sd, resp = error),
  prior(lkj(2), class = cor),
  prior(student_t(3, 0, 5), class = sigma, resp = bias),
  prior(student_t(3, 0, 5), class = sigma, resp = error),
  prior(lkj(2), class = rescor))
# Factor the bivariate Gaussian into a marginal and a conditional normal.
# This is the identical likelihood, evaluated much faster by Stan's vectorized
# normal implementation. Verify the identity numerically before fitting.
for (rho in c(-.8, 0, .8)) for (sb in c(1, 3)) for (se in c(1.5, 4)) {
  yb <- c(-5, -1, 0, 2, 5); ye <- abs(yb); mb <- .2; me <- .7
  zb <- (yb - mb)/sb; ze <- (ye - me)/se
  joint <- -log(2*pi) - log(sb) - log(se) - .5*log1p(-rho^2) -
    (zb^2 - 2*rho*zb*ze + ze^2)/(2*(1-rho^2))
  conditional <- dnorm(yb, mb, sb, log=TRUE) +
    dnorm(ye, me + rho*se/sb*(yb-mb), se*sqrt(1-rho^2), log=TRUE)
  stopifnot(max(abs(joint - conditional)) < 1e-10)
}
spec <- brm(form, data = d, prior = priors, backend = "cmdstanr", empty = TRUE)
original <- "target += multi_normal_cholesky_lpdf(Y | Mu, LSigma);"
replacement <- paste0("target += normal_lpdf(Y_bias | mu_bias, sigma_bias);\n",
  "    target += normal_lpdf(Y_error | mu_error + (Lrescor[2, 1] * sigma_error / sigma_bias) * (Y_bias - mu_bias), sigma_error * Lrescor[2, 2]);")
stopifnot(grepl(original, spec$model, fixed = TRUE))
spec$model <- sub(original, replacement, spec$model, fixed = TRUE)
cache_file <- file.path(root, "fit-final.rds")
fit <- if (file.exists(cache_file)) readRDS(cache_file) else NULL
if (is.null(fit) || !identical(fit$model, spec$model) ||
    !identical(fit$data, spec$data) || !identical(fit$prior, spec$prior)) {
  cache <- file.path(root, "cache")
  dir.create(cache, showWarnings = FALSE)
  stan_file <- file.path(cache, "model.stan")
  writeLines(spec$model, stan_file)
  model <- cmdstan_model(stan_file, cpp_options = list(O = 1),
                        stanc_options = list("O1" = TRUE))
  # brms reuses the supplied compiled CmdStan model, then handles parameter
  # naming and posterior prediction normally. Version recorded in session-info.
  spec$fit <- structure(list(), CmdStanModel = model)
  fit <- brm(fit = spec, chains = 4, cores = 4, iter = 4500, warmup = 1500,
             seed = 20241021, control = list(adapt_delta = .99, max_treedepth = 12),
             refresh = 500, output_dir = cache)
  saveRDS(fit, cache_file)
}
diag <- summarise_draws(as_draws_array(fit))
write_csv(diag, file.path(root, "parameter-diagnostics.csv"))
np <- nuts_params(fit)
diagnostics <- data.frame(max_rhat = max(diag$rhat, na.rm = TRUE),
                          min_bulk_ess = min(diag$ess_bulk, na.rm = TRUE),
                          min_tail_ess = min(diag$ess_tail, na.rm = TRUE),
                          divergences = sum(np$Parameter == "divergent__" & np$Value == 1),
                          treedepth_hits = sum(np$Parameter == "treedepth__" & np$Value >= 12))
write_csv(diagnostics, file.path(out, "model-diagnostics.csv"))
print(diagnostics)
stopifnot(diagnostics$max_rhat < 1.01, diagnostics$divergences == 0,
          diagnostics$treedepth_hits == 0, diagnostics$min_bulk_ess > 400,
          diagnostics$min_tail_ess > 400)
counts <- d |> group_by(location, year) |>
  summarize(polls = n(), races = n_distinct(race), pollsters = n_distinct(pollster_rating_id),
            raw_bias = mean(bias), raw_error = mean(error), .groups = "drop")
nd <- counts |> mutate(partisan = "No", log_n = 0, days = 0,
                        pollster_rating_id = d$pollster_rating_id[1])
# Condition on geographic/cycle effects, setting pollster effects to zero.
draws <- posterior_epred(fit, newdata = nd,
                         re_formula = ~ (1 | location/year) + (partisan | year))
stats <- function(m) t(apply(m, 2, function(x)
  c(estimate = mean(x), low = quantile(x, .025), high = quantile(x, .975))))
bs <- stats(draws[, , "bias"]); es <- stats(draws[, , "error"])
est <- counts |> mutate(bias = bs[, 1], bias_low = bs[, 2], bias_high = bs[, 3],
                         error = es[, 1], error_low = es[, 2], error_high = es[, 3],
                         shown = polls >= 5)
stopifnot(all(est$error[est$shown] >= 0))
write_csv(est, file.path(out, "state-estimates.csv"))
# Average within each posterior draw so uncertainty retains cross-cycle covariance.
averages <- lapply(c(1, 3, 5), function(minimum) lapply(levels(d$location), function(s) {
  idx <- which(nd$location == s & nd$polls >= minimum)
  if (!length(idx)) return(NULL)
  weights <- nd$polls[idx] / sum(nd$polls[idx])
  b <- as.vector(matrix(draws[, idx, "bias", drop = FALSE], nrow = dim(draws)[1]) %*% weights)
  e <- as.vector(matrix(draws[, idx, "error", drop = FALSE], nrow = dim(draws)[1]) %*% weights)
  data.frame(location = s, minimum_polls = minimum, polls = sum(nd$polls[idx]), cycles = length(idx),
             bias = mean(b), bias_low = quantile(b,.025), bias_high = quantile(b,.975),
             error = mean(e), error_low = quantile(e,.025), error_high = quantile(e,.975))
}) |> bind_rows()) |> bind_rows()
write_csv(averages, file.path(out, "state-averages.csv"))
capture.output(sessionInfo(), file = file.path(root, "session-info.txt"))
