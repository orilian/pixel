"""Rebuild the optional landmark model from hysts/anime-face-detector-hrnetv2.
Run python scripts/build_landmark.py path/to/model.safetensors assets/models/landmark-model.js
Requires NumPy and ONNX 1.16.2. See landmark-LICENSE.txt.
"""
import base64
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import onnx
from onnx import helper as hp, numpy_helper as nh
a = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(a).hexdigest() != 'e71271376406a743c01528a0460637fcc06e72aeeea583f85007cc72dc8b7a4a':
    raise ValueError('Unexpected input model')
b = int.from_bytes(a[:8], 'little')
m = json.loads(a[8:8 + b])
p = {k: np.frombuffer(a[8 + b + v['data_offsets'][0]:8 + b + v['data_offsets'][1]], dtype=np.float32).reshape(v['shape']) for (k, v) in m.items() if k != '__metadata__' and v['dtype'] == 'F32'}
nodes = []
params = []

def op(name, *inputs, **kwargs):
    out = 'x' + str(len(nodes))
    nodes.append(hp.make_node(name, list(inputs), [out], **kwargs))
    return out

def weight(t):
    name = 't' + str(len(params))
    params.append(nh.from_array(t, name))
    return name

# Fold batch normalization into the convolution, then quantize per output channel.
def conv(x, path, idx=None, s=1, act=True, final=False):
    (cn, bn) = (path + '.conv' + str(idx), path + '.bn' + str(idx)) if idx else (path + '.0', path + '.1')
    if final:
        cn = path + '.3'
    w = p[cn + '.weight']
    b = p.get(cn + '.bias', np.zeros(w.shape[0], dtype='f'))
    if not final:
        a = p[bn + '.weight'] / np.sqrt(p[bn + '.running_var'] + 1e-05)
        w = w * a[:, None, None, None]
        b = (b - p[bn + '.running_mean']) * a + p[bn + '.bias']
    pad = w.shape[-1] // 2
    scale = np.maximum(np.abs(w).max(axis=(1, 2, 3)) / 127, 1e-08)
    q = np.rint(w / scale[:, None, None, None]).astype(np.int8)
    wf = op('DequantizeLinear', weight(q), weight(scale), weight(np.zeros_like(scale, dtype=np.int8)), axis=0)
    x = op('Conv', x, wf, weight(b), pads=[pad] * 4, strides=[s, s])
    return op('Relu', x) if act else x

def resize(x, f):
    return op('Resize', x, '', weight(np.array([1, 1, f, f], np.float32)), mode='linear', coordinate_transformation_mode='half_pixel')
x = conv(conv('face', 'backbone', 1, 2), 'backbone', 2, 2)
for i in range(4):
    path = 'backbone.layer1.' + str(i)
    shortcut = conv(x, path + '.downsample', act=False) if i == 0 else x
    y = conv(conv(conv(x, path, 1), path, 2), path, 3, act=False)
    x = op('Relu', op('Add', shortcut, y))
xs = [conv(x, 'backbone.transition1.0'), conv(x, 'backbone.transition1.1.0', s=2)]
for (stage, count) in [(2, 1), (3, 4), (4, 3)]:
    if stage > 2:
        xs.append(conv(xs[-1], f'backbone.transition{stage - 1}.{stage - 1}.0', s=2))
    for layer in range(count):
        pre = f'backbone.stage{stage}.{layer}'
        ys = []
        for (i, x) in enumerate(xs):
            for k in range(4):
                path = pre + f'.branches.{i}.{k}'
                x = op('Relu', op('Add', x, conv(conv(x, path, 1), path, 2, act=False)))
            ys.append(x)
        xs = []
        for i in range(stage):
            total = ys[i]
            for (j, y) in enumerate(ys):
                if j == i:
                    continue
                path = pre + f'.fuse_layers.{i}.{j}'
                if j > i:
                    y = resize(conv(y, path, act=False), 2 ** (j - i))
                else:
                    for t in range(i - j):
                        y = conv(y, path + '.' + str(t), s=2, act=t < i - j - 1)
                total = op('Add', total, y)
            xs.append(op('Relu', total))
x = op('Concat', xs[0], *[resize(x, 2 ** i) for (i, x) in enumerate(xs) if i], axis=1)
x = conv(conv(x, 'keypoint_head.final_layer'), 'keypoint_head.final_layer', act=False, final=True)
graph = hp.make_graph(nodes, 'HRNetV2', [hp.make_tensor_value_info('face', 1, [1, 3, 256, 256])], [hp.make_tensor_value_info(x, 1, [1, 28, 64, 64])], params)
model = hp.make_model(graph, opset_imports=[hp.make_opsetid('', 13)])
model.ir_version = 8
onnx.checker.check_model(model)
raw = model.SerializeToString()
print('ONNX SHA-256', hashlib.sha256(raw).hexdigest())
script = '/* Derived HRNetV2-W18 weights, hysts (MIT). See landmark-LICENSE.txt. */\nwindow.pixelFaceWeights="' + base64.b64encode(raw).decode('ascii') + '"\n'
Path(sys.argv[2]).write_bytes(script.encode('ascii'))
