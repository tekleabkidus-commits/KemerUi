"""One-time local review of the development evidence package using the public base."""
import csv, io, re, subprocess
from pathlib import Path
from collections import Counter,defaultdict

baseline='34d9edf65855c16dac5f43bebefd12ab084febda'
def git(*args):
    return subprocess.check_output(['git',*args])
def rows(name,base=None):
    file='validation/'+name+'.csv'
    data=git('show',base+':'+file) if base else Path(file).read_bytes()
    return list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))
cases=rows('ACCEPTANCE_TESTS')
layouts=rows('VARIANTS')
requirements=rows('Modular_CMS_Requirements')
for name,keys in [('ACCEPTANCE_TESTS',['test_id','expected_result','source','module_id','requirement_ids']),('VARIANTS',['family','type_key','variant']),('Modular_CMS_Requirements',['requirement_id','requirement','source_file','acceptance_test_ids'])]:
    old,new=rows(name,baseline),rows(name)
    assert [[r[k] for k in keys] for r in old]==[[r[k] for k in keys] for r in new]
    if name=='ACCEPTANCE_TESTS':
        assert all(a==b for a,b in zip(old,new) if a['status'] in ['PASS','BLOCKED'])
    if name=='VARIANTS':
        assert all(a==b for a,b in zip(old,new) if a['acceptance']=='PASS')
    print(name,len(old),'original identities and criteria match')
report=Path('validation/RELEASE_REVIEW.md').read_text()
for x in cases:
    if x['status']!='PASS':
        assert x['owner'] and x['test_id'] in report,x['test_id']
for x in requirements:
    if x['implementation_status'] in ['NOT STARTED','BLOCKED']:
        assert x['requirement_id'] in report
for path in re.findall(r'\]\(([^)]+)\)',report):
    assert (Path('validation')/path).exists(),path
families=defaultdict(list)
for x in layouts:
    families[x['family']].append(x['acceptance'])
partial=sorted(k for k,states in families.items() if set(states)!={'PASS'})
assert len(families)==28 and partial==['M11','M12','M14','M25','M26','M28']
assert all('T-'+name in report for name in partial)
for label,items,key in [('Acceptance',cases,'status'),('Layouts',layouts,'acceptance'),('Requirements',requirements,'implementation_status')]:
    print(label,dict(Counter(x[key] for x in items)))
print('Families',len(families),'qualified locally',len(families)-len(partial),'remaining',','.join(partial))
for name in ['composer.lock','package-lock.json','validation/COMMIT_MAP.csv']:
    assert git('show',baseline+':'+name)==Path(name).read_bytes()
print('Earlier PASS and BLOCKED cases, qualified layouts, lockfiles and commit map unchanged.')
print('Linked report files present. Open cases and blocked or unstarted requirements accounted for. Release on hold.')
