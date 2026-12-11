# Servidor de desenvolvimento: igual ao `python -m http.server`, mas sem cache.
# Sem isso o navegador mistura módulos antigos (em cache) com os novos depois de uma edição e o jogo quebra ao carregar.
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
http.server.ThreadingHTTPServer(('', port), NoCache).serve_forever()
