# GeoWarning map types

Open **Map type** above Global Alerts (3D or 2D), China, the expanded China map, U.S. weather alerts, Europe or Japan. The choice lasts for the page session and is independent for each region. The picker shares one thumbnail sheet. Selecting a reference image loads a local WebP or the existing satellite composite. On failure, boundaries and the alert controls remain available. The existing high-zoom satellite path on the 2D world map only runs in satellite mode.

The switcher keeps the current background while the next one decodes. SVG maps crossfade only the registered imagery. The 3D globe blends the sphere and both polar caps in texture space. Alert targets remain separate. The 440 ms blend is skipped on initial mount, in crisis mode, and with reduced motion enabled in GeoWarning or the operating system.

## Data and limits

* Topography, elevation, hillshade, contours, slope and ocean depth use [GMT Earth Relief](https://www.generic-mapping-tools.org/remote-datasets/earth-relief.html), pixel-registered 2 arc-minute grids derived from [SRTM15+ by Tozer et al. (2019)](https://doi.org/10.1029/2019EA000658). [Natural Earth 1:10m land](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/) distinguishes coasts from low land. Terrain is filtered, resampled and colorized. Relief shading is exaggerated. The contour view shows crossings of 500 m bands and may merge multiple crossings in one pixel. Slope is an approximate regional gradient. Small islands, inland waters and polar slopes have limited detail. Do not use for navigation or local hazard predictions.
* [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) supplies rendered imagery. The U.S. satellite view uses Blue Marble shaded relief and bathymetry. The other four maps retain their existing satellite images. Night lights show [2016 Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/). Land cover uses the 2024 IGBP classification from [MODIS Terra and Aqua](https://www.earthdata.nasa.gov/data/catalog/lpcloud-mcd12q1-061).
* Population density shows the 2020 estimate from the Center for International Earth Science Information Network (CIESIN), Columbia University, [Gridded Population of the World, v4, Population Density, revision 11](https://doi.org/10.7927/H49C6VHW), NASA SEDAC. Imagery is cropped, resampled and compressed for visual context. Colors do not measure affected population.
* Borders use the existing map geometries. The U.S. raster follows [US Atlas](https://github.com/topojson/us-atlas) and the [D3 composite Albers projection](https://github.com/d3/d3-geo/blob/main/src/projection/albersUsa.js), with separate Alaska and Hawaii insets. The separate territory buttons retain their vector outlines. Other maps sample longitude and latitude at pixel centers across the extent of the existing map.

All backgrounds are static. The reporting feeds, their source times and freshness classifications remain separate. The map switcher never counts, filters or synthesizes alerts.

## Rebuild manually

From the project root, use Python 3 with GDAL (including JPEG2000, WebP, PNG and shapefile drivers), NumPy, curl, internet access and temporary space. Run `/usr/bin/python3 tools/map-layers.py` to regenerate the assets and thumbnails. No API keys or scheduled jobs are needed. Regenerate in a working checkout, review the resulting images and commit the assets together. The Pages build serves them as static files.

Run `python tools/check-map-types.py http://127.0.0.1:8741`, `python tools/check-map-motion.py http://127.0.0.1:8741` and `python tools/check-regional-filters.py http://127.0.0.1:8741` with Playwright and Chromium against the staged site. Set CHROME_BIN to override /usr/bin/chromium.
