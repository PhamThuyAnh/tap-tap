"""Converts the ADTOF "Frame_RNN" drum transcription model (Zehren et al., CC BY-NC-SA 4.0,
https://github.com/MZehren/ADTOF, file adtof/models/Frame_RNN_adtofAll_0.*) into the flat weight file tap&tap loads
in the browser: public/models/adtof/frame_rnn.bin. Needs only numpy (no TensorFlow): the checkpoint is a TensorFlow
tensor bundle (an SSTable index + one data file), read here directly.

    python3 scripts/models/adtof_convert.py <ADTOF clone>/adtof/models/Frame_RNN_adtofAll_0 public/models/adtof/frame_rnn.bin

Layout (little-endian float32 after an 8-byte magic "ADTOFv1\\0"), in the order src/transcribe/model/frameRnn.ts reads:
  4 conv layers: kernel [time 3][freq 3][in][out], bias [out], batch-norm scale [out], batch-norm shift [out]
  3 bidirectional GRU layers, forward then backward: kernel [in][3·60] (gates z, r, h), recurrent kernel [60][3·60],
    input bias [3·60], recurrent bias [3·60]
  output layer: kernel [120][5], bias [5]
Batch norm is folded to scale = gamma / sqrt(var + 0.001), shift = beta - mean · scale (Keras' default epsilon)."""
import struct
import sys

import numpy as np


def _varint(b, p):
    r = s = 0
    while True:
        c = b[p]
        p += 1
        r |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            return r, p


def _block(b, off, size):
    """Entries of one SSTable block (prefix-compressed keys, restart array at the end)."""
    data = b[off:off + size]
    restarts = struct.unpack('<I', data[-4:])[0]
    end = len(data) - 4 - 4 * restarts
    p, key = 0, b''
    while p < end:
        shared, p = _varint(data, p)
        unshared, p = _varint(data, p)
        vlen, p = _varint(data, p)
        key = key[:shared] + data[p:p + unshared]
        p += unshared
        yield key, data[p:p + vlen]
        p += vlen


def _handle(v, p=0):
    o, p = _varint(v, p)
    s, p = _varint(v, p)
    return o, s, p


def _proto(v):
    p, out = 0, {}
    while p < len(v):
        tag, p = _varint(v, p)
        field, wire = tag >> 3, tag & 7
        if wire == 0:
            val, p = _varint(v, p)
        elif wire == 2:
            n, p = _varint(v, p)
            val = v[p:p + n]
            p += n
        elif wire == 5:
            val = v[p:p + 4]
            p += 4
        elif wire == 1:
            val = v[p:p + 8]
            p += 8
        else:
            raise ValueError('wire type %d' % wire)
        out.setdefault(field, []).append(val)
    return out


def read_checkpoint(prefix):
    """{name: float32 array} of a TensorFlow checkpoint with one data shard."""
    index = open(prefix + '.index', 'rb').read()
    data = open(prefix + '.data-00000-of-00001', 'rb').read()
    footer = index[-48:]
    _, _, p = _handle(footer)
    index_off, index_size, _ = _handle(footer, p)
    out = {}
    for _, handle in _block(index, index_off, index_size):
        block_off, block_size, _ = _handle(handle)
        for key, value in _block(index, block_off, block_size):
            if not key:
                continue  # the bundle header
            entry = _proto(value)
            if entry.get(1, [1])[0] != 1:
                continue  # DT_FLOAT only
            dims = _proto(entry[2][0]).get(2, []) if 2 in entry else []
            shape = [(_proto(d).get(1, [0]))[0] for d in dims]
            off, size = entry.get(4, [0])[0], entry.get(5, [0])[0]
            out[key.decode()] = np.frombuffer(data[off:off + size], '<f4').reshape(shape)
    return out


def main(prefix, dest):
    w = read_checkpoint(prefix)
    v = lambda name: w[name + '/.ATTRIBUTES/VARIABLE_VALUE']
    parts = []
    for i in range(4):
        conv = 'layer_with_weights-0/layer_with_weights-%d' % (2 * i)
        bn = 'layer_with_weights-0/layer_with_weights-%d' % (2 * i + 1)
        scale = v(bn + '/gamma') / np.sqrt(v(bn + '/moving_variance') + 1e-3)
        shift = v(bn + '/beta') - v(bn + '/moving_mean') * scale
        parts += [v(conv + '/kernel'), v(conv + '/bias'), scale, shift]
    for i in range(1, 4):
        for direction in ('forward_layer', 'backward_layer'):
            cell = 'layer_with_weights-%d/%s/cell' % (i, direction)
            bias = v(cell + '/bias')
            parts += [v(cell + '/kernel'), v(cell + '/recurrent_kernel'), bias[0], bias[1]]
    parts += [v('layer_with_weights-4/kernel'), v('layer_with_weights-4/bias')]
    flat = np.concatenate([np.asarray(p, '<f4').ravel() for p in parts])
    with open(dest, 'wb') as f:
        f.write(b'ADTOFv1\0')
        f.write(flat.tobytes())
    print('%s: %d weights, %d bytes' % (dest, flat.size, 8 + flat.nbytes))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
