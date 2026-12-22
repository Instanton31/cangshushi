from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]/'docs'
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith('/cangshushi/'):
            return self.send_error(404)
        self.path=self.path[len('/cangshushi'):]
        return super().do_GET()
    do_HEAD=do_GET
    def list_directory(self,path):
        self.send_error(404)

def server(port=8765,root=ROOT):
    return ThreadingHTTPServer(('127.0.0.1',port),lambda *a:Handler(*a,directory=str(root)))

if __name__=='__main__':
    print('http://127.0.0.1:8765/cangshushi/',flush=True)
    server(root=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT).serve_forever()
