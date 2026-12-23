"""Load only authenticated, approved, 8kHz PCM bytes. Never serve files via HTTP."""
import os, io, json, zipfile, hashlib, hmac
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
AAD=b'agyan360-aarohi-phase3-voice-v1'
def provision(root: Path, key_hex: str|None):
    manifest=json.loads((root/'telephone/manifest.json').read_text())
    if not key_hex:return 0
    key=bytes.fromhex(key_hex)
    if len(key)!=32:raise ValueError('Invalid bundle key')
    parts=sorted((root/'private_audio').glob('part-*.enc'))
    if len(parts)!=16:raise ValueError('Missing encrypted bundle part')
    raw=b''.join(p.read_bytes() for p in parts)
    if len(raw)>8*1024*1024:raise ValueError('Bundle too large')
    plain=AESGCM(key).decrypt(raw[:12],raw[12:],AAD)
    expected={k+'.pcm':v['pcm_sha256'] for k,v in manifest.items()}
    with zipfile.ZipFile(io.BytesIO(plain)) as z:
        if len(z.infolist())!=len(expected) or set(z.namelist())!=set(expected):raise ValueError('Unexpected audio entries')
        checked={}
        for entry in z.infolist():
            if entry.file_size>1024*1024 or entry.file_size%320:raise ValueError('Unexpected PCM length')
            v=z.read(entry)
            if not hmac.compare_digest(hashlib.sha256(v).hexdigest(),expected[entry.filename]):raise ValueError('Audio hash mismatch')
            checked[entry.filename]=v
    dest=root/'telephone';dest.mkdir(exist_ok=True)
    for name,v in checked.items():
        tmp=dest/(name+'.tmp')
        with open(tmp,'wb') as f:f.write(v)
        os.chmod(tmp,0o600);os.replace(tmp,dest/name)
    return len(checked)
