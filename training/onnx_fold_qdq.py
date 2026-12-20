"""Sostituisce le coppie Quantize/DequantizeLinear sui pesi con pesi float (per l'allenamento)."""
import sys, onnx, numpy as np
from onnx import numpy_helper, helper
m = onnx.load(sys.argv[1]); g = m.graph
init = {t.name: t for t in g.initializer}
cache = {}  # output -> numpy float (valori costanti calcolati)
def const(name):
    if name in cache: return cache[name]
    if name in init: return numpy_helper.to_array(init[name])
    return None
remove = []
for n in list(g.node):
    if n.op_type in ('QuantizeLinear', 'DequantizeLinear'):
        x = const(n.input[0]); s = const(n.input[1]); z = const(n.input[2]) if len(n.input) > 2 else None
        if x is None or s is None: print('non costante', n.op_type, n.name); continue
        axis = next((a.i for a in n.attribute if a.name == 'axis'), 1)
        sh = [1] * x.ndim
        if s.ndim == 1 and x.ndim > 1: sh[axis] = -1; s = s.reshape(sh); z = None if z is None else z.reshape(sh)
        zz = 0 if z is None else z.astype(np.float32)
        if n.op_type == 'QuantizeLinear':
            info = np.iinfo(z.dtype if z is not None else np.uint8)
            y = np.clip(np.rint(x / s) + zz, info.min, info.max)
        else:
            y = (x.astype(np.float32) - zz) * s
        cache[n.output[0]] = y.astype(np.float32); remove.append(n)
for n in remove: g.node.remove(n)
used = {i for n in g.node for i in n.input}
for name, arr in cache.items():
    if name in used: g.initializer.append(numpy_helper.from_array(arr.astype(np.float32), name))
onnx.checker.check_model(m); onnx.save(m, sys.argv[2]); print('ok', len(remove), 'nodi Q/DQ rimossi')

# Coppie Q->DQ sulle attivazioni: diventano identità (in float32 la differenza è minima)
m = onnx.load(sys.argv[2]); g = m.graph
qs = {n.output[0]: n for n in g.node if n.op_type == 'QuantizeLinear'}
ren = {}; drop = []
for n in g.node:
    if n.op_type == 'DequantizeLinear' and n.input[0] in qs:
        q = qs[n.input[0]]; ren[n.output[0]] = q.input[0]; drop += [n, q]
for n in drop:
    if n in g.node: g.node.remove(n)
for n in g.node:
    for i, x in enumerate(n.input):
        if x in ren: n.input[i] = ren[x]
for o in g.output:
    if o.name in ren: print('attenzione: uscita rinominata')
onnx.checker.check_model(m); onnx.save(m, sys.argv[2]); print('ok', len(drop), 'nodi Q/DQ attivazioni rimossi')

# Reshape allowzero=1 -> 0 (le forme del modello non contengono dimensioni zero)
m = onnx.load(sys.argv[2])
for n in m.graph.node:
    if n.op_type == 'Reshape':
        for a in n.attribute:
            if a.name == 'allowzero': a.i = 0
onnx.save(m, sys.argv[2]); print('ok reshape')
