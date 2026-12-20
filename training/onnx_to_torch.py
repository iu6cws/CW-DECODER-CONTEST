"""Converte il modello DeepCW (float) in PyTorch, aggiungendo gli alias di versione mancanti a onnx2torch."""
import onnx, onnx2torch
from onnx2torch.node_converters import registry as R

def _alias(op, ver):
    cands = sorted(v for (d, o, v) in [(k.domain, k.operation_type, k.version) for k in R._CONVERTER_REGISTRY] if o == op and d == '')
    best = max(v for v in cands if v <= ver)
    fn = R._CONVERTER_REGISTRY[R.OperationDescription(domain='', operation_type=op, version=best)]
    R._CONVERTER_REGISTRY[R.OperationDescription(domain='', operation_type=op, version=ver)] = fn

def convert(path):
    m = onnx.load(path)
    for n in m.graph.node:
        if n.op_type == 'ScatterND':
            assert all(a.s in (b'', b'none') for a in n.attribute if a.name == 'reduction')
    for _ in range(40):
        try:
            return onnx2torch.convert(m)
        except NotImplementedError as e:
            s = str(e)
            if 'operation_type=' not in s: raise
            op = s.split("operation_type='")[1].split("'")[0]; ver = int(s.split('version=')[1].split(')')[0])
            print('alias', op, ver); _alias(op, ver)
    raise RuntimeError('troppi alias')
