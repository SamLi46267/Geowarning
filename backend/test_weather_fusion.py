"""Regression checks for the multi-provider research pipeline without provider traffic."""
import unittest
from datetime import datetime, timezone
import numpy as np
from weather_fusion import day, design, masks, passes, fit
from weather_ecmwf import window, message_range
from weather_sources import reduce_response, fields, data


class MultiModelTests(unittest.TestCase):
    def fixture(self):
        point = {'lat':30,'lon':130}
        r = dict(latitude=30,longitude=130,utc_offset_seconds=0,
                 hourly_units={'time':'unixtime'},hourly={'time':list(range(0,48*3600,3600))})
        for d in [1,2]:
            for key,value in zip(fields('gem'),[d*15,d,d*30]):
                name=f'{key}_previous_day{d}'
                r['hourly_units'][name] = data.UNITS[key]
                r['hourly'][name] = [value]*48
        return point,r

    def test_vintage_isolation_and_missing_hours(self):
        p,r=self.fixture()
        r['hourly']['precipitation_previous_day1'][13]=99
        r['hourly']['temperature_2m_previous_day2'][12]=60
        x,_=reduce_response(r,p,'gem',0,48)
        self.assertEqual(x[0].tolist(),[36,60,30,15])
        r['hourly']['wind_gusts_10m_previous_day2'][24]=None
        r['hourly']['precipitation_previous_day1'][1]=False
        x,_=reduce_response(r,p,'gem',0,48)
        self.assertTrue(np.isnan(x[0,:2]).all())
        self.assertTrue(np.isfinite(x[0,2:]).all())
        r['hourly']['time'][16]+=3600
        with self.assertRaises(ValueError):
            reduce_response(r,p,'gem',0,48)

    def test_no_wind_substitution_or_unit_mismatch(self):
        p,r=self.fixture()
        x,_=reduce_response(r,p,'aifs',0,48)
        self.assertTrue(np.isnan(x[:,1]).all())
        r['hourly_units']['precipitation_previous_day2']='inch'
        with self.assertRaises(ValueError):
            reduce_response(r,p,'ifs',0,48)

    def test_splits_exclude_the_six_unseen_sites_and_crossing_windows(self):
        dates=['01-20','01-21','01-23','06-02','07-29','07-30','07-31','08-01','11-29','11-30']
        b=dict(date=np.array([day(d) for d in dates]),new=np.arange(10)==4,
               offset=np.array([18,12,0,18,0,18,0,0,0,0]))
        for i in range(4):
            train,test,other=masks(b,i)
            self.assertEqual(list(np.where(train)[0]),[0] if i==3 else [3,5])
            self.assertEqual(list(np.where(test)[0]),[2,7,8] if i==3 else [7,8])
            self.assertFalse((train & (test | other)).any())
            self.assertLess(b['date'][train].max()+1,b['date'][test].min())

    def test_monotone_directions_and_original_retained(self):
        for i,v in enumerate([25,60,35,-10]):
            values=np.linspace(v-10,v+10,100)[:,None]
            X=design(np.repeat(.2,100),values,i)
            self.assertTrue(np.all(np.diff(X[:,2])*(-1 if i==3 else 1)>0))
            w=fit(X,(X[:,2]>0).astype(int))
            self.assertGreaterEqual(w[1],.35)
            self.assertLessEqual(w[1],1.2)
            self.assertGreaterEqual(w[2],0)

    def test_no_release_on_weak_skill_or_thin_samples(self):
        r=dict(events=40,n=90,eligible=100,unseen=dict(after=.09,before=.1),
               ci=[.01,.2],ece=.009,originalECE=.004)
        self.assertTrue(passes(r))
        for bad in [dict(events=39),dict(n=89),dict(unseen=None),dict(ci=[-.01,.3]),
                    dict(unseen=dict(after=.1,before=.09)),dict(ece=.02)]:
            self.assertFalse(passes({**r,**bad}))

    def test_utc_boundary_and_restarted_offsets(self):
        cycle,start=window(datetime(2026,12,27,3,tzinfo=timezone.utc))
        self.assertEqual(cycle.day,26)
        self.assertEqual(start.hour,0)
        row={'param':'tpg25','type':'ep','stream':'enfo','levtype':'sfc','date':'20261226',
             'time':'1200','class':'od','step':'12-36','_offset':0,'_length':1024}
        self.assertEqual(message_range([{**row,'step':'0-24'},row],'ifs',cycle),(1024,2047))
        with self.assertRaises(ValueError):
            message_range([row,row],'ifs',cycle)
        with self.assertRaises(ValueError):
            message_range([row],'aifs-ens',cycle)


if __name__=='__main__':
    unittest.main()
