"""Deixa um GLB do Meshy leve para a web: reduz as texturas e regrava em JPEG.

uso: python tools/optimize_glb.py entrada.glb saida.glb [tamanho_max=1024]
A malha não muda (reduza polígonos com `meshy remesh`). Só lida com GLB de um buffer, como os do Meshy.
"""
import io, json, struct, sys
from PIL import Image


def optimize(src, dst, max_px=1024):
    data = open(src, 'rb').read()
    jlen = struct.unpack('<I', data[12:16])[0]
    gl = json.loads(data[20:20 + jlen])
    bin_start = 20 + jlen + 8
    blob = data[bin_start:bin_start + struct.unpack('<I', data[20 + jlen:24 + jlen])[0]]

    views = gl['bufferViews']
    payload = [blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
    role = {}  # índice da imagem -> papel (o metal/rugosidade pode ser menor)
    for m in gl.get('materials', []):
        mr = m.get('pbrMetallicRoughness', {}).get('metallicRoughnessTexture')
        if mr: role[gl['textures'][mr['index']]['source']] = 'mr'
    for i, img in enumerate(gl.get('images', [])):
        im = Image.open(io.BytesIO(payload[img['bufferView']]))
        side = max_px // 2 if role.get(i) == 'mr' else max_px
        im.thumbnail((side, side), Image.LANCZOS)
        out = io.BytesIO()
        if im.mode in ('RGBA', 'LA') and im.getextrema()[-1][0] < 250:  # alpha de verdade: mantém PNG
            im.save(out, 'PNG', optimize=True); img['mimeType'] = 'image/png'
        else:
            im.convert('RGB').save(out, 'JPEG', quality=84, optimize=True); img['mimeType'] = 'image/jpeg'
        payload[img['bufferView']] = out.getvalue()

    # remonta o buffer com alinhamento de 4 bytes
    new = bytearray()
    for v, p in zip(views, payload):
        while len(new) % 4: new.append(0)
        v['byteOffset'] = len(new); v['byteLength'] = len(p); new += p
    while len(new) % 4: new.append(0)
    gl['buffers'] = [{'byteLength': len(new)}]
    js = json.dumps(gl, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(new)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(new), b'BIN\x00')); f.write(new)
    return total


if __name__ == '__main__':
    size = optimize(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1024)
    print(f'{sys.argv[2]}: {size / 1e6:.1f} MB')
