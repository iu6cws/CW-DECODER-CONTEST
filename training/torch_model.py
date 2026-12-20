"""Carica il modello convertito con tutti i pesi float allenabili e la mappa verso gli initializer ONNX."""
import warnings; warnings.filterwarnings('ignore')
import torch, onnx, numpy as np
from onnx import numpy_helper

def load_trainable(pt_path):
    tm = torch.load(pt_path, weights_only=False)
    for mod in tm.modules():
        for name, b in list(mod._buffers.items()):
            if b is not None and b.is_floating_point() and b.numel() >= 8:
                del mod._buffers[name]
                mod.register_parameter(name, torch.nn.Parameter(b.clone()))
    return tm

def onnx_mapping(tm, onnx_path):
    """nome parametro torch -> nome initializer ONNX (per valore identico)."""
    m = onnx.load(onnx_path)
    inits = [(t.name, numpy_helper.to_array(t)) for t in m.graph.initializer]
    by_shape = {}
    for n, a in inits:
        if a.dtype == np.float32: by_shape.setdefault(a.shape, []).append((n, a))
    mp = {}
    for pn, p in tm.named_parameters():
        v = p.detach().numpy()
        hits = [n for n, a in by_shape.get(v.shape, []) if np.array_equal(a, v)]
        if len(hits) == 1: mp[pn] = hits[0]
        elif len(hits) > 1: mp[pn] = hits  # pesi identici condivisi (es. tutti 1): li scriviamo tutti
        else: raise RuntimeError('nessun initializer per ' + pn)
    return mp

def write_back(tm, mp, onnx_in, onnx_out):
    m = onnx.load(onnx_in)
    idx = {t.name: i for i, t in enumerate(m.graph.initializer)}
    params = dict(tm.named_parameters())
    for pn, names in mp.items():
        for n in (names if isinstance(names, list) else [names]):
            m.graph.initializer[idx[n]].CopyFrom(numpy_helper.from_array(params[pn].detach().numpy().astype(np.float32), n))
    onnx.save(m, onnx_out)
