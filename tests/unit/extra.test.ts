import { Buffer } from 'node:buffer'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { decodeExtra } from '../../src/engine/files/extra'
import { encodeImage } from '../../src/engine/files/image'

function concat(...chunks: (number[] | string | Uint8Array)[]) {
  return Buffer.concat(
    chunks.map((chunk) =>
      typeof chunk === 'string' ? Buffer.from(chunk, 'ascii') : Buffer.from(chunk),
    ),
  )
}

function rgb(bytes: Uint8Array, name = 'example.bin') {
  const result = decodeExtra(bytes, name)
  expect(result).not.toBeNull()
  return [...result!.pixels]
}

function psd(rle: boolean, layers = 0) {
  const header = Buffer.alloc(26)
  header.write('8BPS')
  header.writeUInt16BE(1, 4)
  header.writeUInt16BE(4, 12)
  header.writeUInt32BE(2, 14)
  header.writeUInt32BE(2, 18)
  header.writeUInt16BE(8, 22)
  header.writeUInt16BE(3, 24)
  const blocks = concat(
    [0, 0, 0, 0],
    [0, 0, 0, 2, 99, 0],
    layers
      ? [0, 0, 0, 10, 0, 0, 0, 2, (layers >> 8) & 255, layers & 255, 0, 0, 0, 0]
      : [0, 0, 0, 0],
  )
  const image = rle
    ? concat(
        [0, 1],
        [0, 3, 0, 2, 0, 3, 0, 3, 0, 3, 0, 3, 0, 3, 0, 3],
        [1, 7, 9, 255, 3, 1, 1, 2, 1, 3, 4, 128, 255, 4, 1, 6, 8, 1, 128, 0, 1, 255, 1],
      )
    : concat([0, 0], [7, 9, 3, 3, 1, 2, 3, 4, 4, 4, 6, 8, 128, 0, 255, 1])
  return concat(header, blocks, image)
}

function tga(type: number, depth: number, desc: number, pixels: number[], width = 2, height = 2) {
  const h = Buffer.alloc(18)
  h[2] = type
  h[16] = depth
  h[17] = desc
  h.writeUInt16LE(width, 12)
  h.writeUInt16LE(height, 14)
  return concat(h, pixels)
}

function qoi(width: number, chunks: number[]) {
  const h = Buffer.alloc(14)
  h.write('qoif')
  h.writeUInt32BE(width, 4)
  h.writeUInt32BE(1, 8)
  h[12] = 4
  return concat(h, chunks, [0, 0, 0, 0, 0, 0, 0, 1])
}

describe('PSD composto RGB de 8 bits', () => {
  it.each([false, true])('decodifica os planos e o alfa com RLE=%s', (rle) => {
    const expected = [7, 1, 4, 128, 9, 2, 4, 0, 3, 3, 6, 255, 3, 4, 8, 1]
    expect(rgb(psd(rle))).toEqual(expected)
    expect(rgb(psd(rle, -1))).toEqual(expected)
    // A positive layer count reserves the fourth plane for a separate channel.
    expect(rgb(psd(rle, 1))).toEqual(expected.map((n, i) => (i % 4 === 3 ? 255 : n)))
  })
  it('reduz RGB de 16 bits para 8 e rejeita planos truncados', () => {
    const header = psd(false).subarray(0, 42)
    header.writeUInt16BE(16, 22)
    header.writeUInt16BE(3, 12)
    const planes = Buffer.from([0, 0, 0x80, 0, 0xff, 0xff, 0x55, 0x55])
    const full = Buffer.concat([header, planes, planes, planes])
    expect(rgb(full)).toEqual([
      0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255, 85, 85, 85, 255,
    ])
    expect(decodeExtra(full.subarray(0, -1), 'x.psd')).toBeNull()
  })
  it('adiciona alfa opaco em RGB e recusa PSB, CMYK, ZIP e planos de 16 bits incompletos', () => {
    const image = psd(false).subarray(0, -4)
    image.writeUInt16BE(3, 12)
    expect(rgb(image).filter((_, i) => i % 4 === 3)).toEqual([255, 255, 255, 255])
    for (const [offset, value] of [
      [4, 2],
      [24, 4],
      [40, 2],
      [22, 16],
      [12, 1],
    ]) {
      const bad = Buffer.from(image)
      bad.writeUInt16BE(value, offset)
      expect(decodeExtra(bad, 'x.psd')).toBeNull()
    }
  })
  it('bloqueia seções truncadas, contagens de linha inválidas e PackBits acima da largura', () => {
    for (const [offset, value] of [
      [26, 255],
      [42, 255],
      [58, 4],
      [58, 250],
      [58, 128],
    ]) {
      const bad = psd(true)
      bad[offset] = value
      expect(decodeExtra(bad, 'x.psd')).toBeNull()
    }
  })
})

describe('Truevision TGA', () => {
  it('corrige origem inferior direita, BGR e transparência', () => {
    const image = tga(2, 32, 24, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    expect(rgb(image, 'X.TGA')).toEqual([15, 14, 13, 16, 11, 10, 9, 12, 7, 6, 5, 8, 3, 2, 1, 4])
    expect(decodeExtra(image, 'x.png')).toBeNull()
    const tagged = concat(image, Buffer.alloc(8), 'TRUEVISION-XFILE.\0')
    expect(rgb(tagged)).toEqual(rgb(image, 'x.tga'))
  })
  it('combina pacotes repetidos e literais, inclusive em tons de cinza', () => {
    const image = tga(10, 24, 32, [129, 30, 20, 10, 1, 3, 2, 1, 6, 5, 4])
    expect(rgb(image, 'x.tga')).toEqual([
      10, 20, 30, 255, 10, 20, 30, 255, 1, 2, 3, 255, 4, 5, 6, 255,
    ])
    expect(rgb(tga(11, 16, 40, [129, 100, 22], 2, 1), 'x.tga')).toEqual([
      100, 100, 100, 22, 100, 100, 100, 22,
    ])
    expect(decodeExtra(tga(10, 24, 32, [132, 30, 20, 10]), 'x.tga')).toBeNull()
  })
  it('expande cores de 5 bits e índices de paleta com deslocamento inicial', () => {
    expect(rgb(tga(2, 16, 33, [0, 252, 31, 0], 2, 1), 'x.tga')).toEqual([
      255, 0, 0, 255, 0, 0, 255, 0,
    ])
    const image = tga(1, 8, 32, [10, 11, 12, 30, 31, 32, 6, 5], 2, 1)
    image[1] = 1
    image[3] = 5
    image[5] = 2
    image[7] = 24
    expect(rgb(image, 'palette.tga')).toEqual([32, 31, 30, 255, 12, 11, 10, 255])
    image[image.length - 1] = 4
    expect(decodeExtra(image, 'palette.tga')).toBeNull()
  })
})

describe('Quite OK Image', () => {
  it('interpreta RGB, RGBA, diff, luma, repetição e índice com aritmética circular', () => {
    const idx = (1 * 3 + 2 * 5 + 3 * 7 + 4 * 11) % 64
    const image = qoi(7, [255, 1, 2, 3, 4, 254, 0, 200, 30, 0x4b, 0xa3, 0x79, 0xc1, idx])
    expect(rgb(image)).toEqual([
      1, 2, 3, 4, 0, 200, 30, 4, 254, 200, 31, 4, 0, 203, 35, 4, 0, 203, 35, 4, 0, 203, 35, 4, 1, 2,
      3, 4,
    ])
  })
  it('não lê o marcador final como dados de cor nem aceita sequências acima do tamanho', () => {
    for (const ops of [[255, 1, 2, 3], [192, 192], [193], [160], [254, 1], []]) {
      expect(decodeExtra(qoi(1, ops), 'x.qoi')).toBeNull()
    }
    const wrong = qoi(1, [192])
    wrong[wrong.length - 1] = 0
    expect(decodeExtra(wrong, 'x.qoi')).toBeNull()
  })
})

describe('Netpbm', () => {
  it('aceita comentários e escala amostras de texto P2/P3', () => {
    expect(rgb(concat('P2\n# test\n2 1\n100\n0 # black\n50'))).toEqual([
      0, 0, 0, 255, 128, 128, 128, 255,
    ])
    expect(rgb(concat('P3 1 1 15\n 1 8 15\n'))).toEqual([17, 136, 255, 255])
  })
  it('mantém espaços, # e quebras na primeira amostra de P5/P6 e lê 16 bits big endian', () => {
    expect(rgb(concat('P6 1 1 255\n', [32, 35, 10]))).toEqual([32, 35, 10, 255])
    expect(rgb(concat('P5\r\n2 1\r\n65535\r\n', [128, 0, 255, 255]))).toEqual([
      128, 128, 128, 255, 255, 255, 255, 255,
    ])
  })
  it('distingue preto e branco em PBM e ignora o preenchimento de cada linha', () => {
    const plain = rgb(concat('P1 2 2\n0 1\n1 0'))
    expect(plain).toEqual([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255])
    expect(rgb(concat('P4 2 2\n', [127, 128]))).toEqual(plain)
  })
  it('rejeita amostras inválidas e cabeçalhos incompletos', () => {
    for (const text of [
      'P2 2 1 255 1',
      'P2 1 1 0 1',
      'P2 1 1 9 10',
      'P3 -2 2 7 0',
      'P5 1 1 128\n',
      'P6 1 1 65536\n',
    ]) {
      expect(decodeExtra(concat(text), 'x.pnm')).toBeNull()
    }
  })
})

describe('TIFF do PinceLab', () => {
  it.each([
    [2, 1],
    [512, 13],
    [4096, 3],
  ])('preserva todos os canais de %i × %i após exportar', async (w, h) => {
    const pixels = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i * 73 + 11) % 256)
    const data = await encodeImage(pixels, w, h, 'tiff')
    const decoded = decodeExtra(data, 'x.tiff')!
    expect([decoded.width, decoded.height]).toEqual([w, h])
    expect(Buffer.from(decoded.pixels).equals(Buffer.from(pixels))).toBe(true)
    expect(decodeExtra(data.subarray(0, -1), 'x.tiff')).toBeNull()
  })
  it('recusa diretórios ou faixas fora do arquivo e devolve TIFF comprimido ao sistema', async () => {
    const bytes = await encodeImage(new Uint8ClampedArray(16), 2, 2, 'tiff')
    for (const [offset, value] of [
      [4, 99999],
      [10 + 5 * 12 + 8, 99999],
      [10 + 3 * 12 + 8, 5],
      [10 + 8 * 12 + 8, 0],
    ]) {
      const malformed = bytes.slice()
      new DataView(malformed.buffer).setUint32(offset, value, true)
      expect(decodeExtra(malformed, 'x.tif')).toBeNull()
    }
  })
})

describe('limites dos importadores', () => {
  it('não aceita prefixos truncados de arquivos binários nem extensões aleatórias', () => {
    for (const data of [
      psd(false),
      psd(true),
      tga(2, 24, 32, Array(12).fill(255)),
      qoi(1, [254, 1, 2, 3]),
      concat('P6 1 1 255\n', [1, 2, 3]),
    ]) {
      for (let end = 0; end < data.length; end++) {
        const name = data[2] === 2 ? 'x.tga' : 'x.bin'
        expect(decodeExtra(data.subarray(0, end), name)).toBeNull()
      }
    }
    expect(decodeExtra(concat('unrelated file'), 'x.psd')).toBeNull()
    const valid = concat('P5 1 1 255\n', [75])
    const nested = concat([3, 5, 8], valid, [9]).subarray(3, -1)
    expect(rgb(nested)).toEqual([75, 75, 75, 255])
  })
  it('recusa dimensões e alocações acima dos limites antes de criar a saída', () => {
    for (const [w, h] of [
      [0, 1],
      [8193, 1],
      [1, 8193],
      [8192, 4097],
    ]) {
      const file = qoi(w, [192])
      file.writeUInt32BE(h, 8)
      expect(decodeExtra(file, 'x.qoi')).toBeNull()
    }
    const over = new Uint8Array(128 * 1024 * 1024 + 1)
    over.set(concat('P5 1 1 255\n', [20]))
    expect(decodeExtra(over, 'large.pgm')).toBeNull()
  })
  it('encerra a leitura de cabeçalhos incompletos sem lançar exceções', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 80 }), (data) => {
        for (const magic of ['qoif', '8BPS', 'II*\0', 'P5 ', 'P3 ']) {
          expect(() => decodeExtra(concat(magic, data), 'a.bin')).not.toThrow()
        }
      }),
    )
  })
})
