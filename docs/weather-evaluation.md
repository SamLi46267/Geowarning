# GeoWarning · 24-hour forecast evaluation

## Protocol

The model estimates whether a weather variable crosses a threshold in the next 24 hourly intervals at a grid point. These are screening levels for this experiment. They have no regulatory significance and are not thresholds for local impacts or sirens. Precipitation includes snow as liquid equivalent. Use ERA5 grid reanalysis as a proxy outcome, not an instrument measurement or report of damage.

| Target | ERA5 reference | Direct forecast benchmark |
| --- | --- | --- |
| Precipitation | total ≥ 25 mm | same threshold on GFS |
| Gust | maximum ≥ 60 km/h | same threshold on GFS |
| Heat | maximum ≥ 35 °C | same threshold on GFS |
| Cold | minimum ≤ −10 °C | same threshold on GFS |

The separate warning experiment estimates whether the U.S. archive contains a new severe thunderstorm (SV.W), flash flood (FF.W) or tornado (TO.W) warning in a state on a UTC day. Each warning type is evaluated separately against a public state reference point. Archive presence is conditional on observed days in the national export. Exclude days with mismatched warning polygons and county rows, and days without national activity. This sample can be biased towards stormy days. It cannot certify a complete issue ledger. Keep all operational warning estimates private. Never mix these records into the official CAP, WeatherCN or other feeds.

## Splits fixed before scoring

- Point selection and a fixed spatial holdout are in `backend/weather_data.py`. No outcomes from Shanghai, Sydney, Moscow, Kansas, Florida or Pennsylvania enter model fitting, calibration or selection.
- Fit on 2024. Use January through July 2025 for logistic recalibration and August through December 2025 for model selection. Dates from 1 January through 30 November 2026 are reserved for evaluation. Keep each whole target window within its partition.
- Compare a single-predictor logistic model, multivariable regularized logistic regression, shallow boosted trees and a 50/50 blend of the multivariable models. Pick the lowest Brier score on the selection period independently for each target. Training may use six-hour start offsets for weather. Score on non-overlapping UTC days, grouping all locations by date for the uncertainty calculation. The state experiment only uses UTC days.
- Use the fixed 24 h forecast offset for hours 1–12 and the 48 h offset for hours 13–24. This leaves at least 12 hours between the nominal prediction and the window start. Do not use the seamless weather history, analysis or realised weather in predictors. Require all 24 forecast rows and all 24 target hours.
- The seasonal benchmark is the frequency for the same place and meteorological season using only earlier years, with one success and one failure added. Use 2024 for selection-period reference and 2024–25 for the final reference. For an unseen point its earlier history is used only for this independent benchmark.
- For weather require at least 100 held-out events and 20 at unseen sites, improvement over both the seasonal and direct threshold benchmarks, a positive lower 95% moving-block bootstrap bound for skill over seasonal frequency, positive skill over seasonal frequency on unseen sites and mean absolute calibration error weighted over ten probability bins ≤ 0.05. Publish a model for a target only if all checks pass. These checks apply to aggregate performance and cannot guarantee local accuracy.
- No retrospective result releases a new official-warning percentage. Keep the existing prospective validation requirements and the official provider links. No earthquake times, impacts, fatalities or flood extents are predicted.

## Reading the preview

Open the homepage weather outlook, choose a public reference point or search for a place, then choose **24 h**. Each number is a model estimate for a single grid point and a particular 24-hour UTC interval. A state name refers to its reference point. Official alert issuance, disaster impacts, flood depth and earthquake occurrence have different meanings. None is the target of these four cards.

Select a card to inspect the test results. Each row compares methods on exactly the same events and dates. The probability band shows the number of examples, the mean estimate and the fraction that reached the threshold in ERA5. The app calls out bands below 30 examples. A dash indicates a withheld estimate, and low values use “<1%” to avoid implying certainty. Values above 99% appear as “>99%”. The GFS input alongside each estimate is a forecast amount or extreme, assembled from two older runs. A separate hourly outlook uses a different mix of models. The 95% interval describes the reduction in error over all test locations, rather than uncertainty about a single forecast. The experimental display suppresses values outside the training range for the primary predictor or beyond 60° absolute latitude. The coverage limit is a precaution for transfer to other climates.

**Check past days** loads the 2026 grid comparison only on request, for the 26 evaluated places. It shows outputs reconstructed from archived forecasts using today's frozen algorithm. These are hindcasts. They were never warnings issued on those dates. Each day starts at midnight UTC and ends the following midnight. The last available input is 23:00 on 30 November, so the last complete midnight window starts on 29 November. Daily estimates in the replay are stored to the nearest basis point. Scores below use full precision and include every complete test window, including three midnight cases for which the interface withholds a value outside the training range. No data from a later day enters an earlier estimate.

## What the model calculates

1. Request two GFS forecast vintages for each future hourly endpoint using the [Previous Runs API](https://open-meteo.com/en/docs/previous-runs-api). The first twelve endpoints use the 24-hour forecast lead. The last twelve use the 48-hour lead. This conservatively leaves time for production and distribution. The latest nominal input at any endpoint is 12 hours before the start. These are archived offsets, not evidence of the exact time at which the agency delivered a forecast. [Initialization and publication times differ](https://open-meteo.com/en/docs/single-runs-api). The separate hourly outlook can use a different model blend and separates rain from snow.
2. Calculate 17 predictors. They cover 24-hour precipitation, peak and six-hour precipitation, wet hours, peak and mean gusts, high and low temperature, CAPE, humidity, the peak product of CAPE and gusts, latitude, season, and disagreement between older and newer forecasts for precipitation, wind and temperature. CAPE measures energy available for convection. Use log(1 + x) for skewed quantities and round transformed values to nine decimals on both platforms before any tree test.
3. Fit three classifiers per threshold. The first uses only the corresponding weather variable. The second is a standardized, regularized logistic regression on all 17 inputs. The third is a 75-step gradient-boosted tree model with at most seven leaves per step and monotonicity in the primary predictor. Recalibrate each raw score z on later data with p = 1 / (1 + exp(−(a z + b))). The fourth candidate averages the recalibrated multivariable regression and tree probabilities. The four hazards can occur together, so their percentages do not add to 100.
4. Select the lowest Brier score on August–December 2025. Only after selection, score the frozen models on 2026. The weather splits contain 27,640 training windows, 16,880 calibration windows, 3,040 selection cases, and 8,658 test cases per threshold. Training and calibration use overlapping starts. The reported test set uses one complete midnight window per location and day.
5. Compare estimates with [ERA5 hourly grid reanalysis](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels?tab=overview) via the [Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api). Brier error is the mean of (p − y)², with y equal to one when the threshold is reached and zero otherwise. The relative reduction in error is 1 − Brier(model) / Brier(reference). It is not a percentage of events predicted correctly. The uncertainty intervals resample 2,000 sets of circular, seven-day calendar blocks, grouping sites by day. These are pointwise intervals with no allowance for retraining or future climate changes.

## Results on the frozen test set

Of 664,560 possible location-hours, 652,392 had all 13 required GFS and ERA5 fields. Incomplete early GFS coverage removed 12,168 location-hours. There are 333 complete midnight cases per location in 2026. The six locations held out geographically contribute 1,998 of the 8,658 cases. The seasonal comparison uses the event rate for the same season and point in 2024–25. The single-variable comparison fits a calibrated probability from just the matching GFS variable. The direct comparison converts that GFS variable to yes or no at the threshold.

| 24-hour target | Cases reaching it | Selected model | Model error | Seasonal | Single variable | Direct GFS | Reduction vs. seasonal, 95% interval | Reduction vs. seasonal at six withheld sites |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ≥25 mm precipitation | 199 | Blend | 0.01620 | 0.02185 | 0.01719 | 0.02541 | 25.9% [20.8, 30.3] | 23.5% |
| ≥60 km/h gust | 310 | Blend | 0.02179 | 0.03334 | 0.02587 | 0.05198 | 34.6% [27.8, 41.5] | 30.5% |
| ≥35 °C high | 611 | Trees | 0.01849 | 0.04417 | 0.02153 | 0.05070 | 58.1% [53.1, 62.3] | 41.2% |
| ≤−10 °C low | 287 | Blend | 0.00738 | 0.01918 | 0.00784 | 0.01063 | 61.5% [43.9, 71.6] | 38.3% |

The harder comparison against a calibrated single predictor yielded reductions of 5.8% [2.4, 8.9], 15.8% [10.6, 21.1], 14.1% [7.6, 22.1] and 5.9% [−4.9, 13.5], respectively. The advantage for cold is uncertain. These comparisons do not measure improvement over the older GeoWarning warning pilot, which predicts a different outcome.

Error fell below the seasonal baseline at 22 of 26 sites for precipitation, 24 for gusts, 22 for heat and 25 for cold. Many local samples are small. For example, 19 sites had fewer than ten heavy precipitation days. A positive pooled result does not establish skill for an individual neighborhood.

### How often could a threshold crossing be missed?

As a diagnostic after model selection, count days with estimates at or above two example probability cutoffs. A hit means the ERA5 weather threshold was reached and the estimate exceeded or equaled the cutoff. A miss means the threshold was reached with an estimate below that cutoff. False positives have a high estimate without an ERA5 crossing. The calculation uses unrounded probabilities. Neither cutoff triggers an alert.

| Weather threshold | Crossings with estimates | Hits at 20% | Misses at 20% | False positives at 20% | Hits at 50% | Misses at 50% | False positives at 50% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Precipitation | 198 | 104 | 94 | 132 | 27 | 171 | 9 |
| Gust | 309 | 203 | 106 | 272 | 129 | 180 | 62 |
| Heat | 610 | 550 | 60 | 243 | 472 | 138 | 77 |
| Cold | 287 | 275 | 12 | 93 | 258 | 29 | 56 |

One additional crossing each for precipitation, gusts and heat fell outside model support. They are kept separate from these counts. The interface shows the raw GFS input with a dash when a probability is withheld. Low probabilities can accompany real extremes. Continue to follow local authorities.

Local storm tracks, topography and coastlines can cause large differences within one model grid. Aggregate calibration error can conceal errors in small, high-probability bins. Average precision on the four tasks was 0.465, 0.575, 0.910 and 0.925. Use the historical bands and sample counts to judge the evidence for a particular number.

**Timing sensitivity.** All 24 starting hours showed lower error than the raw threshold forecasts on the ERA5 comparison. The 207,792 cases per target in this sensitivity check overlap heavily. They do not increase the size of the independent daily test. Of the 34,632 six-hourly cases replayed per hazard, the browser and Python agreed within 10⁻⁹ on every supported estimate. The range filter withheld 12 precipitation, 2 gust and 7 heat estimates. During verification a numerical discrepancy in tree splits was corrected with the shared precision rule. The same splits, model selection rule, selected candidates and release checks were retained and reevaluated.

**Station cross-check.** The [Iowa Environmental Mesonet ASOS/METAR archive](https://mesonet.agron.iastate.edu/request/download.phtml) supplied 156,699 usable hourly temperatures from 20 airports within 35 km of reference points. Retain only the closest routine report within 15 minutes of each valid hour, reject conflicting ties and require all 24 hours. Across 5,899 complete days, the model reduced error against a direct GFS threshold by 20.3% for heat [4.7, 32.1] and 36.2% for cold [26.4, 45.5]. The heat model still underpredicted at these stations. Its mean estimate was 5.8% versus 8.6% observed. Neither a gridded estimate nor a station reading describes every neighborhood. Station data may also contribute to reanalysis and are an additional check, not a wholly independent measuring system.

**Additional instrument checks.** A screen of eight [NOAA GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) stations found no series with at least 250 explicit, unambiguous 24-hour precipitation totals at one fixed reporting hour under the chosen quality codes. Blank quality flags can also exclude usable measurements. No score is reported from this screen. The code never treats missing rain totals or omitted gusts as zero.

## Independent check on German stations

To test geographic transfer we used [hourly precipitation](https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/precipitation/DESCRIPTION_obsgermany_climate_hourly_precipitation_en.pdf) and [peak gusts](https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/extreme_wind/DESCRIPTION_obsgermany_climate_hourly_extreme_wind_en.pdf) from 12 Deutscher Wetterdienst stations. No German outcomes entered training, calibration or selection. The fixed model scored GFS inputs at the coordinates of each station. We used 82,473 precipitation and 79,419 wind observations from the 2026 test period, keeping only full 24-hour windows with complete GFS coverage. Hourly gusts in m/s were converted to km/h. Quality levels 3 and 10 were accepted. The recent archive includes provisional values.

| Target | Complete station-days | Events | Mean probability | Observed frequency | Model Brier | Direct GFS Brier | Error reduction vs. direct GFS, 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Precipitation | 3,410 | 13 | 0.58% | 0.38% | 0.00351 | 0.00528 | 33.5% [10.1, 52.7] |
| Gust | 3,274 | 148 | 6.28% | 4.52% | 0.03724 | 0.04887 | 23.8% [13.6, 32.5] |

The model overestimated the frequency of both events on this sample. Only 13 precipitation events were observed, so caution is especially important for that result. The direct benchmark assigns a probability of zero or one. A better score than that benchmark can still accompany poor local calibration. These results describe a separate station sample. We kept the frozen model and all original comparison cases. Measurements at a point can differ strongly from grid conditions. Source and license for this derived comparison are [Deutscher Wetterdienst, CDC-OpenData, CC BY 4.0](https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf).

## Separate U.S. warning experiment

The historical warning target is a new product somewhere in a state in a UTC day. One location cannot represent every storm in a state. A warning can cover multiple counties, and a storm can cause multiple warnings. This test makes a single yes/no label per state, day and warning type. The archive is not a census of physical disasters.

We retrieved 35 monthly exports from the [Iowa Environmental Mesonet warning archive](https://mesonet.agron.iastate.edu/cgi-bin/request/gis/watchwarn.py?help=). We used the original production time and the [NWS VTEC](https://www.weather.gov/vtec/) event class. The exports contain 348,849 rows and 95,304 distinct polygon product IDs with a NEW action. County rows locate the product and do not emit a second event. Twenty dates failed the polygon-to-county matching checks. A total of 888 dates had usable national activity. Dates without this evidence remain missing. Since national archive activity is only known afterward, the resulting conditional sample is unsuitable by itself for operational warning probabilities.

| Warning type | 2026 test positives / 3,432 state-days | Model Brier | Seasonal Brier | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Severe thunderstorm | 1,108 | 0.13226 | 0.18606 | 28.9% |
| Flash flood | 588 | 0.10116 | 0.12790 | 20.9% |
| Tornado | 310 | 0.06425 | 0.07989 | 19.6% |

We additionally checked the frozen models against GeoWarning’s own, separately collected [NWS CAP](https://www.weather.gov/documentation/services-web-api#/default/alerts_query) issue archive. From 1–26 December 2026 the archive supported 312 full state-days across 12 states, including days with no new warnings. Updates and cancellations are excluded, original timestamps are retained, and an incomplete window produces no label. The comparison here is to each state's smoothed frequency in earlier observed Decembers from IEM. The CAP check used a separate feed for the same issuing agency. This is still retrospective.

| CAP check | Positive state-days | Mean estimate | Observed frequency | Model Brier | Prior Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| Severe thunderstorm | 41 | 13.1% | 13.1% | 0.06743 | 0.11055 |
| Flash flood | 22 | 7.3% | 7.1% | 0.04092 | 0.06620 |
| Tornado | 31 | 6.5% | 9.9% | 0.06060 | 0.08794 |

The small CAP sample, the short period, the tornado underprediction and possible differences between feeds rule out using these results as evidence of readiness for an official-warning estimate. Both labels and scores are separate from the public alert feed. Public model files contain aggregate historical diagnostics and weather weights only. Unpublished U.S. warning weights remain in the ignored research directory. The existing prospective validation requirements in the [forecast training guide](forecast-training.md) still apply. No comparable complete ledger was available for all five regions.

## Research decisions and sources

- [Sloughter et al. on probabilistic precipitation](https://sites.stat.washington.edu/raftery/Research/PDF/Sloughter2007.pdf) and [Ghazvinian et al. on precipitation with short training histories](https://repository.library.noaa.gov/view/noaa/53237/noaa_53237_DS1.pdf) informed the use of forecast postprocessing, intensity and wet-hour features, and evaluation of model combinations. The implementation estimates a threshold exceedance directly.
- [Primo et al. on wind gust postprocessing](https://arxiv.org/html/2401.11896v2) and [the Belgian forecast service's statistical postprocessing work](https://www.ecmwf.int/en/newsletter/166/meteorology/statistical-post-processing-ensemble-forecasts-belgian-met-service) motivate comparing a simple statistical model with nonlinear alternatives for the same forecast.
- [Loken et al. on next-day severe weather](https://repository.library.noaa.gov/view/noaa/31694) motivated testing thermodynamic and wind predictors together for severe warning products. CAPE and gusts alone cannot resolve tornadoes.
- [Gneiting and Raftery on proper scoring rules](https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf), [ECMWF on probabilistic forecast verification](https://www.ecmwf.int/sites/default/files/elibrary/2005/15865-verification-ensembles.pdf), and [Hamill and Juras on varying climatology](https://rmets.onlinelibrary.wiley.com/doi/abs/10.1256/qj.06.25) informed Brier-based selection and the place- and season-specific benchmark.
- [Dimitriadis et al. on forecast reliability](https://arxiv.org/abs/2008.03033) informed the emphasis on sample sizes and finite-sample uncertainty. The compact preview uses descriptive, fixed-width bins and does not implement the paper's estimator.
- [ERA5 and precipitation monitoring](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1002/qj.4351) informed the distinction between a grid reference and gauges. High local rain and gust extremes can be smoothed by the grid.
- [USGS guidance on earthquake prediction](https://www.usgs.gov/faqs/can-you-predict-earthquakes) explains the scope boundary. Earthquake bulletins remain observations and official messages.

The weather calculations adapt NOAA GFS forecasts and Copernicus Climate Change Service ERA5 data delivered by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Contains modified Copernicus Climate Change Service information, 2024–2026. Errors in this interpretation are the developer's responsibility. The station and CAP comparisons use the sources named above. Provider terms and the data license are separate. [Open-Meteo access limits and permitted use](https://open-meteo.com/en/pricing) apply to any future operation. No commercial plan or paid service was enabled.

## Reproduction

The offline research environment used Python 3.12, NumPy, SciPy, scikit-learn 1.8 and threadpoolctl. The exact dependency versions are in `backend/requirements-weather.txt`. The website uses native JavaScript to score the exported model. No in-browser fitting, untrusted object deserialization, third-party model SDK, account token or new database is required.

Run from the source checkout. The fetch commands are explicit network operations. They reuse existing annual and monthly inputs. Do not run multiple downloads at once. The research downloader records rolling consumption and stops at the configured limit. Exact raw inputs are not part of the public Pages site. The archived model manifest records source URLs, response hashes, point and grid coordinates, and retrieval times. Providers can revise data, especially recent observations. Repeating a live download may therefore produce different checksums.

~~~sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python -B backend/weather_data.py --fetch
python -B backend/issued_archive.py --fetch
python -B backend/station_check.py --fetch
python -B backend/weather_model.py --select-only
python -B backend/weather_model.py --write
python -B backend/weather_history.py --write
python -B backend/weather_replay.py
python -B backend/weather_audit.py
python -B backend/issued_check.py --fetch
python -B backend/gauge_check.py --fetch
python -B backend/dwd_check.py --fetch-stations --fetch-gfs --score
node backend/weather-outlook.mjs --fetch --all
python -B -m unittest discover -s backend -p 'test_*.py'
node --test --test-concurrency=1 backend/*.test.mjs
python -B tools/check-weather.py http://127.0.0.1:8776
~~~

The final browser test requires a local server at the supplied address, Chromium and Playwright. Set NDW_WEBKIT=1 to use WebKit. Browser tests disable external traffic, use a clock aligned to the saved reference data, and simulate interrupted and incomplete deliveries. Check a real provider request separately. The normal site exposes a calculation button for points without a usable snapshot. A deep link to an explicitly selected public reference point can refresh it when the saved inputs expire. Personal point coordinates leave the browser for this calculation only after user action. The experimental data path neither polls for new weather every few minutes nor writes to the alert collectors.

The optional weather snapshot command covers the 26 public study locations and six consecutive UTC start hours. Adding `--all` also prepares the other public points between 60° S and 60° N. Beyond those latitudes the risk panel explains the limit without sending an extra request. Only the original 26 have historical evaluations. Existing collection jobs, user notification rules and quotas are unchanged. The new file is never a source of official alerts. Serving a new result always requires a current supported input window. The weather-history file is fetched only after opening the historical table.

### Prospective evaluation

`python -B backend/weather_trials.py --record` records a future window at least 15 minutes ahead, using a snapshot retrieved less than an hour earlier. It refuses overlapping windows and preserves the first saved results. The state warning trial requires a full UTC day and private research weights. Only eligible midnight starts are recorded for that target. No warning percentages are published.

`python -B backend/weather_trials.py` reads the private log, matches complete, elapsed days to the CAP ledger, and reports results for available outcomes. Add `--fetch-observations` to request ERA5 after an eight-day publication allowance. Missing outcomes stay unresolved. No forecast is counted as a success before its outcome is known. Prospective data are private to the checkout. These commands do not run automatically.
