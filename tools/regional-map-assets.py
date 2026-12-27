"""Build static regional layers offline from downloaded Natural Earth and NASA data.
Run from repo root with GDAL's Python bindings. Not part of scheduled collection.
Boundaries: naturalearthdata.com, 1:10m (public domain), display only.
Imagery: NASA GIBS Blue Marble, shaded relief & bathymetry (static composite).
"""
import json
import pathlib
import tempfile
import urllib.request
from osgeo import ogr

ogr.UseExceptions()
layers = {
    'europe': ('admin_0_countries', 'ISO_A2_EH', (-33, 26, 46, 73), 2400, 1428, .025),
    'japan': ('admin_1_states_provinces', 'iso_3166_2', (119, 23, 153, 47), 2040, 1440, .007),
}


def build(region, directory):
    layer, field, bounds, width, height, tolerance = layers[region]
    west, south, east, north = bounds
    feed = json.loads(pathlib.Path(f'public-data/{region}-alerts.json').read_text())
    records = feed['countries' if region == 'europe' else 'prefectures']
    codes = {row['code'] for row in records}
    filename = f'ne_10m_{layer}'
    archive = directory / (filename + '.zip')
    urllib.request.urlretrieve('https://naturalearth.s3.amazonaws.com/10m_cultural/' + archive.name, archive)
    source = ogr.Open(f'/vsizip/{archive}/{filename}.shp')
    clip = ogr.CreateGeometryFromWkt(f'POLYGON (({west} {south},{east} {south},{east} {north},{west} {north},{west} {south}))')
    def project(x, y):
        return (round(1000*(x-west)/(east-west), 1), round(800*(north-y)/(north-south), 1))
    shapes = {}
    for feature in source.GetLayer():
        code = feature.GetField(field)
        if region == 'japan':
            if not code or not code.startswith('JP-'):
                continue
            code = code[3:]
        if code not in codes:
            continue
        if not feature.geometry().Intersects(clip):
            continue
        shape = feature.geometry().Intersection(clip).SimplifyPreserveTopology(tolerance)
        polygons = [shape] if shape.GetGeometryName() == 'POLYGON' else list(shape)
        center = max(polygons, key=lambda p: p.Area()).PointOnSurface()
        paths = []
        for polygon in polygons:
            for ring in polygon:
                points = [project(x,y) for x,y in ring.GetPoints()[:-1]]
                if len(set(points)) >= 3:
                    paths.append('M'+' '.join(f'{x:g},{y:g}' for x,y in points)+'Z')
        shapes[code] = [*project(center.GetX(), center.GetY()), ''.join(paths)]
    if not codes or set(shapes) != codes or any(not item[2] for item in shapes.values()):
        raise ValueError(f'Check map coverage: {codes-set(shapes)} {[k for k,v in shapes.items() if not v[2]]}')
    image = directory / (region + '.jpg')
    bbox = ','.join(map(str, bounds))
    urllib.request.urlretrieve('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=BlueMarble_ShadedRelief_Bathymetry&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326'
                               f'&BBOX={bbox}&WIDTH={width}&HEIGHT={height}', image)
    content = image.read_bytes()
    if not content.startswith(b'\xff\xd8') or not content.endswith(b'\xff\xd9'):
        raise ValueError('Expected NASA JPEG')
    output = pathlib.Path(f'assets/{region}-map')
    output.with_suffix('.jpg').write_bytes(content)
    output.with_suffix('.json').write_text(json.dumps(shapes, sort_keys=True, separators=(',',':'))+'\n')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as temp:
        for key in layers:
            build(key, pathlib.Path(temp))
