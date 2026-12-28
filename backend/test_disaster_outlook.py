import unittest
from unittest.mock import patch
from datetime import datetime, timezone
import disaster_outlook as model


class GuidanceTests(unittest.TestCase):
    def test_track_excludes_initial_and_max_wind_positions(self):
        t = model.track(100, [6, 12], [1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14],
                        [1, 5, 3, 1, 3, 1, 3], [100, 20, -1e100])
        self.assertEqual(t, [[100+6*model.HOUR, 72, 4.0, 11.0]])

    def test_failed_source_does_not_retimestamp_other_feeds(self):
        old = {'feeds': {'quake': {'checked': 22, 'until': 25, 'rows': [{'id': 'one'}]}}}
        updated = model.collect(30, old, {
            'quake': lambda *_: {'rows': []},
            'river': lambda *_: {'rows': [{'name': 'Test'}], 'until': 100}})
        self.assertEqual(old['feeds']['quake'], updated['feeds']['quake'])
        self.assertEqual(updated['feeds']['river']['checked'], 30)

    def test_monthly_percentile_rejects_duplicates_and_sparse_history(self):
        start = int(datetime(2011, 1, 1, tzinfo=timezone.utc).timestamp())
        times = list(range(start, start + 3653 * 86400, 86400))
        flows = [datetime.fromtimestamp(t, timezone.utc).month for t in times]
        self.assertEqual(model.monthly_p95(dict(time=times, river_discharge=flows)), list(range(1, 13)))
        with self.assertRaises(ValueError):
            model.monthly_p95(dict(time=[start]*len(times), river_discharge=flows))

    def test_expired_and_withdrawn_aftershock_forecasts(self):
        q = {'id':'test','properties':{'place':'City','detail':'detail'},'geometry':{'coordinates':[1,2,3]}}
        p = {'status':'UPDATE','contents':{'forecast.json':{'url':'details'}}}
        event = {'properties':{'products':{'oaf':[p]}}}
        data = {'creationTime':1,'expireTime':10,'forecast':[
            {'timeStart':2,'timeEnd':20,'bins':[{'magnitude':3,'probability':.007}]}]}
        for now, status, ok in [(9,'UPDATE',True),(10,'UPDATE',False),(8,'DELETE',False)]:
            p['status'] = status
            with patch.object(model,'usgs',side_effect=[event,data]):
                self.assertEqual(bool(model.aftershock(q,now)),ok)


if __name__ == '__main__':
    unittest.main()
