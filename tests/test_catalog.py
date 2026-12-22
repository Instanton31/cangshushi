import json, tempfile, unittest
from pathlib import Path
from tools.catalog import scan,export,REPO,save,read

class Catalog(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)/'books'
        self.assets=self.root/'馆藏网页资源'
        self.assets.mkdir(parents=True)
        self.out=self.root.parent/'candidate'
        self.source=[dict(zh='同题',fmt='TXT',path=str(i)+'.txt',old='PRIVATE_MARK') for i in range(2)]
        self.source.append(dict(zh='PRIVATE_MARK',fmt='PDF',path='missing.pdf'))
        for i in range(2):
            (self.root/f'{i}.txt').write_bytes(str(i).encode())
        self.refresh()

    def refresh(self,old=None):
        (self.assets/'catalog.js').write_text('window.catalog = '+json.dumps(self.source)+';',encoding='utf8')
        self.rows=scan(self.root,old or [])[0]

    def build(self):
        return export(self.root,self.rows,self.out,REPO/'docs')

    def test_empty(self):
        self.source=[]
        self.refresh()
        self.build()
        self.assertEqual(read(self.out/'data/catalog.json'),[])

    def test_private(self):
        a,b,c=self.rows
        self.assertNotEqual(a['id'],b['id'])
        a.update(public=True,checked=True,link='local',approved=a['sha'])
        self.build()
        self.assertEqual(len(read(self.out/'data/catalog.json')),1)
        for p in self.out.rglob('*'):
            if p.is_file():
                self.assertNotIn(b'PRIVATE_MARK',p.read_bytes())

    def test_reject(self):
        a,b,c=self.rows
        c.update(public=True,checked=True,link='local')
        with self.assertRaises(ValueError):self.build()
        c.update(public=False)
        with self.assertRaises(ValueError):self.build()
        c.update(link='none')
        a.update(public=True,checked=True,sourceUrl='javascript:alert(1)')
        with self.assertRaises(ValueError):self.build()
        b.update(id=a['id'])
        with self.assertRaises(ValueError):self.build()
        self.assertFalse(self.out.exists())

    def test_changed(self):
        a=self.rows[0]
        a.update(public=True,checked=True,link='local',approved=a['sha'])
        (self.root/'0.txt').write_bytes(b'changed')
        with self.assertRaises(ValueError):self.build()
        self.refresh(self.rows)
        with self.assertRaises(ValueError):self.build()

    def test_escape(self):
        self.source[0]['img']='../outside'
        with self.assertRaises(ValueError):self.refresh()

    def test_rename(self):
        (self.root/'0.txt').rename(self.root/'new.txt')
        self.source[0]['path']='new.txt'
        self.refresh(self.rows)
        self.assertEqual(self.rows[0]['id'],'b000001')
