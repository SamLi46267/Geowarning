"""Generate GeoWarning reference basemaps. Run with GDAL and NumPy, outside CI.
Sources, registration, attribution and limitations: docs/map-layers.md.
Usage: TMPDIR=/dev/shm /usr/bin/python3 tools/map-layers.py
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import numpy as np
from osgeo import gdal

gdal.UseExceptions()
OUT = Path('assets/layers')
# Viewport bounds before display scaling. Match china-holo, regional-map-assets and global.js.
REGIONS = {
    'global': (-180, -90, 180, 90, 2048, 1024),
    'china': (72, 17, 136, 55, 1280, 760),
    'europe': (-33, 26, 46, 73, 1280, 762),
    'japan': (119, 23, 153, 47, 1120, 790),
    'us': (-73, 2, 973, 616, 1400, 822),
}
NASA = {
    'night': 'VIIRS_Black_Marble&TIME=2016-01-01',
    'cover': 'MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual&TIME=2024-01-01',
    'density': 'GPW_Population_Density_2020',
    'satellite': 'BlueMarble_ShadedRelief_Bathymetry',
}


def get(args):
    url, path = args
    subprocess.run(['curl', '-fsSL', '--max-time', '90', '--retry', '2', url, '-o', str(path)],check=True)


def relief(tmp):
    url = 'https://oceania.generic-mapping-tools.org/server/earth/earth_relief/earth_relief_02m_p/'
    tiles = [lat+lon+'.earth_relief_02m_p.jp2' for lat in ('N30','S30','S90')
             for lon in ('W180','W120','W060','E000','E060','E120')]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(get, [(url+t,tmp/t) for t in tiles]))
    dem = np.empty((5400,10800),dtype='int16')
    for n,tile in enumerate(tiles):
        ds = gdal.Open(str(tmp/tile))
        row,col = divmod(n,6)
        assert np.allclose(ds.GetGeoTransform(),(-180+60*col,1/30,0,90-60*row,0,-1/30))
        dem[row*1800:(row+1)*1800,col*1800:(col+1)*1800] = ds.ReadAsArray()
    assert dem.min() < -7000 and dem.max() > 6000
    return dem


def center_grid(region):
    l,b,r,t,w,h = REGIONS[region]
    cols = l+(np.arange(w)+.5)*(r-l)/w
    rows = t-(np.arange(h)+.5)*(t-b)/h
    if region != 'us':
        return np.meshgrid(cols,rows)
    # Inverse of the composite d3.geoAlbersUsa used by us-atlas@3.0.1.
    x,y = np.meshgrid((cols-487.5)/1300,(rows[::-1]-305)/1300)
    def inverse(x,y,rotation,center,parallels):
        a,b = np.radians(parallels)
        u,v = np.radians(center)
        n = (np.sin(a)+np.sin(b))/2
        c = 1+np.sin(a)*np.sin(b)
        rho = np.sqrt(c-2*n*np.sin(v))/n
        dx,dy = x+rho*np.sin(n*u), y+rho*np.cos(n*u)
        lon = np.degrees(np.arctan2(dx,dy)/n)-rotation
        lat = np.degrees(np.arcsin(np.clip((c-n*n*(dx*dx+dy*dy))/(2*n),-1,1)))
        return lon,lat
    lon,lat = inverse(x,y,96,(-.6,38.7),(29.5,45.5))
    ak = (x>=-.425)&(x<-.214)&(y>=.120)&(y<.234)
    hi = (x>=-.214)&(x<-.115)&(y>=.166)&(y<.234)
    lon[ak],lat[ak] = inverse((x[ak]+.307)/.35,(y[ak]-.201)/.35,154,(-2,58.5),(55,65))
    lon[hi],lat[hi] = inverse(x[hi]+.205,y[hi]-.212,157,(-3,19.9),(8,18))
    return lon,lat


def save(region,kind,rgb):
    rgb = np.clip(rgb,0,255).astype('uint8')
    h,w,_ = rgb.shape
    assert np.ptp(rgb)>20, (region,kind)
    ds = gdal.GetDriverByName('MEM').Create('',w,h,3,gdal.GDT_Byte)
    for i in range(3):
        ds.GetRasterBand(i+1).WriteArray(rgb[:,:,i])
    path = OUT/f'{region}-{kind}.webp'
    gdal.GetDriverByName('WEBP').CreateCopy(str(path),ds,options=['QUALITY=68'])
    print(path,path.stat().st_size,flush=True)


def terrain(region,dem,land_mask,lon,lat):
    # Sample pixel centers with bilinear interpolation. Slopes are geographic,
    # computed on the 2-minute source grid, independent of the display projection.
    x = ((lon+180)*30-.5)%10800
    y = np.clip((90-lat)*30-.5,1,5398)
    i,j = y.astype(int),x.astype(int)
    u,v = x-j,y-i
    a,b = dem[i,j],dem[i,(j+1)%10800]
    c,d = dem[i+1,j],dem[i+1,(j+1)%10800]
    z = (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
    dx = ((b-a)*(1-v)+(d-c)*v)/(3706*np.maximum(.1,np.cos(np.radians(lat))))
    dy = ((c-a)*(1-u)+(d-b)*u)/3706
    slope = np.degrees(np.arctan(np.hypot(dx,dy)))
    shade = np.clip((1+5*(dx+dy))/np.sqrt(1+40*(dx*dx+dy*dy)),.35,1.42)[:,:,None]
    def ramp(values,steps,hexes):
        colors = np.array([list(bytes.fromhex(color)) for color in hexes.split()])
        return np.stack([np.interp(values,steps,ch) for ch in colors.T],axis=-1)
    # The shoreline, not the zero contour, separates oceans from low-lying land.
    sea = (land_mask[np.rint(y).astype(int),np.rint(x).astype(int)%10800]==0)[:,:,None]
    ocean = ramp(z,[-7000,-4000,-2000,-200,0],'081027 103675 1676a5 48b9c5 b9ebe1')
    land = ramp(z,[0,200,500,1000,2000,3500,5500,8000],
                '427f68 80a565 bbc17c e6cc94 c28c60 956254 c2b3ad ffffff')
    save(region,'topo',np.where(sea,[21,65,89],land*shade))
    save(region,'elevation',np.where(sea,[14,44,66],land))
    save(region,'relief',np.where(sea,[30,57,75],np.array([170,178,178])*shade))
    save(region,'depth',np.where(sea,ocean*shade,np.array([85,98,95])*(.8+.2*shade)))
    gradient = ramp(slope,[0,1,3,6,12,25],'2b645e 5ba483 d3c978 f19d53 c64c43 7b2c5e')
    save(region,'slope',np.where(sea,[16,44,66],gradient))
    # First sample after crossing a 500 m elevation band.
    bands = np.floor(np.maximum(0,z)/500)
    line = (np.diff(bands,axis=1,prepend=bands[:,:1])!=0)|(np.diff(bands,axis=0,prepend=bands[:1])!=0)
    save(region,'contours',np.where(sea,[45,93,121],np.where(line[:,:,None],[117,71,38],[240,230,199])))


def nasa(region,kind,tmp,lon,lat):
    l,b,r,t,w,h = REGIONS[region]
    def read(box,width,height,suffix):
        layer = NASA[kind]
        url = ('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1'
               f'&LAYERS={layer}&STYLES=&FORMAT=image/png&SRS=EPSG:4326&BBOX={box}&WIDTH={width}&HEIGHT={height}')
        path = tmp/f'{region}-{kind}{suffix}.png'
        get((url,path))
        ds=gdal.Open(str(path))
        if ds.RasterCount==1:
            ds=gdal.Translate('',ds,format='MEM',rgbExpand='rgba')
        rgb=ds.ReadAsArray().transpose(1,2,0)
        if rgb.shape[2]==4:
            rgb=np.where(rgb[:,:,3:]>0,rgb[:,:,:3],[18,43,62])
        return rgb
    if region!='us':
        return read(f'{l},{b},{r},{t}',w,h,'')
    # Use western hemisphere source patches including the date-line crossing.
    base = read('-180,10,-60,78',3000,1700,'west')
    east = read('165,10,180,78',375,1700,'east')
    source = np.concatenate((east,base),axis=1)
    return source[np.clip(((78-lat)*25).astype(int),0,1699),np.clip(((lon+195)*25).astype(int),0,3374)]


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with TemporaryDirectory() as temp:
        tmp=Path(temp)
        dem=relief(tmp)
        coast = tmp/'ne_10m_land.zip'
        get(('https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip',coast))
        mask=gdal.Rasterize('',f'/vsizip/{coast}/ne_10m_land.shp',format='MEM',outputBounds=[-180,-90,180,90],
                            width=10800,height=5400,burnValues=[1],outputType=gdal.GDT_Byte).ReadAsArray()
        for region in REGIONS:
            lon,lat=center_grid(region)
            terrain(region,dem,mask,lon,lat)
            for kind in NASA:
                if kind!='satellite' or region=='us':
                    save(region,kind,nasa(region,kind,tmp,lon,lat))


def swatches():
    # One tiny preview strip per picker. Never request all rasters to open a menu.
    modes = ['satellite','topo','relief','elevation','contours','slope','depth','night','cover','density']
    originals = {'china':'china-nasa.webp','europe':'europe-map.jpg','japan':'japan-map.jpg','global':'world-satellite.webp'}
    strips = []
    for mode in modes:
        row = []
        for region in REGIONS:
            path = Path('assets')/originals[region] if mode=='satellite' and region in originals else OUT/f'{region}-{mode}.webp'
            ds=gdal.Open(str(path))
            row.append(ds.ReadAsArray(buf_xsize=160,buf_ysize=92,resample_alg=gdal.GRIORA_Average)[:3].transpose(1,2,0))
        strips.append(np.concatenate(row,axis=1))
    save('map','samples',np.concatenate(strips,axis=0))


if __name__=='__main__':
    swatches()
