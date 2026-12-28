# GeoWarning • Combining forecasts

## Evaluation plan frozen before fitting the combination

Start with the four probability models in the 9e586ee preview. Keep their parameters and their 24-hour weather thresholds fixed. We have already inspected the earlier model’s 2026 scores and the numbers of threshold crossings. This is a retrospective comparison on later dates for the new layer. A blind trial of the entire system remains outstanding.

- Use archived ECMWF AIFS Single, AIFS ensemble mean, ECMWF IFS, Google WeatherNext 2 ensemble mean, DWD ICON, Environment and Climate Change Canada GEM and CMA GRAPES forecasts. The ensemble means are predictors. They do not count as separate members or as probabilities.
- Use daily precipitation totals and maximum temperatures from these seven. For peak gusts use the three with archived gusts (ICON, GEM, CMA). For daily minimum temperature use the four with longer histories in the winter sample (AIFS Single, IFS, ICON, GEM). Do not substitute average wind or wind speed for gusts. Do not combine different hazards or treat missing reports as evidence that nothing happened.
- Each predictor uses the previous 24-hour run offset at valid hours 1–12 and the previous 48-hour offset at 13–24, as in the earlier model. Match real hourly UTC timestamps, units, grid proximity and the same GFS and ERA5 windows. Exclude incomplete or unsupported cases, and report the coverage. Future information, including actual temperatures and alerts, does not enter the predictors.
- For precipitation, gusts and heat fit on complete windows from June 2 through July 31, 2026. Score August 1 through November 29. For cold, fit January 1–21, score January 23 through February 10 plus August 1 through November 29. Exclude windows crossing fitting cutoffs. Allow starts at 00, 06, 12 and 18 UTC in fitting. Evaluate only complete midnight windows, one per place and day. Withhold the original six spatial test locations from fitting. These dates reflect data availability and the need for a winter sample.
- Fit a single penalized logistic combination for each target with the prior forecast log odds and the individual corresponding forecast amounts. Use log(1 + mm) for precipitation, reverse the sign for cold and constrain direction so that increasing the hazard predictor alone cannot reduce risk. Apply no tuning to the later test dates.
- For each hazard compare Brier error against the frozen model on paired cases. Require 40 observed events, at least 90% coverage of candidate test cases with supported baseline probabilities, improvement at the six held-out locations pooled, a positive lower 95% paired seven-day block bootstrap bound on overall improvement, and at most a 0.01 increase in absolute calibration error across ten equal-width bins. The intervals are descriptive, without multiple-comparison adjustment. Withhold the combined estimate if checks fail or an input goes missing. Keep all official warnings and the separate issuance experiment independent.
- Independent hazard feeds and native ensemble products may have different periods and reference quantities. Show them separately, with their own time and source, if accessible and current. No changes to collectors, messaging, hosting or alert thresholds.

## Amendment before estimation

Google lists territorial restrictions on real-time WeatherNext use. Use the seven extra models for a separate historical benchmark on rain and heat only. Fix the global live candidate now to the six remaining sources for those two targets. Use the original groups of three and four for gusts and cold. Never use results of the seven-model experiment to select a live estimate. [Google’s FAQ](https://developers.google.com/weathernext/guides/faq) distinguishes historical data under CC BY 4.0 from restricted real-time forecasts.

For all trials use logistic loss weighted by one quarter per 6-hour start plus half the squared Euclidean distance to the original predictor (zero intercept, unit original slope, zero added slopes). Constrain the original slope to 0.35–1.2, clip probability inputs to [0.000001, 0.999999], and center extra predictors on the event threshold with scales of 1 log unit, 10 km/h and 5 °C. Keep 20% of the original probability in the final blend to limit movement on small samples. Require at least 20 positive fitting windows. Evaluate the exact rounded coefficients for the deployed formula. No training beyond the earlier subset, or refitting after the evaluation.

## Results from the preview, 27 December 2026

Lower Brier scores mean lower average squared probability error. Each row uses the same forecast periods, locations and ERA5 targets for the original and the combined model. Error reduction is 100 × (1 − combined Brier / original Brier). Positive percentages are improvements. This is a weather experiment. It does not predict official issuance, disaster impacts or earthquake occurrence.

| Threshold in 24 h | Paired location-days / eligible | Events | Original Brier | Combined Brier | Error reduction (95% block interval) | Six unseen sites | 06, 12, 18 UTC starts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Total precipitation ≥ 25 mm | 3,109 / 3,146 | 64 | 0.01513 | 0.01089 | 28.0% (20.7–36.0%) | 36.6% | 21.8% |
| Peak gust ≥ 60 km/h | 3,145 / 3,145 | 62 | 0.01172 | 0.00962 | 17.9% (10.9–24.8%) | 24.2% | 15.7% |
| Maximum temperature ≥ 35 °C | 3,145 / 3,145 | 336 | 0.02546 | 0.01878 | 26.2% (13.8–33.7%) | 26.6% | 25.6% |
| Minimum temperature ≤ −10 °C | 3,640 / 3,640 | 150 | 0.00567 | 0.00388 | 31.7% (21.5–47.5%) | 24.6% | 29.6% |

The six spatial holdouts are Shanghai, Sydney, Moscow and reference points in Kansas, Florida and Pennsylvania. Confidence intervals use 2,000 paired resamples, drawing seven-day blocks jointly across all sites. Cold weather includes two disjoint evaluation periods. Windows outside those periods have no weight. The off-hour column is a separate sensitivity check using overlapping forecasts. The model has no independent score at every hour, location or season. Small counts, particularly for precipitation and gusts, limit the precision of local estimates.

The airport comparison uses hourly temperatures from [Iowa Environmental Mesonet METAR](https://mesonet.agron.iastate.edu/request/download.phtml) at 20 nearby airport stations. This diagnostic was performed after fitting, without adjusting the weights. Against station temperatures the relative Brier reduction was 19.7% for heat (2,175 days, 255 events, 95% interval 10.9–28.0%) and 28.0% for cold (2,507 days, 119 events, 95% interval 17.3–49.1%). The average heat forecast was 8.3%, below the observed 11.7%. Weather at an airport can differ from a nearby grid average. There is no equivalent matched gauge or gust verification of this combination. The older German station comparison concerns only the original model.

Ten-bin absolute calibration error changed from 0.00420 to 0.00474 for precipitation, 0.00981 to 0.00882 for gusts, 0.01406 to 0.01017 for heat and 0.00274 to 0.00239 for cold. The modest worsening of precipitation calibration passed the predeclared tolerance. Scores for observed disaster losses, warning issuance or a prospective trial cannot be inferred from these results.

## How the forecast works

1. The [original model](weather-evaluation.md) supplies a probability from 17 GFS-based predictors. The fitted combination applies a separate logistic regression for each weather threshold, using the original log odds and additional forecasts of that same quantity. The dates above include days used to observe the final valid hour. The latest fitting starts were July 30 and January 20 at 18 UTC.
2. Denote the original probability by p. The fitted probability is 0.2 × p + 0.8 × sigmoid(intercept + original slope × logit(p) + sum of model slopes × scaled inputs). The nonnegative slopes were fitted on earlier data. A slope of zero drops that input's direct effect. In particular the CMA precipitation, AIFS ensemble mean heat and IFS cold slopes were zero. All specified inputs must still be present to match the completeness criteria used for testing. For the exact coefficients see the preview's `public-data/weather-fusion.json` in the order listed by each group.
3. Missing or incompatible inputs keep the original estimate where supported. Unsupported original estimates remain unavailable. Blank replay cells indicate missing or ineligible comparisons. Experimental results are limited to 60°S–60°N. Only 26 points have direct historic validation. Elsewhere they are transferred estimates.
4. Model amounts use the [Open-Meteo previous runs interface](https://open-meteo.com/en/docs/previous-runs-api). Its fixed run offsets are a conservative approximation of past availability. They do not establish the exact historical delivery time to every user. Reference outcomes come from [Copernicus ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels). The study used 286 location/model/period archives and compared Python and browser calculations across 3,640 distinct location-days covering 13,039 paired estimates.
5. As a supplementary historical experiment only, adding the [Google DeepMind WeatherNext 2](https://developers.google.com/weathernext/guides/faq) ensemble mean reduced error against the original by 29.9% on precipitation and 24.3% on heat. Both rows use the same evaluation counts as above. No live Google forecasts, derived live services or Google-based weights are included. All predictors come from earlier forecast vintages.

## Reading the independent products

- [ECMWF Open Data](https://www.ecmwf.int/en/forecasts/datasets/open-data) AIFS ENS and IFS ENS provide native grid probabilities for 25 mm or more. The displayed period starts 12 hours after the respective 00 or 12 UTC cycle and lasts 24 hours. It rolls every 12 hours. A forecast disappears when a newer period is due. It is a separate window from GeoWarning's rolling 24 hours.
- IFS at native resolution, IFS ensemble mean, JMA GSM, UK Met Office and Météo-France ARPEGE are shown for context on matching hours where available. Gusts are only displayed for the two models providing that quantity. These extra forecasts have no fitted weight. The four example locations have cached supplemental guidance. Other users can request a comparison for a location on demand. A missing amount is a dash. The Australian ACCESS-G, Korean GDPS and GraphCast fields returned missing values on the tested point and window. They were excluded.
- [NOAA ProbSevere 3.0](https://cimss.ssec.wisc.edu/probsevere/ps/) is a separate on-demand storm forecast over the contiguous U.S. It queries a public national file without sending coordinates. A forecast is shown only inside a tracked storm footprint with data less than ten minutes old. The four forecasts are for the storm over the following 60 minutes. The absence of a tracked storm does not establish safety. See the [product definition](https://cimss.ssec.wisc.edu/probsevere/wp-content/uploads/sites/29/2025/11/ProbSevere_v3_FileDescription.docx.pdf).
- Existing GFS ensemble, GloFAS and official alert displays remain separate. Google Flood Forecasting requires approved API access. NASA LHASA forecast files could not be verified during this pass.

## Reproduction and use

Data credits include modified ECMWF data © ECMWF, NOAA GFS, DWD ICON, Environment and Climate Change Canada GEM, CMA GRAPES, JMA, the Met Office, Météo-France and historical Google DeepMind forecasts via [Open-Meteo](https://open-meteo.com/), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Contains modified Copernicus Climate Change Service information. The providers do not endorse this preview. See the [noncommercial API terms and usage limits](https://open-meteo.com/en/terms) before any wider rollout.

Using the existing base archives and dependencies in [the original study](weather-evaluation.md), run commands individually, waiting for free research capacity between downloads. The research ledger stays local. Credentials and raw files do not belong on Pages.

~~~sh
python -B backend/weather_sources.py --fetch
python -B backend/weather_fusion.py --verify --stations --write
node backend/weather-fusion-live.mjs --fetch
node backend/weather-fusion-live.mjs --fetch --references
python -B backend/weather_ecmwf.py --fetch
python -B -m unittest discover -s backend -p 'test_*.py'
node --test --test-concurrency=1 backend/*.test.mjs
python -B tools/check-weather.py http://127.0.0.1:8776
~~~

Native ECMWF extraction uses the optional ecCodes Python package (tested with 2.50.2). The live snapshot commands are manual. Reference files cover up to six UTC start hours. After expiry the preview can request new forecast inputs for an explicitly linked public location. Other locations require a user action, with coordinates sent to Open-Meteo for that request. No production schedule or quota was changed. Recheck independent station coverage, model changes and performance on subsequent months before a wider release.
