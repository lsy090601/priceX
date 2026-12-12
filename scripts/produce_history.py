"""Check aT retail history availability. No database credentials or writes."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from sync_produce_prices import KST


def catalog(service, params):
    key = urllib.parse.unquote(os.environ['DATA_GO_KR_SERVICE_KEY'])
    query = urllib.parse.urlencode(dict(serviceKey=key, pageNo=1, numOfRows=1000,
                                        returnType='json', **params))
    try:
        url = 'https://apis.data.go.kr/B552845/' + service + '/price?' + query
        with urllib.request.urlopen(url, timeout=35) as res:
            data = json.load(res)['response']['body']
        rows = data['items']['item'] if data.get('items') else []
        if isinstance(rows, dict):
            rows = [rows]
        print('History:', service, data.get('totalCount'), sorted(rows[0]) if rows else [])
        if rows:
            dates = sorted({row['exmn_ymd'] for row in rows})
            print('History:', service, dates[0], dates[-1], 'days', len(dates))
    except (OSError, KeyError, ValueError, TypeError) as exc:
        print('History:', service, 'not available:', getattr(exc, 'code', type(exc).__name__))


if __name__ == '__main__':
    today = datetime.now(KST).date()
    day = (today - timedelta(days=14 + (today.weekday() - 1) % 7)).strftime('%Y%m%d')
    catalog('recent', {})
    catalog('priceSequel', {'cond[exmn_ymd::EQ]': day})
    catalog('periodRetail', {'cond[exmn_ymd::GTE]': day, 'cond[exmn_ymd::LTE]': day,
                             'cond[item_cd::EQ]': '245'})
