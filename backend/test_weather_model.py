"""Offline regression checks. No API access or local training archives required."""
from datetime import date
import json
import math
from pathlib import Path
import tempfile
import unittest

import numpy as np

if __package__:
    from . import weather_model as model
    from . import weather_data as source
    from . import issued_archive
    from . import issued_check
    from . import predict
    from . import station_check
    from . import dwd_check, gauge_check, weather_trials, weather_audit
else:
    import weather_model as model
    import weather_data as source
    import issued_archive
    import issued_check
    import predict
    import station_check
    import dwd_check, gauge_check, weather_trials, weather_audit


class WeatherFeatures(unittest.TestCase):
    def test_retrospective_cutoffs_exclude_suppressed_estimates_and_check_outcomes(self):
        result=weather_audit.operating_points([0,1,0,1,1],[.5,.2,.18,.03,.9],[True]*4+[False])
        self.assertEqual((result['withheld'],result['eventsWithheld']),(1,1))
        self.assertEqual(result['0.2'],dict(hits=1,misses=1,falsePositives=1,trueNegatives=1))
        self.assertEqual(result['0.5'],dict(hits=0,misses=2,falsePositives=1,trueNegatives=1))
        for y,p in [([-1],[.2]),([1],[np.nan]),([1],[1.01])]:
            with self.assertRaises(ValueError):
                weather_audit.operating_points(y,p,[True])

    def setUp(self):
        self.raw=np.zeros((1,10,24),dtype=float)
        self.raw[:,:5,:]=np.array([11,1,40,200,65])[None,:,None]
        self.raw[:,5:,:]=np.array([-3,2,70,300,60])[None,:,None]

    def inputs(self):
        return model.features(self.raw,31,np.array([7]))[0]

    def test_only_available_vintages(self):
        x=self.inputs()
        self.assertAlmostEqual(x[0],math.log1p(36))
        self.assertEqual(list(x[1:4]),[70,11,3])
        self.assertEqual(x[6],24)
        self.assertAlmostEqual(x[5],math.log1p(12))
        self.assertEqual(x[-1],14)
        # These fields could only have been available later and must not change a prediction.
        self.raw[0,:5,12:]+=50
        np.testing.assert_array_equal(x,self.inputs())

    def test_missing_or_malformed(self):
        self.raw[0,0,3]=np.nan
        with self.assertRaises(ValueError):
            self.inputs()
        with self.assertRaises(ValueError):
            model.features(self.raw[:,:,:23],0,np.array([3]))
        with self.assertRaises(ValueError):
            model.truth(self.raw[:,:3])

    def test_thresholds_include_equality(self):
        rows=np.zeros((2,3,24))
        rows[0,0,:2]=[35,-10]
        rows[0,1]=25/24
        rows[0,2,10]=60
        rows[1,1,1]=24.99
        np.testing.assert_array_equal(model.truth(rows),[[True]*4,[False]*4])

    def test_split_is_temporal_and_spatial(self):
        b=dict(new=np.array([False,False,False,False,True,True,True]),
               year=np.array([2024,2025,2025,2026,2024,2025,2026]),
               month=np.array([8,7,8,2,1,9,2]),offset=np.array([6,12,0,0,0,0,18]))
        fit,cal,select,test=model.splits(b)
        for mask,index in zip([fit,cal,select,test],range(4)):
            np.testing.assert_array_equal(np.flatnonzero(mask),[index])
        b['offset'][-1]=0
        self.assertTrue(model.splits(b)[-1][-1])

    def test_no_test_outcome_leaks_into_prior(self):
        b=dict(site=np.array(['A']*5),month=np.array([3,4,5,1,4]),
               offset=np.array([0,0,0,0,0]),year=np.array([2024,2025,2025,2025,2026]))
        y=np.array([0,1,-1,1,1])
        self.assertEqual(model.seasonal(b,y)[4],.5)
        y[-1]=0
        self.assertEqual(model.seasonal(b,y)[4],.5)

    def test_public_bundle_and_gate(self):
        bundle=json.loads((source.ROOT/'public-data/weather-model.json').read_text())
        self.assertEqual(list(bundle['features']),list(model.FEATURES))
        self.assertEqual(bundle['model'],model.VERSION)
        self.assertTrue(set(bundle['models']).issubset(model.TARGETS))
        for name in model.PROXIES:
            self.assertFalse(bundle['results'][name]['released'])
            self.assertNotIn(name,bundle['models'])
        for key in bundle['models']:
            row=bundle['results'][key]
            self.assertTrue(model.passes(row))
            self.assertEqual(sum(g[1] for g in row['bins']),row['n'])
            self.assertEqual(sum(g['n'] for g in row['local'].values()),row['n'])
            for override in [dict(events=99),dict(direct=row['brier']),dict(ece=.051),
                             dict(skillCI=[0,.5]),dict(spatial=dict(events=19,skill=.1))]:
                self.assertFalse(model.passes({**row,**override}))

    def test_utc_units_and_missing_source_rows(self):
        start='2026-01-01'
        hourly=dict(time=list(range(source.utc(start),source.utc(start)+86400,3600)))
        units=dict(time='unixtime')
        for name in source.FIELDS:
            units[name]=source.UNITS[name.split('_previous_day')[0]]
            hourly[name]=[0]*24
        hourly[source.FIELDS[2]][0]=None
        hourly[source.FIELDS[1]][8]=-1
        encoded=dict(utc_offset_seconds=0,latitude=30,longitude=-70,hourly=hourly,hourly_units=units)
        args=[encoded,dict(lat=30,lon=-70),2026,'gfs',(start,start,1)]
        v,_=source.check(*args)
        self.assertTrue(np.isnan(v[2,0]) and np.isnan(v[1,8]))
        self.assertEqual(v[1,1],0)
        hourly['time'][1]+=60
        with self.assertRaises(ValueError):
            source.check(*args)
        hourly['time'][1]-=60
        units[source.FIELDS[2]]='mph'
        with self.assertRaises(ValueError):
            source.check(*args)


class Warnings(unittest.TestCase):
    def test_issued_ids_not_updates_or_county_rows(self):
        raw=('utc_prodissue,phenomena,product_id,significance,gtype,status,ugc\n'
             '2026-01-01 04:00,TO,202601010400-O-A,W,P,NEW,\n'
             '2026-01-01 04:00,TO,202601010400-O-A,W,P,NEW,\n'
             '2026-01-01 04:00,TO,202601010400-O-A,W,C,CAN,TXC001\n'
             '2026-01-01 04:00,TO,202601010400-O-A,W,C,EXP,TXC003\n'
             '2026-01-01 04:00,TO,202601010400-O-A,W,C,EXP,OKC001\n'
             '2026-01-02 06:00,FF,202601020600-N-A,W,P,NEW,\n').encode()
        period=(date(2026,1,1),date(2026,1,4))
        result=issued_archive.aggregate(raw,*period)
        self.assertEqual(result['products'],2)
        self.assertEqual(result['days'],{'2026-01-01':{'TO':['OK','TX']}})
        self.assertEqual(result['unmatchedDays'],['2026-01-02'])
        with self.assertRaises(ValueError):
            issued_archive.aggregate(raw[:-1],*period)

    def test_cap_coverage_gaps_boundaries_and_duplicate_updates(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)
            item=['a','2026-01-01T00:00Z','Tornado Warning','Extreme',['TX'],'Alert']
            next_day=['b','2026-01-02T00:00Z','Flash Flood Warning','Severe',['TX'],'Alert']
            (path/'index.json').write_text(json.dumps(dict(months={'2026-01':4},
                windows=[['2025-12-31T00:00Z','2026-01-04T00:00Z']])))
            (path/'2026-01.json').write_text(json.dumps({'2026-01-01':[item,item,next_day[:-1]+['Update']],
                                                       '2026-01-02':[next_day]}))
            day=predict.timestamp(item[1])
            ledger=predict.labels(path,issued_check.EVENTS)
            # Start lacks the preceding millisecond because the prior day is missing.
            self.assertIsNone(issued_check.complete_day(ledger,'us:TX','TO',day))
            self.assertEqual(ledger[2]['us:TX','TO'],[day])
            self.assertEqual(issued_check.complete_day(ledger,'us:TX','FF',day+predict.DAY),1)
            self.assertEqual(issued_check.complete_day(ledger,'us:TX','TO',day+predict.DAY),0)
            self.assertIsNone(issued_check.complete_day(ledger,'us:TX','FF',day+2*predict.DAY))
            self.assertNotIn(('us:TX','TO'),predict.labels(path)[2])

    def test_station_ties_and_missing_hours(self):
        raw=('station,valid,lon,lat,tmpc\n'
             'ZBAA,2026-01-01 00:00,116.587,40.074,5\n'
             'ZBAA,2026-01-01 01:00,116.587,40.074,1\n'
             'ZBAA,2026-01-01 01:00,116.587,40.074,2\n'
             'ZBAA,2026-01-01 02:25,116.587,40.074,5\n'
             'ZBAA,2026-01-01 02:54,116.587,40.074,-20\n').encode()
        v,_=station_check.read(raw,['ZBAA'])
        self.assertEqual(v[0,0],5)
        self.assertTrue(np.isnan(v[0,1:3]).all())
        self.assertEqual(v[0,3],-20)


class StationValidation(unittest.TestCase):
    def test_gust_units_qc_and_missing_hours(self):
        rows=('STATIONS_ID;MESS_DATUM;QN_8;FX_911;eor\n'
              '433;2026010100;3;10;eor\n433;2026010101;1;30;eor\n'
              '433;2026010102;10;-999;eor\n433;2026010103;10;0;eor\n')
        v,flags=dwd_check.station_rows(rows,'FX','00433')
        self.assertEqual(v[0],36)
        self.assertTrue(np.isnan(v[1:3]).all())
        self.assertEqual(v[3],0)
        self.assertEqual(flags[0],3)
        with self.assertRaises(ValueError):
            dwd_check.station_rows(rows+'433;2026010100;3;1;eor\n','FX','00433')

    def test_ambiguous_gauge_totals_are_excluded(self):
        rows=('STATION|DATE|LATITUDE|LONGITUDE|precipitation_24_hour|precipitation_24_hour_Quality_Code\n'
              'AB|2026-01-02T06:00:00|48|11|30|5\nAB|2026-01-02T06:00:00|48|11|2|5\n'
              'AB|2026-01-03T06:00:00|48|11|0|1\nAB|2026-01-04T06:00:00|48|11|0|\n')
        record=gauge_check.read(rows.encode(),{'lat':48,'lon':11},'AB')
        self.assertEqual(record['observations'],{54:0})


class FutureTrials(unittest.TestCase):
    def setUp(self):
        def get(name):
            return json.loads((source.ROOT/'public-data'/('weather-'+name+'.json')).read_text())
        self.bundle,self.sample=get('model'),get('outlook')

    def test_predictions_precede_windows_and_cannot_be_replaced(self):
        trial=weather_trials.trial(self.bundle,self.sample,None,lambda:self.sample['at'])
        self.assertEqual(len(trial['points']),len(source.POINTS))
        self.assertGreaterEqual(trial['start']-trial['issued'],900000)
        self.assertFalse(any(v['archiveTrial'] for v in trial['points'].values()))
        with tempfile.TemporaryDirectory() as folder:
            f=weather_trials.record(Path(folder),trial)
            before=f.read_bytes()
            with self.assertRaises(ValueError):
                weather_trials.record(Path(folder),trial)
            self.assertEqual(f.read_bytes(),before)
        with self.assertRaises(ValueError):
            weather_trials.trial(self.bundle,self.sample,None,lambda:self.sample['at']+3600000)

    def test_unresolved_data_and_reporting_lag(self):
        trial=weather_trials.trial(self.bundle,self.sample,None,lambda:self.sample['at'])
        later=trial['end']+8*predict.DAY
        def no_early_labels(*_):
            raise AssertionError('Early outcome lookup')
        pending=weather_trials.resolved_weather([trial],later-1,observe=no_early_labels)
        self.assertIsNone(pending['precip']['brier'])
        missing=weather_trials.resolved_weather([trial],later,observe=lambda *_:None)
        self.assertIsNone(missing['gust']['events'])
        full=weather_trials.resolved_weather([trial],later,observe=lambda *_:[False]*4)
        self.assertGreater(full['precip']['n'],0)
        self.assertEqual(full['precip']['events'],0)
        with self.assertRaises(ValueError):
            weather_trials.resolved_weather([trial,trial],later,observe=lambda *_:None)

    def test_warning_trial_only_uses_complete_midnight_windows(self):
        start=predict.timestamp('2026-12-28T00:00:00Z')
        day=predict.DAY
        record=dict(model=model.VERSION,issued=start-2_000_000,fetched=start-3_000_000,
                    start=start,end=start+day,points={'us:TX':dict(archiveTrial={'TO':.25})})
        ledger=([(start-1,start+day)],[],{('us:TX','TO'):[start]})
        self.assertEqual(weather_trials.resolved_warnings([record],ledger,start)['TO']['n'],0)
        self.assertIsNone(weather_trials.resolved_warnings([record],([],[],{}),start+day)['TO']['events'])
        ready=weather_trials.resolved_warnings([record],ledger,start+day)
        self.assertEqual(ready['TO'],{'n':1,'events':1,'brier':.75**2})


if __name__=='__main__':
    unittest.main()
