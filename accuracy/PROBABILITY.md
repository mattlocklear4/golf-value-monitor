# Fairways / GIR probability engine — Phase 1

This pure module does not read or write cloud data, request sportsbook feeds, or change production projections. The default model is hybrid (beta-binomial with binomial fallback), default requested standard deviation 2.30. Pure binomial is available for comparison.

Input: integer opportunity count 1–18, unrounded projected mean between zero and the count, nonnegative SD, model, integer or half-integer line, optional numeric American odds. GIR uses 18 and fairways uses the verified current-course count. Missing mean or line returns pending. No integer-line push is treated as a loss. Fair prices are conditional on settlement, and expected ROI per original stake is P(win)*(decimal odds−1)−P(loss). Full precision is retained; display rounding belongs in the board UI.

For interior probabilities let v=n*p*(1-p). Beta-binomial variance is v*(1+(n-1)*rho), where rho=1/(kappa+1). Match the requested variance with rho=(sd²-v)/((n-1)*v), equivalently kappa=(n*v-sd²)/(sd²-v). Below v, use the binomial floor. At or above n*v, use the exact two-endpoint limiting distribution and flag the result for review; point-mass boundaries are flagged as well. Requested and effective SD plus variance status are returned. No finite fair odds at certainty/impossibility/all-push.

Validation: node accuracy/accuracy-probability.test.cjs. Fixed independent SciPy reference fixtures plus grid tests of normalization, moments, monotone tails, push pricing, fair-price zero EV, boundaries, missing inputs and invalid inputs. This is mathematical validation, not historical calibration; 2.30 is provisional. Phase 2 must use time-safe predictions and verified fairway opportunity counts. Production sportsbook boards and Best Bets are not connected yet.
