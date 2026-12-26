from urllib.request import urlopen,Request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
def get(y):
 p=Path(f'raw/{y}.csv')
 for host in ['www.football-data.co.uk','football-data.co.uk']:
  try:
   url=f'https://{host}/mmz4281/{y%100}{y%100+1}/T1.csv'
   x=urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=15).read()
   assert b'HomeTeam' in x[:500]
   p.write_bytes(x)
   print(y,len(x),x.splitlines()[-1][:68],flush=True)
   return
  except Exception as e: print(y,e,flush=True)
with ThreadPoolExecutor(5) as pool:list(pool.map(get,range(2026,2009,-1)))
