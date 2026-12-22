(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wire/varint.js
  function varint64read() {
    let lowBits = 0;
    let highBits = 0;
    for (let shift = 0; shift < 28; shift += 7) {
      let b = this.buf[this.pos++];
      lowBits |= (b & 127) << shift;
      if ((b & 128) == 0) {
        this.assertBounds();
        return [lowBits, highBits];
      }
    }
    let middleByte = this.buf[this.pos++];
    lowBits |= (middleByte & 15) << 28;
    highBits = (middleByte & 112) >> 4;
    if ((middleByte & 128) == 0) {
      this.assertBounds();
      return [lowBits, highBits];
    }
    for (let shift = 3; shift <= 31; shift += 7) {
      let b = this.buf[this.pos++];
      highBits |= (b & 127) << shift;
      if ((b & 128) == 0) {
        this.assertBounds();
        return [lowBits, highBits];
      }
    }
    throw new Error("invalid varint");
  }
  function varint64write(lo, hi, bytes) {
    for (let i = 0; i < 28; i = i + 7) {
      const shift = lo >>> i;
      const hasNext = !(shift >>> 7 == 0 && hi == 0);
      const byte = (hasNext ? shift | 128 : shift) & 255;
      bytes.push(byte);
      if (!hasNext) {
        return;
      }
    }
    const splitBits = lo >>> 28 & 15 | (hi & 7) << 4;
    const hasMoreBits = !(hi >> 3 == 0);
    bytes.push((hasMoreBits ? splitBits | 128 : splitBits) & 255);
    if (!hasMoreBits) {
      return;
    }
    for (let i = 3; i < 31; i = i + 7) {
      const shift = hi >>> i;
      const hasNext = !(shift >>> 7 == 0);
      const byte = (hasNext ? shift | 128 : shift) & 255;
      bytes.push(byte);
      if (!hasNext) {
        return;
      }
    }
    bytes.push(hi >>> 31 & 1);
  }
  var TWO_PWR_32_DBL = 4294967296;
  function int64FromString(dec) {
    const minus = dec[0] === "-";
    if (minus) {
      dec = dec.slice(1);
    }
    const base = 1e6;
    let lowBits = 0;
    let highBits = 0;
    function add1e6digit(begin, end) {
      const digit1e6 = Number(dec.slice(begin, end));
      highBits *= base;
      lowBits = lowBits * base + digit1e6;
      if (lowBits >= TWO_PWR_32_DBL) {
        highBits = highBits + (lowBits / TWO_PWR_32_DBL | 0);
        lowBits = lowBits % TWO_PWR_32_DBL;
      }
    }
    add1e6digit(-24, -18);
    add1e6digit(-18, -12);
    add1e6digit(-12, -6);
    add1e6digit(-6);
    return minus ? negate(lowBits, highBits) : newBits(lowBits, highBits);
  }
  function int64ToString(lo, hi) {
    let bits = newBits(lo, hi);
    const negative = bits.hi & 2147483648;
    if (negative) {
      bits = negate(bits.lo, bits.hi);
    }
    const result = uInt64ToString(bits.lo, bits.hi);
    return negative ? "-" + result : result;
  }
  function uInt64ToString(lo, hi) {
    ({ lo, hi } = toUnsigned(lo, hi));
    if (hi <= 2097151) {
      return String(TWO_PWR_32_DBL * hi + lo);
    }
    const low = lo & 16777215;
    const mid = (lo >>> 24 | hi << 8) & 16777215;
    const high = hi >> 16 & 65535;
    let digitA = low + mid * 6777216 + high * 6710656;
    let digitB = mid + high * 8147497;
    let digitC = high * 2;
    const base = 1e7;
    if (digitA >= base) {
      digitB += Math.floor(digitA / base);
      digitA %= base;
    }
    if (digitB >= base) {
      digitC += Math.floor(digitB / base);
      digitB %= base;
    }
    return digitC.toString() + decimalFrom1e7WithLeadingZeros(digitB) + decimalFrom1e7WithLeadingZeros(digitA);
  }
  function toUnsigned(lo, hi) {
    return { lo: lo >>> 0, hi: hi >>> 0 };
  }
  function newBits(lo, hi) {
    return { lo: lo | 0, hi: hi | 0 };
  }
  function negate(lowBits, highBits) {
    highBits = ~highBits;
    if (lowBits) {
      lowBits = ~lowBits + 1;
    } else {
      highBits += 1;
    }
    return newBits(lowBits, highBits);
  }
  var decimalFrom1e7WithLeadingZeros = (digit1e7) => {
    const partial = String(digit1e7);
    return "0000000".slice(partial.length) + partial;
  };
  function varint32write(value, bytes) {
    if (value >= 0) {
      while (value > 127) {
        bytes.push(value & 127 | 128);
        value = value >>> 7;
      }
      bytes.push(value);
    } else {
      for (let i = 0; i < 9; i++) {
        bytes.push(value & 127 | 128);
        value = value >> 7;
      }
      bytes.push(1);
    }
  }
  function varint32read() {
    let b = this.buf[this.pos++];
    let result = b & 127;
    if ((b & 128) == 0) {
      this.assertBounds();
      return result;
    }
    b = this.buf[this.pos++];
    result |= (b & 127) << 7;
    if ((b & 128) == 0) {
      this.assertBounds();
      return result;
    }
    b = this.buf[this.pos++];
    result |= (b & 127) << 14;
    if ((b & 128) == 0) {
      this.assertBounds();
      return result;
    }
    b = this.buf[this.pos++];
    result |= (b & 127) << 21;
    if ((b & 128) == 0) {
      this.assertBounds();
      return result;
    }
    b = this.buf[this.pos++];
    result |= (b & 15) << 28;
    for (let readBytes = 5; (b & 128) !== 0 && readBytes < 10; readBytes++)
      b = this.buf[this.pos++];
    if ((b & 128) != 0)
      throw new Error("invalid varint");
    this.assertBounds();
    return result >>> 0;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/proto-int64.js
  var protoInt64 = /* @__PURE__ */ makeInt64Support();
  function makeInt64Support() {
    const dv = new DataView(new ArrayBuffer(8));
    const ok = typeof BigInt === "function" && typeof dv.getBigInt64 === "function" && typeof dv.getBigUint64 === "function" && typeof dv.setBigInt64 === "function" && typeof dv.setBigUint64 === "function" && (!!globalThis.Deno || !!globalThis.Bun || typeof process != "object" || typeof process.env != "object" || process.env.BUF_BIGINT_DISABLE !== "1");
    if (ok) {
      const MIN = BigInt("-9223372036854775808");
      const MAX = BigInt("9223372036854775807");
      const UMIN = BigInt("0");
      const UMAX = BigInt("18446744073709551615");
      return {
        zero: BigInt(0),
        supported: true,
        parse(value) {
          const bi = typeof value == "bigint" ? value : BigInt(value);
          if (bi > MAX || bi < MIN) {
            throw new Error(`invalid int64: ${value}`);
          }
          return bi;
        },
        uParse(value) {
          const bi = typeof value == "bigint" ? value : BigInt(value);
          if (bi > UMAX || bi < UMIN) {
            throw new Error(`invalid uint64: ${value}`);
          }
          return bi;
        },
        enc(value) {
          dv.setBigInt64(0, this.parse(value), true);
          return {
            lo: dv.getInt32(0, true),
            hi: dv.getInt32(4, true)
          };
        },
        uEnc(value) {
          dv.setBigInt64(0, this.uParse(value), true);
          return {
            lo: dv.getInt32(0, true),
            hi: dv.getInt32(4, true)
          };
        },
        dec(lo, hi) {
          dv.setInt32(0, lo, true);
          dv.setInt32(4, hi, true);
          return dv.getBigInt64(0, true);
        },
        uDec(lo, hi) {
          dv.setInt32(0, lo, true);
          dv.setInt32(4, hi, true);
          return dv.getBigUint64(0, true);
        }
      };
    }
    return {
      zero: "0",
      supported: false,
      parse(value) {
        if (typeof value != "string") {
          value = value.toString();
        }
        assertInt64String(value);
        return value;
      },
      uParse(value) {
        if (typeof value != "string") {
          value = value.toString();
        }
        assertUInt64String(value);
        return value;
      },
      enc(value) {
        if (typeof value != "string") {
          value = value.toString();
        }
        assertInt64String(value);
        return int64FromString(value);
      },
      uEnc(value) {
        if (typeof value != "string") {
          value = value.toString();
        }
        assertUInt64String(value);
        return int64FromString(value);
      },
      dec(lo, hi) {
        return int64ToString(lo, hi);
      },
      uDec(lo, hi) {
        return uInt64ToString(lo, hi);
      }
    };
  }
  function assertInt64String(value) {
    if (!/^-?[0-9]+$/.test(value)) {
      throw new Error("invalid int64: " + value);
    }
  }
  function assertUInt64String(value) {
    if (!/^[0-9]+$/.test(value)) {
      throw new Error("invalid uint64: " + value);
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wire/text-encoding.js
  var symbol = Symbol.for("@bufbuild/protobuf/text-encoding");
  function configureTextEncoding(textEncoding) {
    globalThis[symbol] = textEncoding;
  }
  function getTextEncoding() {
    if (globalThis[symbol] == void 0) {
      const te = new globalThis.TextEncoder();
      const td = new globalThis.TextDecoder();
      let tdStrict;
      globalThis[symbol] = {
        encodeUtf8(text) {
          return te.encode(text);
        },
        decodeUtf8(bytes, strict) {
          if (strict) {
            if (tdStrict === void 0) {
              tdStrict = new globalThis.TextDecoder("utf-8", { fatal: true });
            }
            return tdStrict.decode(bytes);
          }
          return td.decode(bytes);
        },
        checkUtf8(text) {
          try {
            encodeURIComponent(text);
            return true;
          } catch (_) {
            return false;
          }
        }
      };
    }
    return globalThis[symbol];
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wire/binary-encoding.js
  var WireType;
  (function(WireType2) {
    WireType2[WireType2["Varint"] = 0] = "Varint";
    WireType2[WireType2["Bit64"] = 1] = "Bit64";
    WireType2[WireType2["LengthDelimited"] = 2] = "LengthDelimited";
    WireType2[WireType2["StartGroup"] = 3] = "StartGroup";
    WireType2[WireType2["EndGroup"] = 4] = "EndGroup";
    WireType2[WireType2["Bit32"] = 5] = "Bit32";
  })(WireType || (WireType = {}));
  var FLOAT32_MAX = 34028234663852886e22;
  var FLOAT32_MIN = -34028234663852886e22;
  var UINT32_MAX = 4294967295;
  var INT32_MAX = 2147483647;
  var INT32_MIN = -2147483648;
  var BinaryWriter = class {
    constructor(encodeUtf8 = getTextEncoding().encodeUtf8) {
      this.encodeUtf8 = encodeUtf8;
      this.stack = [];
      this.chunks = [];
      this.buf = [];
    }
    /**
     * Return all bytes written and reset this writer.
     */
    finish() {
      if (this.buf.length) {
        this.chunks.push(new Uint8Array(this.buf));
        this.buf = [];
      }
      let len = 0;
      for (let i = 0; i < this.chunks.length; i++)
        len += this.chunks[i].length;
      let bytes = new Uint8Array(len);
      let offset = 0;
      for (let i = 0; i < this.chunks.length; i++) {
        bytes.set(this.chunks[i], offset);
        offset += this.chunks[i].length;
      }
      this.chunks = [];
      return bytes;
    }
    /**
     * Start a new fork for length-delimited data like a message
     * or a packed repeated field.
     *
     * Must be joined later with `join()`.
     */
    fork() {
      this.stack.push({ chunks: this.chunks, buf: this.buf });
      this.chunks = [];
      this.buf = [];
      return this;
    }
    /**
     * Join the last fork. Write its length and bytes, then
     * return to the previous state.
     */
    join() {
      let chunk = this.finish();
      let prev = this.stack.pop();
      if (!prev)
        throw new Error("invalid state, fork stack empty");
      this.chunks = prev.chunks;
      this.buf = prev.buf;
      this.uint32(chunk.byteLength);
      return this.raw(chunk);
    }
    /**
     * Writes a tag (field number and wire type).
     *
     * Equivalent to `uint32( (fieldNo << 3 | type) >>> 0 )`.
     *
     * Generated code should compute the tag ahead of time and call `uint32()`.
     */
    tag(fieldNo, type) {
      return this.uint32((fieldNo << 3 | type) >>> 0);
    }
    /**
     * Write a chunk of raw bytes.
     */
    raw(chunk) {
      if (this.buf.length) {
        this.chunks.push(new Uint8Array(this.buf));
        this.buf = [];
      }
      this.chunks.push(chunk);
      return this;
    }
    /**
     * Write a `uint32` value, an unsigned 32 bit varint.
     */
    uint32(value) {
      assertUInt32(value);
      while (value > 127) {
        this.buf.push(value & 127 | 128);
        value = value >>> 7;
      }
      this.buf.push(value);
      return this;
    }
    /**
     * Write a `int32` value, a signed 32 bit varint.
     */
    int32(value) {
      assertInt32(value);
      varint32write(value, this.buf);
      return this;
    }
    /**
     * Write a `bool` value, a varint.
     */
    bool(value) {
      this.buf.push(value ? 1 : 0);
      return this;
    }
    /**
     * Write a `bytes` value, length-delimited arbitrary data.
     */
    bytes(value) {
      this.uint32(value.byteLength);
      return this.raw(value);
    }
    /**
     * Write a `string` value, length-delimited data converted to UTF-8 text.
     */
    string(value) {
      let chunk = this.encodeUtf8(value);
      this.uint32(chunk.byteLength);
      return this.raw(chunk);
    }
    /**
     * Write a `float` value, 32-bit floating point number.
     */
    float(value) {
      assertFloat32(value);
      let chunk = new Uint8Array(4);
      new DataView(chunk.buffer).setFloat32(0, value, true);
      return this.raw(chunk);
    }
    /**
     * Write a `double` value, a 64-bit floating point number.
     */
    double(value) {
      let chunk = new Uint8Array(8);
      new DataView(chunk.buffer).setFloat64(0, value, true);
      return this.raw(chunk);
    }
    /**
     * Write a `fixed32` value, an unsigned, fixed-length 32-bit integer.
     */
    fixed32(value) {
      assertUInt32(value);
      let chunk = new Uint8Array(4);
      new DataView(chunk.buffer).setUint32(0, value, true);
      return this.raw(chunk);
    }
    /**
     * Write a `sfixed32` value, a signed, fixed-length 32-bit integer.
     */
    sfixed32(value) {
      assertInt32(value);
      let chunk = new Uint8Array(4);
      new DataView(chunk.buffer).setInt32(0, value, true);
      return this.raw(chunk);
    }
    /**
     * Write a `sint32` value, a signed, zigzag-encoded 32-bit varint.
     */
    sint32(value) {
      assertInt32(value);
      value = (value << 1 ^ value >> 31) >>> 0;
      varint32write(value, this.buf);
      return this;
    }
    /**
     * Write a `sfixed64` value, a signed, fixed-length 64-bit integer.
     */
    sfixed64(value) {
      let chunk = new Uint8Array(8), view = new DataView(chunk.buffer), tc = protoInt64.enc(value);
      view.setInt32(0, tc.lo, true);
      view.setInt32(4, tc.hi, true);
      return this.raw(chunk);
    }
    /**
     * Write a `fixed64` value, an unsigned, fixed-length 64 bit integer.
     */
    fixed64(value) {
      let chunk = new Uint8Array(8), view = new DataView(chunk.buffer), tc = protoInt64.uEnc(value);
      view.setInt32(0, tc.lo, true);
      view.setInt32(4, tc.hi, true);
      return this.raw(chunk);
    }
    /**
     * Write a `int64` value, a signed 64-bit varint.
     */
    int64(value) {
      let tc = protoInt64.enc(value);
      varint64write(tc.lo, tc.hi, this.buf);
      return this;
    }
    /**
     * Write a `sint64` value, a signed, zig-zag-encoded 64-bit varint.
     */
    sint64(value) {
      const tc = protoInt64.enc(value), sign = tc.hi >> 31, lo = tc.lo << 1 ^ sign, hi = (tc.hi << 1 | tc.lo >>> 31) ^ sign;
      varint64write(lo, hi, this.buf);
      return this;
    }
    /**
     * Write a `uint64` value, an unsigned 64-bit varint.
     */
    uint64(value) {
      const tc = protoInt64.uEnc(value);
      varint64write(tc.lo, tc.hi, this.buf);
      return this;
    }
  };
  var BinaryReader = class {
    constructor(buf, decodeUtf8 = getTextEncoding().decodeUtf8) {
      this.decodeUtf8 = decodeUtf8;
      this.varint64 = varint64read;
      this.uint32 = varint32read;
      this.buf = buf;
      this.len = buf.length;
      this.pos = 0;
      this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    /**
     * Reads a tag - field number and wire type. Tags are uint32 varints; values
     * that do not fit in uint32 are rejected.
     */
    tag() {
      const start = this.pos;
      const tag = this.uint32();
      const bytesRead = this.pos - start;
      if (bytesRead > 5 || bytesRead == 5 && this.buf[this.pos - 1] > 15) {
        throw new Error("illegal tag: varint overflows uint32");
      }
      const fieldNo = tag >>> 3;
      const wireType = tag & 7;
      if (fieldNo <= 0 || wireType > 5) {
        throw new Error("illegal tag: field no " + fieldNo + " wire type " + wireType);
      }
      return [fieldNo, wireType];
    }
    /**
     * Skip one element and return the skipped data.
     *
     * When skipping StartGroup, provide the tags field number to check for
     * matching field number in the EndGroup tag. Recursion into nested groups
     * is guarded by the `recursionLimit` argument: When the limit is reached,
     * this method throws.
     */
    skip(wireType, fieldNo, recursionLimit = 100) {
      let start = this.pos;
      switch (wireType) {
        case WireType.Varint:
          while (this.buf[this.pos++] & 128) {
          }
          break;
        // @ts-ignore TS7029: Fallthrough case in switch -- ignore instead of expect-error for compiler settings without noFallthroughCasesInSwitch: true
        case WireType.Bit64:
          this.pos += 4;
        case WireType.Bit32:
          this.pos += 4;
          break;
        case WireType.LengthDelimited:
          let len = this.uint32();
          this.pos += len;
          break;
        case WireType.StartGroup:
          if (recursionLimit <= 0) {
            throw new Error("maximum recursion depth reached");
          }
          for (; ; ) {
            const [fn, wt] = this.tag();
            if (wt === WireType.EndGroup) {
              if (fieldNo !== void 0 && fn !== fieldNo) {
                throw new Error("invalid end group tag");
              }
              break;
            }
            this.skip(wt, fn, recursionLimit - 1);
          }
          break;
        default:
          throw new Error("cant skip wire type " + wireType);
      }
      this.assertBounds();
      return this.buf.subarray(start, this.pos);
    }
    /**
     * Throws error if position in byte array is out of range.
     */
    assertBounds() {
      if (this.pos > this.len)
        throw new RangeError("premature EOF");
    }
    /**
     * Read a `int32` field, a signed 32 bit varint.
     */
    int32() {
      return this.uint32() | 0;
    }
    /**
     * Read a `sint32` field, a signed, zigzag-encoded 32-bit varint.
     */
    sint32() {
      let zze = this.uint32();
      return zze >>> 1 ^ -(zze & 1);
    }
    /**
     * Read a `int64` field, a signed 64-bit varint.
     */
    int64() {
      return protoInt64.dec(...this.varint64());
    }
    /**
     * Read a `uint64` field, an unsigned 64-bit varint.
     */
    uint64() {
      return protoInt64.uDec(...this.varint64());
    }
    /**
     * Read a `sint64` field, a signed, zig-zag-encoded 64-bit varint.
     */
    sint64() {
      let [lo, hi] = this.varint64();
      let s = -(lo & 1);
      lo = (lo >>> 1 | (hi & 1) << 31) ^ s;
      hi = hi >>> 1 ^ s;
      return protoInt64.dec(lo, hi);
    }
    /**
     * Read a `bool` field, a variant.
     */
    bool() {
      let [lo, hi] = this.varint64();
      return lo !== 0 || hi !== 0;
    }
    /**
     * Read a `fixed32` field, an unsigned, fixed-length 32-bit integer.
     */
    fixed32() {
      return this.view.getUint32((this.pos += 4) - 4, true);
    }
    /**
     * Read a `sfixed32` field, a signed, fixed-length 32-bit integer.
     */
    sfixed32() {
      return this.view.getInt32((this.pos += 4) - 4, true);
    }
    /**
     * Read a `fixed64` field, an unsigned, fixed-length 64 bit integer.
     */
    fixed64() {
      return protoInt64.uDec(this.sfixed32(), this.sfixed32());
    }
    /**
     * Read a `fixed64` field, a signed, fixed-length 64-bit integer.
     */
    sfixed64() {
      return protoInt64.dec(this.sfixed32(), this.sfixed32());
    }
    /**
     * Read a `float` field, 32-bit floating point number.
     */
    float() {
      return this.view.getFloat32((this.pos += 4) - 4, true);
    }
    /**
     * Read a `double` field, a 64-bit floating point number.
     */
    double() {
      return this.view.getFloat64((this.pos += 8) - 8, true);
    }
    /**
     * Read a `bytes` field, length-delimited arbitrary data.
     */
    bytes() {
      let len = this.uint32(), start = this.pos;
      this.pos += len;
      this.assertBounds();
      return this.buf.subarray(start, start + len);
    }
    /**
     * Read a `string` field, length-delimited data converted to UTF-8 text. If
     * `strict` is true, throw on invalid UTF-8 instead of substituting U+FFFD.
     */
    string(strict) {
      return this.decodeUtf8(this.bytes(), strict);
    }
  };
  function assertInt32(arg) {
    if (typeof arg == "string") {
      arg = Number(arg);
    } else if (typeof arg != "number") {
      throw new Error("invalid int32: " + typeof arg);
    }
    if (!Number.isInteger(arg) || arg > INT32_MAX || arg < INT32_MIN)
      throw new Error("invalid int32: " + arg);
  }
  function assertUInt32(arg) {
    if (typeof arg == "string") {
      arg = Number(arg);
    } else if (typeof arg != "number") {
      throw new Error("invalid uint32: " + typeof arg);
    }
    if (!Number.isInteger(arg) || arg > UINT32_MAX || arg < 0)
      throw new Error("invalid uint32: " + arg);
  }
  function assertFloat32(arg) {
    if (typeof arg == "string") {
      const o = arg;
      arg = Number(arg);
      if (Number.isNaN(arg) && o !== "NaN") {
        throw new Error("invalid float32: " + o);
      }
    } else if (typeof arg != "number") {
      throw new Error("invalid float32: " + typeof arg);
    }
    if (Number.isFinite(arg) && (arg > FLOAT32_MAX || arg < FLOAT32_MIN))
      throw new Error("invalid float32: " + arg);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wire/base64-encoding.js
  function base64Decode(base64Str) {
    const table = getDecodeTable();
    let es = base64Str.length * 3 / 4;
    if (base64Str[base64Str.length - 2] == "=")
      es -= 2;
    else if (base64Str[base64Str.length - 1] == "=")
      es -= 1;
    let bytes = new Uint8Array(es), bytePos = 0, groupPos = 0, b, p = 0;
    for (let i = 0; i < base64Str.length; i++) {
      b = table[base64Str.charCodeAt(i)];
      if (b === void 0) {
        switch (base64Str[i]) {
          // @ts-ignore TS7029: Fallthrough case in switch -- ignore instead of expect-error for compiler settings without noFallthroughCasesInSwitch: true
          case "=":
            groupPos = 0;
          // reset state when padding found
          case "\n":
          case "\r":
          case "	":
          case " ":
            continue;
          // skip white-space, and padding
          default:
            throw Error("invalid base64 string");
        }
      }
      switch (groupPos) {
        case 0:
          p = b;
          groupPos = 1;
          break;
        case 1:
          bytes[bytePos++] = p << 2 | (b & 48) >> 4;
          p = b;
          groupPos = 2;
          break;
        case 2:
          bytes[bytePos++] = (p & 15) << 4 | (b & 60) >> 2;
          p = b;
          groupPos = 3;
          break;
        case 3:
          bytes[bytePos++] = (p & 3) << 6 | b;
          groupPos = 0;
          break;
      }
    }
    if (groupPos == 1)
      throw Error("invalid base64 string");
    return bytes.subarray(0, bytePos);
  }
  var encodeTableStd;
  var encodeTableUrl;
  var decodeTable;
  function getEncodeTable(encoding) {
    if (!encodeTableStd) {
      encodeTableStd = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".split("");
      encodeTableUrl = encodeTableStd.slice(0, -2).concat("-", "_");
    }
    return encoding == "url" ? (
      // biome-ignore lint/style/noNonNullAssertion: TS fails to narrow down
      encodeTableUrl
    ) : encodeTableStd;
  }
  function getDecodeTable() {
    if (!decodeTable) {
      decodeTable = [];
      const encodeTable = getEncodeTable("std");
      for (let i = 0; i < encodeTable.length; i++)
        decodeTable[encodeTable[i].charCodeAt(0)] = i;
      decodeTable["-".charCodeAt(0)] = encodeTable.indexOf("+");
      decodeTable["_".charCodeAt(0)] = encodeTable.indexOf("/");
    }
    return decodeTable;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/descriptors.js
  var ScalarType;
  (function(ScalarType2) {
    ScalarType2[ScalarType2["DOUBLE"] = 1] = "DOUBLE";
    ScalarType2[ScalarType2["FLOAT"] = 2] = "FLOAT";
    ScalarType2[ScalarType2["INT64"] = 3] = "INT64";
    ScalarType2[ScalarType2["UINT64"] = 4] = "UINT64";
    ScalarType2[ScalarType2["INT32"] = 5] = "INT32";
    ScalarType2[ScalarType2["FIXED64"] = 6] = "FIXED64";
    ScalarType2[ScalarType2["FIXED32"] = 7] = "FIXED32";
    ScalarType2[ScalarType2["BOOL"] = 8] = "BOOL";
    ScalarType2[ScalarType2["STRING"] = 9] = "STRING";
    ScalarType2[ScalarType2["BYTES"] = 12] = "BYTES";
    ScalarType2[ScalarType2["UINT32"] = 13] = "UINT32";
    ScalarType2[ScalarType2["SFIXED32"] = 15] = "SFIXED32";
    ScalarType2[ScalarType2["SFIXED64"] = 16] = "SFIXED64";
    ScalarType2[ScalarType2["SINT32"] = 17] = "SINT32";
    ScalarType2[ScalarType2["SINT64"] = 18] = "SINT64";
  })(ScalarType || (ScalarType = {}));

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wire/text-format.js
  function parseTextFormatEnumValue(descEnum, value) {
    const enumValue = descEnum.values.find((v) => v.name === value);
    if (!enumValue) {
      throw new Error(`cannot parse ${descEnum} default value: ${value}`);
    }
    return enumValue.number;
  }
  function parseTextFormatScalarValue(type, value) {
    switch (type) {
      case ScalarType.STRING:
        return value;
      case ScalarType.BYTES: {
        const u = unescapeBytesDefaultValue(value);
        if (u === false) {
          throw new Error(`cannot parse ${ScalarType[type]} default value: ${value}`);
        }
        return u;
      }
      case ScalarType.INT64:
      case ScalarType.SFIXED64:
      case ScalarType.SINT64:
        return protoInt64.parse(value);
      case ScalarType.UINT64:
      case ScalarType.FIXED64:
        return protoInt64.uParse(value);
      case ScalarType.DOUBLE:
      case ScalarType.FLOAT:
        switch (value) {
          case "inf":
            return Number.POSITIVE_INFINITY;
          case "-inf":
            return Number.NEGATIVE_INFINITY;
          case "nan":
            return Number.NaN;
          default:
            return parseFloat(value);
        }
      case ScalarType.BOOL:
        return value === "true";
      case ScalarType.INT32:
      case ScalarType.UINT32:
      case ScalarType.SINT32:
      case ScalarType.FIXED32:
      case ScalarType.SFIXED32:
        return parseInt(value, 10);
    }
  }
  function unescapeBytesDefaultValue(str) {
    const b = [];
    const input = {
      tail: str,
      c: "",
      next() {
        if (this.tail.length == 0) {
          return false;
        }
        this.c = this.tail[0];
        this.tail = this.tail.substring(1);
        return true;
      },
      take(n) {
        if (this.tail.length >= n) {
          const r = this.tail.substring(0, n);
          this.tail = this.tail.substring(n);
          return r;
        }
        return false;
      }
    };
    while (input.next()) {
      switch (input.c) {
        case "\\":
          if (input.next()) {
            switch (input.c) {
              case "\\":
                b.push(input.c.charCodeAt(0));
                break;
              case "b":
                b.push(8);
                break;
              case "f":
                b.push(12);
                break;
              case "n":
                b.push(10);
                break;
              case "r":
                b.push(13);
                break;
              case "t":
                b.push(9);
                break;
              case "v":
                b.push(11);
                break;
              case "0":
              case "1":
              case "2":
              case "3":
              case "4":
              case "5":
              case "6":
              case "7": {
                const s = input.c;
                const t = input.take(2);
                if (t === false) {
                  return false;
                }
                const n = parseInt(s + t, 8);
                if (Number.isNaN(n)) {
                  return false;
                }
                b.push(n);
                break;
              }
              case "x": {
                const s = input.c;
                const t = input.take(2);
                if (t === false) {
                  return false;
                }
                const n = parseInt(s + t, 16);
                if (Number.isNaN(n)) {
                  return false;
                }
                b.push(n);
                break;
              }
              case "u": {
                const s = input.c;
                const t = input.take(4);
                if (t === false) {
                  return false;
                }
                const n = parseInt(s + t, 16);
                if (Number.isNaN(n)) {
                  return false;
                }
                const chunk = new Uint8Array(4);
                const view = new DataView(chunk.buffer);
                view.setInt32(0, n, true);
                b.push(chunk[0], chunk[1], chunk[2], chunk[3]);
                break;
              }
              case "U": {
                const s = input.c;
                const t = input.take(8);
                if (t === false) {
                  return false;
                }
                const tc = protoInt64.uEnc(s + t);
                const chunk = new Uint8Array(8);
                const view = new DataView(chunk.buffer);
                view.setInt32(0, tc.lo, true);
                view.setInt32(4, tc.hi, true);
                b.push(chunk[0], chunk[1], chunk[2], chunk[3], chunk[4], chunk[5], chunk[6], chunk[7]);
                break;
              }
            }
          }
          break;
        default:
          b.push(input.c.charCodeAt(0));
      }
    }
    return new Uint8Array(b);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/is-message.js
  function isMessage(arg, schema) {
    const isMessage2 = arg !== null && typeof arg == "object" && "$typeName" in arg && typeof arg.$typeName == "string";
    if (!isMessage2) {
      return false;
    }
    if (schema === void 0) {
      return true;
    }
    return schema.typeName === arg.$typeName;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/error.js
  var FieldError = class extends Error {
    constructor(fieldOrOneof, message2, name = "FieldValueInvalidError") {
      super(message2);
      this.name = name;
      this.field = () => fieldOrOneof;
    }
  };

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/scalar.js
  function scalarZeroValue(type, longAsString) {
    switch (type) {
      case ScalarType.STRING:
        return "";
      case ScalarType.BOOL:
        return false;
      case ScalarType.DOUBLE:
      case ScalarType.FLOAT:
        return 0;
      case ScalarType.INT64:
      case ScalarType.UINT64:
      case ScalarType.SFIXED64:
      case ScalarType.FIXED64:
      case ScalarType.SINT64:
        return longAsString ? "0" : protoInt64.zero;
      case ScalarType.BYTES:
        return new Uint8Array(0);
      default:
        return 0;
    }
  }
  function isScalarZeroValue(type, value) {
    switch (type) {
      case ScalarType.BOOL:
        return value === false;
      case ScalarType.STRING:
        return value === "";
      case ScalarType.BYTES:
        return value instanceof Uint8Array && !value.byteLength;
      case ScalarType.DOUBLE:
      case ScalarType.FLOAT:
        return Object.is(value, 0);
      default:
        return value == 0;
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/unsafe.js
  var IMPLICIT = 2;
  var unsafeLocal = Symbol.for("reflect unsafe local");
  function unsafeOneofCase(target, oneof) {
    const c = target[oneof.localName].case;
    if (c === void 0) {
      return c;
    }
    return oneof.fields.find((f) => f.localName === c);
  }
  function unsafeIsSet(target, field) {
    const name = field.localName;
    if (field.oneof) {
      return target[field.oneof.localName].case === name;
    }
    if (field.presence != IMPLICIT) {
      return target[name] !== void 0 && Object.prototype.hasOwnProperty.call(target, name);
    }
    switch (field.fieldKind) {
      case "list":
        return target[name].length > 0;
      case "map":
        return Object.keys(target[name]).length > 0;
      case "scalar":
        return !isScalarZeroValue(field.scalar, target[name]);
      case "enum":
        return target[name] !== field.enum.values[0].number;
    }
    throw new Error("message field with implicit presence");
  }
  function unsafeIsSetExplicit(target, localName) {
    return Object.prototype.hasOwnProperty.call(target, localName) && target[localName] !== void 0;
  }
  function unsafeGet(target, field) {
    if (field.oneof) {
      const oneof = target[field.oneof.localName];
      if (oneof.case === field.localName) {
        return oneof.value;
      }
      return void 0;
    }
    return target[field.localName];
  }
  function unsafeSet(target, field, value) {
    if (field.oneof) {
      target[field.oneof.localName] = {
        case: field.localName,
        value
      };
    } else {
      target[field.localName] = value;
    }
  }
  function unsafeClear(target, field) {
    const name = field.localName;
    if (field.oneof) {
      const oneofLocalName = field.oneof.localName;
      if (target[oneofLocalName].case === name) {
        target[oneofLocalName] = { case: void 0 };
      }
    } else if (field.presence != IMPLICIT) {
      delete target[name];
    } else {
      switch (field.fieldKind) {
        case "map":
          target[name] = {};
          break;
        case "list":
          target[name] = [];
          break;
        case "enum":
          target[name] = field.enum.values[0].number;
          break;
        case "scalar":
          target[name] = scalarZeroValue(field.scalar, field.longAsString);
          break;
      }
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/guard.js
  function isObject(arg) {
    return arg !== null && typeof arg == "object" && !Array.isArray(arg);
  }
  function isReflectList(arg, field) {
    var _a, _b, _c, _d;
    if (isObject(arg) && unsafeLocal in arg && "add" in arg && "field" in arg && typeof arg.field == "function") {
      if (field !== void 0) {
        const a = field;
        const b = arg.field();
        return a.listKind == b.listKind && a.scalar === b.scalar && ((_a = a.message) === null || _a === void 0 ? void 0 : _a.typeName) === ((_b = b.message) === null || _b === void 0 ? void 0 : _b.typeName) && ((_c = a.enum) === null || _c === void 0 ? void 0 : _c.typeName) === ((_d = b.enum) === null || _d === void 0 ? void 0 : _d.typeName);
      }
      return true;
    }
    return false;
  }
  function isReflectMap(arg, field) {
    var _a, _b, _c, _d;
    if (isObject(arg) && unsafeLocal in arg && "has" in arg && "field" in arg && typeof arg.field == "function") {
      if (field !== void 0) {
        const a = field, b = arg.field();
        return a.mapKey === b.mapKey && a.mapKind == b.mapKind && a.scalar === b.scalar && ((_a = a.message) === null || _a === void 0 ? void 0 : _a.typeName) === ((_b = b.message) === null || _b === void 0 ? void 0 : _b.typeName) && ((_c = a.enum) === null || _c === void 0 ? void 0 : _c.typeName) === ((_d = b.enum) === null || _d === void 0 ? void 0 : _d.typeName);
      }
      return true;
    }
    return false;
  }
  function isReflectMessage(arg, messageDesc2) {
    return isObject(arg) && unsafeLocal in arg && "desc" in arg && isObject(arg.desc) && arg.desc.kind === "message" && (messageDesc2 === void 0 || arg.desc.typeName == messageDesc2.typeName);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/reflect-check.js
  function checkField(field, value) {
    const check = field.fieldKind == "list" ? isReflectList(value, field) : field.fieldKind == "map" ? isReflectMap(value, field) : checkSingular(field, value);
    if (check === true) {
      return void 0;
    }
    let reason;
    switch (field.fieldKind) {
      case "list":
        reason = `expected ${formatReflectList(field)}, got ${formatVal(value)}`;
        break;
      case "map":
        reason = `expected ${formatReflectMap(field)}, got ${formatVal(value)}`;
        break;
      default: {
        reason = reasonSingular(field, value, check);
      }
    }
    return new FieldError(field, reason);
  }
  function checkListItem(field, index, value) {
    const check = checkSingular(field, value);
    if (check !== true) {
      return new FieldError(field, `list item #${index + 1}: ${reasonSingular(field, value, check)}`);
    }
    return void 0;
  }
  function checkMapEntry(field, key, value) {
    const checkKey = checkScalarValue(key, field.mapKey);
    if (checkKey !== true) {
      return new FieldError(field, `invalid map key: ${reasonSingular({ scalar: field.mapKey }, key, checkKey)}`);
    }
    const checkVal = checkSingular(field, value);
    if (checkVal !== true) {
      return new FieldError(field, `map entry ${formatVal(key)}: ${reasonSingular(field, value, checkVal)}`);
    }
    return void 0;
  }
  function checkSingular(field, value) {
    if (field.scalar !== void 0) {
      return checkScalarValue(value, field.scalar);
    }
    if (field.enum !== void 0) {
      if (field.enum.open) {
        return checkScalarValue(value, ScalarType.INT32);
      }
      return field.enum.values.some((v) => v.number === value);
    }
    return isReflectMessage(value, field.message);
  }
  function checkScalarValue(value, scalar) {
    switch (scalar) {
      case ScalarType.DOUBLE:
        return typeof value == "number";
      case ScalarType.FLOAT:
        if (typeof value != "number") {
          return false;
        }
        if (Number.isNaN(value) || !Number.isFinite(value)) {
          return true;
        }
        if (value > FLOAT32_MAX || value < FLOAT32_MIN) {
          return `${value.toFixed()} out of range`;
        }
        return true;
      case ScalarType.INT32:
      case ScalarType.SFIXED32:
      case ScalarType.SINT32:
        if (typeof value !== "number" || !Number.isInteger(value)) {
          return false;
        }
        if (value > INT32_MAX || value < INT32_MIN) {
          return `${value.toFixed()} out of range`;
        }
        return true;
      case ScalarType.FIXED32:
      case ScalarType.UINT32:
        if (typeof value !== "number" || !Number.isInteger(value)) {
          return false;
        }
        if (value > UINT32_MAX || value < 0) {
          return `${value.toFixed()} out of range`;
        }
        return true;
      case ScalarType.BOOL:
        return typeof value == "boolean";
      case ScalarType.STRING:
        if (typeof value != "string") {
          return false;
        }
        return getTextEncoding().checkUtf8(value) || "invalid UTF8";
      case ScalarType.BYTES:
        return value instanceof Uint8Array;
      case ScalarType.INT64:
      case ScalarType.SFIXED64:
      case ScalarType.SINT64:
        if (typeof value == "bigint" || typeof value == "number" || typeof value == "string" && value.length > 0) {
          try {
            protoInt64.parse(value);
            return true;
          } catch (_) {
            return `${value} out of range`;
          }
        }
        return false;
      case ScalarType.FIXED64:
      case ScalarType.UINT64:
        if (typeof value == "bigint" || typeof value == "number" || typeof value == "string" && value.length > 0) {
          try {
            protoInt64.uParse(value);
            return true;
          } catch (_) {
            return `${value} out of range`;
          }
        }
        return false;
    }
  }
  function reasonSingular(field, val, details) {
    details = typeof details == "string" ? `: ${details}` : `, got ${formatVal(val)}`;
    if (field.scalar !== void 0) {
      return `expected ${scalarTypeDescription(field.scalar)}` + details;
    }
    if (field.enum !== void 0) {
      return `expected ${field.enum.toString()}` + details;
    }
    return `expected ${formatReflectMessage(field.message)}` + details;
  }
  function formatVal(val) {
    switch (typeof val) {
      case "object":
        if (val === null) {
          return "null";
        }
        if (val instanceof Uint8Array) {
          return `Uint8Array(${val.length})`;
        }
        if (Array.isArray(val)) {
          return `Array(${val.length})`;
        }
        if (isReflectList(val)) {
          return formatReflectList(val.field());
        }
        if (isReflectMap(val)) {
          return formatReflectMap(val.field());
        }
        if (isReflectMessage(val)) {
          return formatReflectMessage(val.desc);
        }
        if (isMessage(val)) {
          return `message ${val.$typeName}`;
        }
        return "object";
      case "string":
        return val.length > 30 ? "string" : `"${val.split('"').join('\\"')}"`;
      case "boolean":
        return String(val);
      case "number":
        return String(val);
      case "bigint":
        return String(val) + "n";
      default:
        return typeof val;
    }
  }
  function formatReflectMessage(desc) {
    return `ReflectMessage (${desc.typeName})`;
  }
  function formatReflectList(field) {
    switch (field.listKind) {
      case "message":
        return `ReflectList (${field.message.toString()})`;
      case "enum":
        return `ReflectList (${field.enum.toString()})`;
      case "scalar":
        return `ReflectList (${ScalarType[field.scalar]})`;
    }
  }
  function formatReflectMap(field) {
    switch (field.mapKind) {
      case "message":
        return `ReflectMap (${ScalarType[field.mapKey]}, ${field.message.toString()})`;
      case "enum":
        return `ReflectMap (${ScalarType[field.mapKey]}, ${field.enum.toString()})`;
      case "scalar":
        return `ReflectMap (${ScalarType[field.mapKey]}, ${ScalarType[field.scalar]})`;
    }
  }
  function scalarTypeDescription(scalar) {
    switch (scalar) {
      case ScalarType.STRING:
        return "string";
      case ScalarType.BOOL:
        return "boolean";
      case ScalarType.INT64:
      case ScalarType.SINT64:
      case ScalarType.SFIXED64:
        return "bigint (int64)";
      case ScalarType.UINT64:
      case ScalarType.FIXED64:
        return "bigint (uint64)";
      case ScalarType.BYTES:
        return "Uint8Array";
      case ScalarType.DOUBLE:
        return "number (float64)";
      case ScalarType.FLOAT:
        return "number (float32)";
      case ScalarType.FIXED32:
      case ScalarType.UINT32:
        return "number (uint32)";
      case ScalarType.INT32:
      case ScalarType.SFIXED32:
      case ScalarType.SINT32:
        return "number (int32)";
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wkt/wrappers.js
  function isWrapper(arg) {
    return isWrapperTypeName(arg.$typeName);
  }
  function isWrapperDesc(messageDesc2) {
    const f = messageDesc2.fields[0];
    return isWrapperTypeName(messageDesc2.typeName) && f !== void 0 && f.fieldKind == "scalar" && f.name == "value" && f.number == 1;
  }
  function isWrapperTypeName(name) {
    return name.startsWith("google.protobuf.") && [
      "DoubleValue",
      "FloatValue",
      "Int64Value",
      "UInt64Value",
      "Int32Value",
      "UInt32Value",
      "BoolValue",
      "StringValue",
      "BytesValue"
    ].includes(name.substring(16));
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/create.js
  var EDITION_PROTO3 = 999;
  var EDITION_PROTO2 = 998;
  var IMPLICIT2 = 2;
  function create(schema, init) {
    if (isMessage(init, schema)) {
      return init;
    }
    const message2 = createZeroMessage(schema);
    if (init !== void 0) {
      initMessage(schema, message2, init);
    }
    return message2;
  }
  function initMessage(messageDesc2, message2, init) {
    for (const member of messageDesc2.members) {
      let value = init[member.localName];
      if (value == null) {
        continue;
      }
      let field;
      if (member.kind == "oneof") {
        const oneofField = unsafeOneofCase(init, member);
        if (!oneofField) {
          continue;
        }
        field = oneofField;
        value = unsafeGet(init, oneofField);
      } else {
        field = member;
      }
      switch (field.fieldKind) {
        case "message":
          value = toMessage(field, value);
          break;
        case "scalar":
          value = initScalar(field, value);
          break;
        case "list":
          value = initList(field, value);
          break;
        case "map":
          value = initMap(field, value);
          break;
      }
      unsafeSet(message2, field, value);
    }
    return message2;
  }
  function initScalar(field, value) {
    if (field.scalar == ScalarType.BYTES) {
      return toU8Arr(value);
    }
    return value;
  }
  function initMap(field, value) {
    if (isObject(value)) {
      if (field.scalar == ScalarType.BYTES) {
        return convertObjectValues(value, toU8Arr);
      }
      if (field.mapKind == "message") {
        return convertObjectValues(value, (val) => toMessage(field, val));
      }
    }
    return value;
  }
  function initList(field, value) {
    if (Array.isArray(value)) {
      if (field.scalar == ScalarType.BYTES) {
        return value.map(toU8Arr);
      }
      if (field.listKind == "message") {
        return value.map((item) => toMessage(field, item));
      }
    }
    return value;
  }
  function toMessage(field, value) {
    if (field.fieldKind == "message" && !field.oneof && isWrapperDesc(field.message)) {
      return initScalar(field.message.fields[0], value);
    }
    if (isObject(value)) {
      if (field.message.typeName == "google.protobuf.Struct" && field.parent.typeName !== "google.protobuf.Value") {
        return value;
      }
      if (!isMessage(value, field.message)) {
        return create(field.message, value);
      }
    }
    return value;
  }
  function toU8Arr(value) {
    return Array.isArray(value) ? new Uint8Array(value) : value;
  }
  function convertObjectValues(obj, fn) {
    const ret = {};
    for (const entry of Object.entries(obj)) {
      ret[entry[0]] = fn(entry[1]);
    }
    return ret;
  }
  var tokenZeroMessageField = Symbol();
  var messagePrototypes = /* @__PURE__ */ new WeakMap();
  function createZeroMessage(desc) {
    let msg;
    if (!needsPrototypeChain(desc)) {
      msg = {
        $typeName: desc.typeName
      };
      for (const member of desc.members) {
        if (member.kind == "oneof" || member.presence == IMPLICIT2) {
          msg[member.localName] = createZeroField(member);
        }
      }
    } else {
      const cached = messagePrototypes.get(desc);
      let prototype;
      let members;
      if (cached) {
        ({ prototype, members } = cached);
      } else {
        prototype = {};
        members = /* @__PURE__ */ new Set();
        for (const member of desc.members) {
          if (member.kind == "oneof") {
            continue;
          }
          if (member.fieldKind != "scalar" && member.fieldKind != "enum") {
            continue;
          }
          if (member.presence == IMPLICIT2) {
            continue;
          }
          members.add(member);
          prototype[member.localName] = createZeroField(member);
        }
        messagePrototypes.set(desc, { prototype, members });
      }
      msg = Object.create(prototype);
      msg.$typeName = desc.typeName;
      for (const member of desc.members) {
        if (members.has(member)) {
          continue;
        }
        if (member.kind == "field") {
          if (member.fieldKind == "message") {
            continue;
          }
          if (member.fieldKind == "scalar" || member.fieldKind == "enum") {
            if (member.presence != IMPLICIT2) {
              continue;
            }
          }
        }
        msg[member.localName] = createZeroField(member);
      }
    }
    return msg;
  }
  function needsPrototypeChain(desc) {
    switch (desc.file.edition) {
      case EDITION_PROTO3:
        return false;
      case EDITION_PROTO2:
        return true;
      default:
        return desc.fields.some((f) => f.presence != IMPLICIT2 && f.fieldKind != "message" && !f.oneof);
    }
  }
  function createZeroField(field) {
    if (field.kind == "oneof") {
      return { case: void 0 };
    }
    if (field.fieldKind == "list") {
      return [];
    }
    if (field.fieldKind == "map") {
      return {};
    }
    if (field.fieldKind == "message") {
      return tokenZeroMessageField;
    }
    const defaultValue = field.getDefaultValue();
    if (defaultValue !== void 0) {
      return field.fieldKind == "scalar" && field.longAsString ? defaultValue.toString() : defaultValue;
    }
    return field.fieldKind == "scalar" ? scalarZeroValue(field.scalar, field.longAsString) : field.enum.values[0].number;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/reflect.js
  var NULL_VALUE = 0;
  function reflect(messageDesc2, message2, check = true) {
    return new ReflectMessageImpl(messageDesc2, message2, check);
  }
  var messageSortedFields = /* @__PURE__ */ new WeakMap();
  var ReflectMessageImpl = class {
    get sortedFields() {
      const cached = messageSortedFields.get(this.desc);
      if (cached) {
        return cached;
      }
      const sortedFields = this.desc.fields.concat().sort((a, b) => a.number - b.number);
      messageSortedFields.set(this.desc, sortedFields);
      return sortedFields;
    }
    constructor(messageDesc2, message2, check = true) {
      this.lists = /* @__PURE__ */ new Map();
      this.maps = /* @__PURE__ */ new Map();
      this.check = check;
      this.desc = messageDesc2;
      this.message = this[unsafeLocal] = message2 !== null && message2 !== void 0 ? message2 : create(messageDesc2);
      this.fields = messageDesc2.fields;
      this.oneofs = messageDesc2.oneofs;
      this.members = messageDesc2.members;
    }
    findNumber(number) {
      if (!this._fieldsByNumber) {
        this._fieldsByNumber = new Map(this.desc.fields.map((f) => [f.number, f]));
      }
      return this._fieldsByNumber.get(number);
    }
    oneofCase(oneof) {
      assertOwn(this.message, oneof);
      return unsafeOneofCase(this.message, oneof);
    }
    isSet(field) {
      assertOwn(this.message, field);
      return unsafeIsSet(this.message, field);
    }
    clear(field) {
      assertOwn(this.message, field);
      unsafeClear(this.message, field);
    }
    get(field) {
      assertOwn(this.message, field);
      const value = unsafeGet(this.message, field);
      switch (field.fieldKind) {
        case "list":
          let list = this.lists.get(field);
          if (!list || list[unsafeLocal] !== value) {
            this.lists.set(
              field,
              // biome-ignore lint/suspicious/noAssignInExpressions: no
              list = new ReflectListImpl(field, value, this.check)
            );
          }
          return list;
        case "map":
          let map = this.maps.get(field);
          if (!map || map[unsafeLocal] !== value) {
            this.maps.set(
              field,
              // biome-ignore lint/suspicious/noAssignInExpressions: no
              map = new ReflectMapImpl(field, value, this.check)
            );
          }
          return map;
        case "message":
          return messageToReflect(field, value, this.check);
        case "scalar":
          return value === void 0 ? scalarZeroValue(field.scalar, false) : longToReflect(field, value);
        case "enum":
          return value !== null && value !== void 0 ? value : field.enum.values[0].number;
      }
    }
    set(field, value) {
      assertOwn(this.message, field);
      if (this.check) {
        const err = checkField(field, value);
        if (err) {
          throw err;
        }
      }
      let local;
      if (field.fieldKind == "message") {
        local = messageToLocal(field, value);
      } else if (isReflectMap(value) || isReflectList(value)) {
        local = value[unsafeLocal];
      } else {
        local = longToLocal(field, value);
      }
      unsafeSet(this.message, field, local);
    }
    getUnknown() {
      return this.message.$unknown;
    }
    setUnknown(value) {
      this.message.$unknown = value;
    }
  };
  function assertOwn(owner, member) {
    if (member.parent.typeName !== owner.$typeName) {
      throw new FieldError(member, `cannot use ${member.toString()} with message ${owner.$typeName}`, "ForeignFieldError");
    }
  }
  var ReflectListImpl = class {
    field() {
      return this._field;
    }
    get size() {
      return this._arr.length;
    }
    constructor(field, unsafeInput, check) {
      this._field = field;
      this._arr = this[unsafeLocal] = unsafeInput;
      this.check = check;
    }
    get(index) {
      const item = this._arr[index];
      return item === void 0 ? void 0 : listItemToReflect(this._field, item, this.check);
    }
    set(index, item) {
      if (index < 0 || index >= this._arr.length) {
        throw new FieldError(this._field, `list item #${index + 1}: out of range`);
      }
      if (this.check) {
        const err = checkListItem(this._field, index, item);
        if (err) {
          throw err;
        }
      }
      this._arr[index] = listItemToLocal(this._field, item);
    }
    add(item) {
      if (this.check) {
        const err = checkListItem(this._field, this._arr.length, item);
        if (err) {
          throw err;
        }
      }
      this._arr.push(listItemToLocal(this._field, item));
      return void 0;
    }
    clear() {
      this._arr.splice(0, this._arr.length);
    }
    [Symbol.iterator]() {
      return this.values();
    }
    keys() {
      return this._arr.keys();
    }
    *values() {
      for (const item of this._arr) {
        yield listItemToReflect(this._field, item, this.check);
      }
    }
    *entries() {
      for (let i = 0; i < this._arr.length; i++) {
        yield [i, listItemToReflect(this._field, this._arr[i], this.check)];
      }
    }
  };
  var ReflectMapImpl = class {
    constructor(field, unsafeInput, check = true) {
      this.obj = this[unsafeLocal] = unsafeInput !== null && unsafeInput !== void 0 ? unsafeInput : {};
      this.check = check;
      this._field = field;
    }
    field() {
      return this._field;
    }
    set(key, value) {
      if (this.check) {
        const err = checkMapEntry(this._field, key, value);
        if (err) {
          throw err;
        }
      }
      this.obj[mapKeyToLocal(key)] = mapValueToLocal(this._field, value);
      return this;
    }
    delete(key) {
      const k = mapKeyToLocal(key);
      const has = Object.prototype.hasOwnProperty.call(this.obj, k);
      if (has) {
        delete this.obj[k];
      }
      return has;
    }
    clear() {
      for (const key of Object.keys(this.obj)) {
        delete this.obj[key];
      }
    }
    get(key) {
      let val = this.obj[mapKeyToLocal(key)];
      if (val !== void 0) {
        val = mapValueToReflect(this._field, val, this.check);
      }
      return val;
    }
    has(key) {
      return Object.prototype.hasOwnProperty.call(this.obj, mapKeyToLocal(key));
    }
    *keys() {
      for (const objKey of Object.keys(this.obj)) {
        yield mapKeyToReflect(objKey, this._field.mapKey);
      }
    }
    *entries() {
      for (const objEntry of Object.entries(this.obj)) {
        yield [
          mapKeyToReflect(objEntry[0], this._field.mapKey),
          mapValueToReflect(this._field, objEntry[1], this.check)
        ];
      }
    }
    [Symbol.iterator]() {
      return this.entries();
    }
    get size() {
      return Object.keys(this.obj).length;
    }
    *values() {
      for (const val of Object.values(this.obj)) {
        yield mapValueToReflect(this._field, val, this.check);
      }
    }
    forEach(callbackfn, thisArg) {
      for (const mapEntry of this.entries()) {
        callbackfn.call(thisArg, mapEntry[1], mapEntry[0], this);
      }
    }
  };
  function messageToLocal(field, value) {
    if (!isReflectMessage(value)) {
      return value;
    }
    if (isWrapper(value.message) && !field.oneof && field.fieldKind == "message") {
      return value.message.value;
    }
    if (value.desc.typeName == "google.protobuf.Struct" && field.parent.typeName != "google.protobuf.Value") {
      return wktStructToLocal(value.message);
    }
    return value.message;
  }
  function messageToReflect(field, value, check) {
    if (value !== void 0) {
      if (isWrapperDesc(field.message) && !field.oneof && field.fieldKind == "message") {
        value = {
          $typeName: field.message.typeName,
          value: longToReflect(field.message.fields[0], value)
        };
      } else if (field.message.typeName == "google.protobuf.Struct" && field.parent.typeName != "google.protobuf.Value" && isObject(value)) {
        value = wktStructToReflect(value);
      }
    }
    return new ReflectMessageImpl(field.message, value, check);
  }
  function listItemToLocal(field, value) {
    if (field.listKind == "message") {
      return messageToLocal(field, value);
    }
    return longToLocal(field, value);
  }
  function listItemToReflect(field, value, check) {
    if (field.listKind == "message") {
      return messageToReflect(field, value, check);
    }
    return longToReflect(field, value);
  }
  function mapValueToLocal(field, value) {
    if (field.mapKind == "message") {
      return messageToLocal(field, value);
    }
    return longToLocal(field, value);
  }
  function mapValueToReflect(field, value, check) {
    if (field.mapKind == "message") {
      return messageToReflect(field, value, check);
    }
    return value;
  }
  function mapKeyToLocal(key) {
    return typeof key == "string" || typeof key == "number" ? key : String(key);
  }
  function mapKeyToReflect(key, type) {
    switch (type) {
      case ScalarType.STRING:
        return key;
      case ScalarType.INT32:
      case ScalarType.FIXED32:
      case ScalarType.UINT32:
      case ScalarType.SFIXED32:
      case ScalarType.SINT32: {
        const n = Number.parseInt(key);
        if (Number.isFinite(n)) {
          return n;
        }
        break;
      }
      case ScalarType.BOOL:
        switch (key) {
          case "true":
            return true;
          case "false":
            return false;
        }
        break;
      case ScalarType.UINT64:
      case ScalarType.FIXED64:
        try {
          return protoInt64.uParse(key);
        } catch (_a) {
        }
        break;
      default:
        try {
          return protoInt64.parse(key);
        } catch (_b) {
        }
        break;
    }
    return key;
  }
  function longToReflect(field, value) {
    switch (field.scalar) {
      case ScalarType.INT64:
      case ScalarType.SFIXED64:
      case ScalarType.SINT64:
        if ("longAsString" in field && field.longAsString && typeof value == "string") {
          value = protoInt64.parse(value);
        }
        break;
      case ScalarType.FIXED64:
      case ScalarType.UINT64:
        if ("longAsString" in field && field.longAsString && typeof value == "string") {
          value = protoInt64.uParse(value);
        }
        break;
    }
    return value;
  }
  function longToLocal(field, value) {
    switch (field.scalar) {
      case ScalarType.INT64:
      case ScalarType.SFIXED64:
      case ScalarType.SINT64:
        if ("longAsString" in field && field.longAsString) {
          value = String(value);
        } else if (typeof value == "string" || typeof value == "number") {
          value = protoInt64.parse(value);
        }
        break;
      case ScalarType.FIXED64:
      case ScalarType.UINT64:
        if ("longAsString" in field && field.longAsString) {
          value = String(value);
        } else if (typeof value == "string" || typeof value == "number") {
          value = protoInt64.uParse(value);
        }
        break;
    }
    return value;
  }
  function wktStructToReflect(json) {
    const struct = {
      $typeName: "google.protobuf.Struct",
      fields: {}
    };
    if (isObject(json)) {
      for (const [k, v] of Object.entries(json)) {
        struct.fields[k] = wktValueToReflect(v);
      }
    }
    return struct;
  }
  function wktStructToLocal(val) {
    const json = {};
    for (const [k, v] of Object.entries(val.fields)) {
      json[k] = wktValueToLocal(v);
    }
    return json;
  }
  function wktValueToLocal(val) {
    switch (val.kind.case) {
      case "structValue":
        return wktStructToLocal(val.kind.value);
      case "listValue":
        return val.kind.value.values.map(wktValueToLocal);
      case "nullValue":
      case void 0:
        return null;
      default:
        return val.kind.value;
    }
  }
  function wktValueToReflect(json) {
    const value = {
      $typeName: "google.protobuf.Value",
      kind: { case: void 0 }
    };
    switch (typeof json) {
      case "number":
        value.kind = { case: "numberValue", value: json };
        break;
      case "string":
        value.kind = { case: "stringValue", value: json };
        break;
      case "boolean":
        value.kind = { case: "boolValue", value: json };
        break;
      case "object":
        if (json === null) {
          value.kind = { case: "nullValue", value: NULL_VALUE };
        } else if (Array.isArray(json)) {
          const listValue = {
            $typeName: "google.protobuf.ListValue",
            values: []
          };
          if (Array.isArray(json)) {
            for (const e of json) {
              listValue.values.push(wktValueToReflect(e));
            }
          }
          value.kind = {
            case: "listValue",
            value: listValue
          };
        } else {
          value.kind = {
            case: "structValue",
            value: wktStructToReflect(json)
          };
        }
        break;
    }
    return value;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/to-binary.js
  var LEGACY_REQUIRED = 3;
  var writeDefaults = {
    writeUnknownFields: true
  };
  function makeWriteOptions(options) {
    return options ? Object.assign(Object.assign({}, writeDefaults), options) : writeDefaults;
  }
  function toBinary(schema, message2, options) {
    return writeFields(new BinaryWriter(), makeWriteOptions(options), reflect(schema, message2)).finish();
  }
  function writeFields(writer, opts, msg) {
    var _a;
    for (const f of msg.sortedFields) {
      if (!msg.isSet(f)) {
        if (f.presence == LEGACY_REQUIRED) {
          throw new Error(`cannot encode ${f} to binary: required field not set`);
        }
        continue;
      }
      writeField(writer, opts, msg, f);
    }
    if (opts.writeUnknownFields) {
      for (const { no, wireType, data } of (_a = msg.getUnknown()) !== null && _a !== void 0 ? _a : []) {
        writer.tag(no, wireType).raw(data);
      }
    }
    return writer;
  }
  function writeField(writer, opts, msg, field) {
    var _a;
    switch (field.fieldKind) {
      case "scalar":
      case "enum":
        writeScalar(writer, msg.desc.typeName, field.name, (_a = field.scalar) !== null && _a !== void 0 ? _a : ScalarType.INT32, field.number, msg.get(field));
        break;
      case "list":
        writeListField(writer, opts, field, msg.get(field));
        break;
      case "message":
        writeMessageField(writer, opts, field, msg.get(field));
        break;
      case "map":
        for (const [key, val] of msg.get(field)) {
          writeMapEntry(writer, opts, field, key, val);
        }
        break;
    }
  }
  function writeScalar(writer, msgName, fieldName, scalarType, fieldNo, value) {
    writeScalarValue(writer.tag(fieldNo, writeTypeOfScalar(scalarType)), msgName, fieldName, scalarType, value);
  }
  function writeMessageField(writer, opts, field, message2) {
    if (field.delimitedEncoding) {
      writeFields(writer.tag(field.number, WireType.StartGroup), opts, message2).tag(field.number, WireType.EndGroup);
    } else {
      writeFields(writer.tag(field.number, WireType.LengthDelimited).fork(), opts, message2).join();
    }
  }
  function writeListField(writer, opts, field, list) {
    var _a;
    if (field.listKind == "message") {
      for (const item of list) {
        writeMessageField(writer, opts, field, item);
      }
      return;
    }
    const scalarType = (_a = field.scalar) !== null && _a !== void 0 ? _a : ScalarType.INT32;
    if (field.packed) {
      if (!list.size) {
        return;
      }
      writer.tag(field.number, WireType.LengthDelimited).fork();
      for (const item of list) {
        writeScalarValue(writer, field.parent.typeName, field.name, scalarType, item);
      }
      writer.join();
      return;
    }
    for (const item of list) {
      writeScalar(writer, field.parent.typeName, field.name, scalarType, field.number, item);
    }
  }
  function writeMapEntry(writer, opts, field, key, value) {
    var _a;
    writer.tag(field.number, WireType.LengthDelimited).fork();
    writeScalar(writer, field.parent.typeName, field.name, field.mapKey, 1, key);
    switch (field.mapKind) {
      case "scalar":
      case "enum":
        writeScalar(writer, field.parent.typeName, field.name, (_a = field.scalar) !== null && _a !== void 0 ? _a : ScalarType.INT32, 2, value);
        break;
      case "message":
        writeFields(writer.tag(2, WireType.LengthDelimited).fork(), opts, value).join();
        break;
    }
    writer.join();
  }
  function writeScalarValue(writer, msgName, fieldName, type, value) {
    try {
      switch (type) {
        case ScalarType.STRING:
          writer.string(value);
          break;
        case ScalarType.BOOL:
          writer.bool(value);
          break;
        case ScalarType.DOUBLE:
          writer.double(value);
          break;
        case ScalarType.FLOAT:
          writer.float(value);
          break;
        case ScalarType.INT32:
          writer.int32(value);
          break;
        case ScalarType.INT64:
          writer.int64(value);
          break;
        case ScalarType.UINT64:
          writer.uint64(value);
          break;
        case ScalarType.FIXED64:
          writer.fixed64(value);
          break;
        case ScalarType.BYTES:
          writer.bytes(value);
          break;
        case ScalarType.FIXED32:
          writer.fixed32(value);
          break;
        case ScalarType.SFIXED32:
          writer.sfixed32(value);
          break;
        case ScalarType.SFIXED64:
          writer.sfixed64(value);
          break;
        case ScalarType.SINT64:
          writer.sint64(value);
          break;
        case ScalarType.UINT32:
          writer.uint32(value);
          break;
        case ScalarType.SINT32:
          writer.sint32(value);
          break;
      }
    } catch (e) {
      if (e instanceof Error) {
        throw new Error(`cannot encode field ${msgName}.${fieldName} to binary: ${e.message}`);
      }
      throw e;
    }
  }
  function writeTypeOfScalar(type) {
    switch (type) {
      case ScalarType.BYTES:
      case ScalarType.STRING:
        return WireType.LengthDelimited;
      case ScalarType.DOUBLE:
      case ScalarType.FIXED64:
      case ScalarType.SFIXED64:
        return WireType.Bit64;
      case ScalarType.FIXED32:
      case ScalarType.SFIXED32:
      case ScalarType.FLOAT:
        return WireType.Bit32;
      default:
        return WireType.Varint;
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/from-binary.js
  function makeReadContext(options) {
    return Object.assign(Object.assign({ readUnknownFields: true, recursionLimit: 100 }, options), { depth: 0 });
  }
  function fromBinary(schema, bytes, options) {
    const msg = reflect(schema, void 0, false);
    readMessage(msg, new BinaryReader(bytes), makeReadContext(options), false, bytes.byteLength);
    return msg.message;
  }
  function readMessage(message2, reader, ctx, delimited, lengthOrDelimitedFieldNo) {
    var _a;
    if (++ctx.depth > ctx.recursionLimit) {
      throw new Error(`cannot decode ${message2.desc} from binary: maximum recursion depth of ${ctx.recursionLimit} reached`);
    }
    const end = delimited ? reader.len : reader.pos + lengthOrDelimitedFieldNo;
    let fieldNo;
    let wireType;
    const unknownFields = (_a = message2.getUnknown()) !== null && _a !== void 0 ? _a : [];
    while (reader.pos < end) {
      [fieldNo, wireType] = reader.tag();
      if (delimited && wireType == WireType.EndGroup) {
        break;
      }
      const field = message2.findNumber(fieldNo);
      if (!field) {
        const recursionLimit = ctx.recursionLimit - ctx.depth;
        const data = reader.skip(wireType, fieldNo, recursionLimit);
        if (ctx.readUnknownFields) {
          unknownFields.push({ no: fieldNo, wireType, data });
        }
        continue;
      }
      readField(message2, reader, field, wireType, ctx);
    }
    if (delimited) {
      if (wireType != WireType.EndGroup || fieldNo !== lengthOrDelimitedFieldNo) {
        throw new Error("invalid end group tag");
      }
    }
    if (unknownFields.length > 0) {
      message2.setUnknown(unknownFields);
    }
    ctx.depth--;
  }
  function readField(message2, reader, field, wireType, ctx) {
    var _a;
    switch (field.fieldKind) {
      case "scalar":
        message2.set(field, readScalar(reader, field.scalar, field.utf8Validation));
        break;
      case "enum":
        const val = readScalar(reader, ScalarType.INT32);
        if (field.enum.open) {
          message2.set(field, val);
        } else {
          const ok = field.enum.values.some((v) => v.number === val);
          if (ok) {
            message2.set(field, val);
          } else if (ctx.readUnknownFields) {
            const bytes = [];
            varint32write(val, bytes);
            const unknownFields = (_a = message2.getUnknown()) !== null && _a !== void 0 ? _a : [];
            unknownFields.push({
              no: field.number,
              wireType,
              data: new Uint8Array(bytes)
            });
            message2.setUnknown(unknownFields);
          }
        }
        break;
      case "message":
        message2.set(field, readMessageField(reader, ctx, field, message2.get(field)));
        break;
      case "list":
        readListField(reader, wireType, message2.get(field), ctx);
        break;
      case "map":
        readMapEntry(reader, message2.get(field), ctx);
        break;
    }
  }
  function readMapEntry(reader, map, ctx) {
    const field = map.field();
    let key;
    let val;
    const len = reader.uint32();
    const end = reader.pos + len;
    while (reader.pos < end) {
      const [fieldNo] = reader.tag();
      switch (fieldNo) {
        case 1:
          key = readScalar(reader, field.mapKey, field.utf8Validation);
          break;
        case 2:
          switch (field.mapKind) {
            case "scalar":
              val = readScalar(reader, field.scalar, field.utf8Validation);
              break;
            case "enum":
              val = reader.int32();
              break;
            case "message":
              val = readMessageField(reader, ctx, field);
              break;
          }
          break;
      }
    }
    if (key === void 0) {
      key = scalarZeroValue(field.mapKey, false);
    }
    if (val === void 0) {
      switch (field.mapKind) {
        case "scalar":
          val = scalarZeroValue(field.scalar, false);
          break;
        case "enum":
          val = field.enum.values[0].number;
          break;
        case "message":
          val = reflect(field.message, void 0, false);
          break;
      }
    }
    map.set(key, val);
  }
  function readListField(reader, wireType, list, ctx) {
    var _a;
    const field = list.field();
    if (field.listKind === "message") {
      list.add(readMessageField(reader, ctx, field));
      return;
    }
    const scalarType = (_a = field.scalar) !== null && _a !== void 0 ? _a : ScalarType.INT32;
    const packed = wireType == WireType.LengthDelimited && scalarType != ScalarType.STRING && scalarType != ScalarType.BYTES;
    if (!packed) {
      list.add(readScalar(reader, scalarType, field.utf8Validation));
      return;
    }
    const e = reader.uint32() + reader.pos;
    while (reader.pos < e) {
      list.add(readScalar(reader, scalarType, field.utf8Validation));
    }
  }
  function readMessageField(reader, ctx, field, mergeMessage) {
    const delimited = field.delimitedEncoding;
    const message2 = mergeMessage !== null && mergeMessage !== void 0 ? mergeMessage : reflect(field.message, void 0, false);
    readMessage(message2, reader, ctx, delimited, delimited ? field.number : reader.uint32());
    return message2;
  }
  function readScalar(reader, type, validateUtf8 = false) {
    switch (type) {
      case ScalarType.STRING:
        return reader.string(validateUtf8);
      case ScalarType.BOOL:
        return reader.bool();
      case ScalarType.DOUBLE:
        return reader.double();
      case ScalarType.FLOAT:
        return reader.float();
      case ScalarType.INT32:
        return reader.int32();
      case ScalarType.INT64:
        return reader.int64();
      case ScalarType.UINT64:
        return reader.uint64();
      case ScalarType.FIXED64:
        return reader.fixed64();
      case ScalarType.BYTES:
        return reader.bytes();
      case ScalarType.FIXED32:
        return reader.fixed32();
      case ScalarType.SFIXED32:
        return reader.sfixed32();
      case ScalarType.SFIXED64:
        return reader.sfixed64();
      case ScalarType.SINT64:
        return reader.sint64();
      case ScalarType.UINT32:
        return reader.uint32();
      case ScalarType.SINT32:
        return reader.sint32();
    }
  }

  // packages/core/transport/dist/connection.js
  function randomUUID() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (part) => {
      const value = Math.floor(Math.random() * 16);
      return (part === "x" ? value : value & 3 | 8).toString(16);
    });
  }
  var Channel = class {
    name;
    connection;
    listeners = /* @__PURE__ */ new Set();
    backlog = [];
    constructor(name, connection) {
      this.name = name;
      this.connection = connection;
    }
    send(data) {
      return this.connection.send(this.name, data);
    }
    onMessage(listener) {
      this.listeners.add(listener);
      for (const data of this.backlog.splice(0))
        listener(data);
      return () => {
        this.listeners.delete(listener);
      };
    }
    receive(data) {
      if (this.listeners.size === 0) {
        if (this.backlog.length >= 64)
          throw new Error("Unconsumed channel overflow");
        this.backlog.push(data);
      } else
        for (const listener of this.listeners)
          listener(data);
    }
    clear() {
      this.backlog.length = 0;
      this.listeners.clear();
    }
  };
  var Connection = class {
    socket;
    remoteAddress;
    id = randomUUID();
    tags = /* @__PURE__ */ new Map();
    channels = /* @__PURE__ */ new Map();
    closeListeners = /* @__PURE__ */ new Set();
    ended = false;
    framing;
    /** Select before consuming the first message; framing contains no application lifecycle. */
    setFraming(framing) {
      this.framing = framing;
    }
    get closed() {
      return this.ended;
    }
    constructor(socket, remoteAddress) {
      this.socket = socket;
      this.remoteAddress = remoteAddress;
      socket.binaryType = "arraybuffer";
      socket.addEventListener("message", this.message);
      socket.addEventListener("close", this.socketClosed);
      socket.addEventListener("error", this.socketError);
    }
    message = (event) => {
      try {
        if (this.framing) {
          const raw = typeof event.data === "string" ? event.data : event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : void 0;
          if (raw === void 0)
            throw new Error("Invalid frame");
          const decoded = this.framing.decode(raw);
          if (decoded)
            this.channel(decoded.channel).receive(decoded.data);
          return;
        }
        if (typeof event.data === "string") {
          const split = event.data.indexOf("\n");
          if (split < 0 || split > 16384)
            throw new Error("Invalid text frame");
          const { channel } = JSON.parse(event.data.slice(0, split));
          if (typeof channel !== "string")
            throw new Error("Invalid channel");
          this.channel(channel).receive(event.data.slice(split + 1));
          return;
        }
        if (!(event.data instanceof ArrayBuffer))
          throw new Error("Binary frames required");
        const data = new Uint8Array(event.data);
        if (data.length < 3)
          throw new Error("Truncated frame");
        const length = new DataView(data.buffer).getUint16(0);
        if (!length || data.length < 2 + length)
          throw new Error("Invalid channel");
        this.channel(getTextEncoding().decodeUtf8(data.subarray(2, 2 + length), true)).receive(data.subarray(2 + length));
      } catch {
        this.socket.close(1002, "Invalid or unhandled channel frame");
        this.finish();
      }
    };
    socketClosed = () => this.finish();
    socketError = () => {
      this.finish();
      this.socket.close();
    };
    channel(name) {
      const existing = this.channels.get(name);
      if (existing)
        return existing;
      if (!name || getTextEncoding().encodeUtf8(name).length > 1024)
        throw new Error("Invalid channel name");
      let channel = this.channels.get(name);
      if (!channel) {
        if (this.channels.size >= 64)
          throw new Error("Too many channels");
        channel = new Channel(name, this);
        this.channels.set(name, channel);
      }
      return channel;
    }
    onClose(listener) {
      if (this.ended) {
        listener();
        return () => {
        };
      }
      this.closeListeners.add(listener);
      return () => {
        this.closeListeners.delete(listener);
      };
    }
    async send(name, data) {
      this.sendNow(name, data);
    }
    sendNow(name, data) {
      if (this.ended || this.socket.readyState !== 1)
        throw new Error("Connection closed");
      if (this.socket.bufferedAmount > 16 * 1024 * 1024)
        throw new Error("Socket send limit exceeded");
      this.channel(name);
      if (this.framing) {
        this.socket.send(this.framing.encode(name, data));
        return;
      }
      if (typeof data === "string") {
        this.socket.send(JSON.stringify({ channel: name }) + "\n" + data);
        return;
      }
      let tag = this.tags.get(name);
      if (!tag)
        this.tags.set(name, tag = getTextEncoding().encodeUtf8(name));
      const packet = new Uint8Array(2 + tag.length + data.length);
      new DataView(packet.buffer).setUint16(0, tag.length);
      packet.set(tag, 2);
      packet.set(data, 2 + tag.length);
      this.socket.send(packet);
    }
    async close() {
      if (this.ended)
        return;
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.finish();
          resolve();
        }, 500);
        this.onClose(() => {
          clearTimeout(timer);
          resolve();
        });
        this.socket.close();
      });
    }
    finish() {
      if (this.ended)
        return;
      this.ended = true;
      this.socket.removeEventListener("message", this.message);
      this.socket.removeEventListener("close", this.socketClosed);
      this.socket.removeEventListener("error", this.socketError);
      for (const listener of [...this.closeListeners]) {
        try {
          listener();
        } catch {
        }
      }
      this.closeListeners.clear();
      for (const channel of this.channels.values())
        channel.clear();
      this.channels.clear();
      this.tags.clear();
    }
  };

  // packages/game-sdk/src/internal/host.ts
  var TTSocket = class {
    readyState = 0;
    bufferedAmount = 0;
    binaryType = "arraybuffer";
    listeners = /* @__PURE__ */ new Map();
    task;
    created = false;
    constructor(tt2, url) {
      const fail = (error) => {
        Promise.resolve().then(() => {
          if (this.readyState !== 3) this.emit("error", error);
        });
      };
      this.task = tt2.connectSocket({
        url,
        fail: (error) => {
          console.warn("Game SDK socket:", JSON.stringify(error));
          fail(error);
        },
        success: () => {
          this.created = true;
          this.task.onOpen(() => {
            if (this.readyState !== 0) return;
            this.readyState = 1;
            this.emit("open", {});
          });
          this.task.onMessage((event) => {
            if (this.readyState === 1) this.emit("message", event);
          });
          this.task.onError(fail);
          this.task.onClose((event) => {
            this.readyState = 3;
            this.bufferedAmount = 0;
            this.emit("close", { code: event.code ?? 1006, reason: event.reason ?? "" });
            this.listeners.clear();
          });
          if (this.readyState >= 2) this.task.close({});
        }
      });
    }
    addEventListener(type, listener) {
      let listeners = this.listeners.get(type);
      if (!listeners) this.listeners.set(type, listeners = /* @__PURE__ */ new Set());
      listeners.add(listener);
    }
    removeEventListener(type, listener) {
      this.listeners.get(type)?.delete(listener);
    }
    emit(type, event) {
      for (const listener of [...this.listeners.get(type) ?? []]) listener(event);
    }
    send(bytes) {
      if (this.readyState !== 1) throw new Error("Socket is not open");
      const data = typeof bytes === "string" ? bytes : new Uint8Array(bytes).buffer;
      const size = typeof data === "string" ? data.length * 3 : data.byteLength;
      this.bufferedAmount += size;
      let finished = false;
      const finish = () => {
        if (finished) return false;
        finished = true;
        this.bufferedAmount = Math.max(0, this.bufferedAmount - size);
        return true;
      };
      try {
        this.task.send({
          data,
          success: finish,
          fail: (error) => {
            if (finish()) this.emit("error", error);
          }
        });
      } catch (error) {
        finish();
        throw error;
      }
    }
    close(code, reason) {
      if (this.readyState >= 2) return;
      this.readyState = 2;
      if (this.created) this.task.close({ code, reason });
    }
  };
  function createWebHost() {
    const performance = globalThis.performance;
    return {
      platform: () => "web",
      getDebugChannel: () => void 0,
      launchQuery() {
        const query = {};
        if (typeof location !== "undefined")
          new URLSearchParams(location.search).forEach((value, key) => {
            query[key] = value;
          });
        return query;
      },
      now: performance ? () => performance.now() : Date.now,
      createSocket: (url) => new WebSocket(url),
      onExit: typeof globalThis.addEventListener === "function" ? (listener) => {
        globalThis.addEventListener("pagehide", listener);
        return () => globalThis.removeEventListener("pagehide", listener);
      } : (_listener) => () => {
      },
      randomUUID
    };
  }
  function createTTHost(tt2) {
    const buffer = tt2.createBuffer?.();
    if (buffer)
      configureTextEncoding({
        encodeUtf8: (text) => new Uint8Array(buffer.from(text, "utf8")),
        decodeUtf8: (bytes) => buffer.toString(
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
          "utf8"
        ),
        checkUtf8(text) {
          try {
            encodeURIComponent(text);
            return true;
          } catch {
            return false;
          }
        }
      });
    const performance = tt2.getPerformance?.();
    return {
      platform: () => "tt",
      getDebugChannel: () => tt2.getDebugChannel?.(),
      launchQuery: () => tt2.getLaunchOptionsSync().query ?? {},
      now: performance ? () => performance.now() / 1e3 : Date.now,
      createSocket: (url) => new TTSocket(tt2, url),
      onExit: (_listener) => () => {
      },
      randomUUID
    };
  }
  var root = globalThis;
  var tt = root.tt ?? root.dy;
  var host = tt ? createTTHost(tt) : createWebHost();

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/names.js
  function protoCamelCase(snakeCase) {
    let capNext = false;
    const b = [];
    for (let i = 0; i < snakeCase.length; i++) {
      let c = snakeCase.charAt(i);
      switch (c) {
        case "_":
          capNext = true;
          break;
        case "0":
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
        case "6":
        case "7":
        case "8":
        case "9":
          b.push(c);
          capNext = false;
          break;
        default:
          if (capNext) {
            capNext = false;
            c = c.toUpperCase();
          }
          b.push(c);
          break;
      }
    }
    return b.join("");
  }
  var reservedObjectProperties = /* @__PURE__ */ new Set([
    // names reserved by JavaScript
    "constructor",
    "toString",
    "toJSON",
    "valueOf"
  ]);
  function safeObjectProperty(name) {
    return reservedObjectProperties.has(name) ? name + "$" : name;
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/restore-json-names.js
  function restoreJsonNames(message2) {
    for (const f of message2.field) {
      if (!unsafeIsSetExplicit(f, "jsonName")) {
        f.jsonName = protoCamelCase(f.name);
      }
    }
    message2.nestedType.forEach(restoreJsonNames);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/reflect/nested-types.js
  function* nestedTypes(desc) {
    switch (desc.kind) {
      case "file":
        for (const message2 of desc.messages) {
          yield message2;
          yield* nestedTypes(message2);
        }
        yield* desc.enums;
        yield* desc.services;
        yield* desc.extensions;
        break;
      case "message":
        for (const message2 of desc.nestedMessages) {
          yield message2;
          yield* nestedTypes(message2);
        }
        yield* desc.nestedEnums;
        yield* desc.nestedExtensions;
        break;
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/registry.js
  function createFileRegistry(...args) {
    const registry = createBaseRegistry();
    if (!args.length) {
      return registry;
    }
    if ("$typeName" in args[0] && args[0].$typeName == "google.protobuf.FileDescriptorSet") {
      for (const file of args[0].file) {
        addFile(file, registry);
      }
      return registry;
    }
    if ("$typeName" in args[0]) {
      let recurseDeps = function(file) {
        const deps = [];
        for (const protoFileName of file.dependency) {
          if (registry.getFile(protoFileName) != void 0) {
            continue;
          }
          if (seen.has(protoFileName)) {
            continue;
          }
          const dep = resolve(protoFileName);
          if (!dep) {
            throw new Error(`Unable to resolve ${protoFileName}, imported by ${file.name}`);
          }
          if ("kind" in dep) {
            registry.addFile(dep, false, true);
          } else {
            seen.add(dep.name);
            deps.push(dep);
          }
        }
        return deps.concat(...deps.map(recurseDeps));
      };
      const input = args[0];
      const resolve = args[1];
      const seen = /* @__PURE__ */ new Set();
      for (const file of [input, ...recurseDeps(input)].reverse()) {
        addFile(file, registry);
      }
    } else {
      for (const fileReg of args) {
        for (const file of fileReg.files) {
          registry.addFile(file);
        }
      }
    }
    return registry;
  }
  function createBaseRegistry() {
    const types = /* @__PURE__ */ new Map();
    const extendees = /* @__PURE__ */ new Map();
    const files = /* @__PURE__ */ new Map();
    return {
      kind: "registry",
      types,
      extendees,
      [Symbol.iterator]() {
        return types.values();
      },
      get files() {
        return files.values();
      },
      addFile(file, skipTypes, withDeps) {
        files.set(file.proto.name, file);
        if (!skipTypes) {
          for (const type of nestedTypes(file)) {
            this.add(type);
          }
        }
        if (withDeps) {
          for (const f of file.dependencies) {
            this.addFile(f, skipTypes, withDeps);
          }
        }
      },
      add(desc) {
        if (desc.kind == "extension") {
          let numberToExt = extendees.get(desc.extendee.typeName);
          if (!numberToExt) {
            extendees.set(
              desc.extendee.typeName,
              // biome-ignore lint/suspicious/noAssignInExpressions: no
              numberToExt = /* @__PURE__ */ new Map()
            );
          }
          numberToExt.set(desc.number, desc);
        }
        types.set(desc.typeName, desc);
      },
      get(typeName) {
        return types.get(typeName);
      },
      getFile(fileName) {
        return files.get(fileName);
      },
      getMessage(typeName) {
        const t = types.get(typeName);
        return (t === null || t === void 0 ? void 0 : t.kind) == "message" ? t : void 0;
      },
      getEnum(typeName) {
        const t = types.get(typeName);
        return (t === null || t === void 0 ? void 0 : t.kind) == "enum" ? t : void 0;
      },
      getExtension(typeName) {
        const t = types.get(typeName);
        return (t === null || t === void 0 ? void 0 : t.kind) == "extension" ? t : void 0;
      },
      getExtensionFor(extendee, no) {
        var _a;
        return (_a = extendees.get(extendee.typeName)) === null || _a === void 0 ? void 0 : _a.get(no);
      },
      getService(typeName) {
        const t = types.get(typeName);
        return (t === null || t === void 0 ? void 0 : t.kind) == "service" ? t : void 0;
      }
    };
  }
  var EDITION_PROTO22 = 998;
  var EDITION_PROTO32 = 999;
  var EDITION_UNSTABLE = 9999;
  var TYPE_STRING = 9;
  var TYPE_GROUP = 10;
  var TYPE_MESSAGE = 11;
  var TYPE_BYTES = 12;
  var TYPE_ENUM = 14;
  var LABEL_REPEATED = 3;
  var LABEL_REQUIRED = 2;
  var JS_STRING = 1;
  var IDEMPOTENCY_UNKNOWN = 0;
  var EXPLICIT = 1;
  var IMPLICIT3 = 2;
  var LEGACY_REQUIRED2 = 3;
  var PACKED = 1;
  var DELIMITED = 2;
  var OPEN = 1;
  var VERIFY = 2;
  var maximumEdition = 1001;
  var featureDefaults = {
    // EDITION_PROTO2
    998: {
      fieldPresence: 1,
      // EXPLICIT,
      enumType: 2,
      // CLOSED,
      repeatedFieldEncoding: 2,
      // EXPANDED,
      utf8Validation: 3,
      // NONE,
      messageEncoding: 1,
      // LENGTH_PREFIXED,
      jsonFormat: 2,
      // LEGACY_BEST_EFFORT,
      enforceNamingStyle: 2,
      // STYLE_LEGACY,
      defaultSymbolVisibility: 1
      // EXPORT_ALL,
    },
    // EDITION_PROTO3
    999: {
      fieldPresence: 2,
      // IMPLICIT,
      enumType: 1,
      // OPEN,
      repeatedFieldEncoding: 1,
      // PACKED,
      utf8Validation: 2,
      // VERIFY,
      messageEncoding: 1,
      // LENGTH_PREFIXED,
      jsonFormat: 1,
      // ALLOW,
      enforceNamingStyle: 2,
      // STYLE_LEGACY,
      defaultSymbolVisibility: 1
      // EXPORT_ALL,
    },
    // EDITION_2023
    1e3: {
      fieldPresence: 1,
      // EXPLICIT,
      enumType: 1,
      // OPEN,
      repeatedFieldEncoding: 1,
      // PACKED,
      utf8Validation: 2,
      // VERIFY,
      messageEncoding: 1,
      // LENGTH_PREFIXED,
      jsonFormat: 1,
      // ALLOW,
      enforceNamingStyle: 2,
      // STYLE_LEGACY,
      defaultSymbolVisibility: 1
      // EXPORT_ALL,
    },
    // EDITION_2024
    1001: {
      fieldPresence: 1,
      // EXPLICIT,
      enumType: 1,
      // OPEN,
      repeatedFieldEncoding: 1,
      // PACKED,
      utf8Validation: 2,
      // VERIFY,
      messageEncoding: 1,
      // LENGTH_PREFIXED,
      jsonFormat: 1,
      // ALLOW,
      enforceNamingStyle: 1,
      // STYLE2024,
      defaultSymbolVisibility: 2
      // EXPORT_TOP_LEVEL,
    }
  };
  function addFile(proto, reg) {
    var _a, _b;
    const file = {
      kind: "file",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      edition: getFileEdition(proto),
      name: proto.name.replace(/\.proto$/, ""),
      dependencies: findFileDependencies(proto, reg),
      enums: [],
      messages: [],
      extensions: [],
      services: [],
      toString() {
        return `file ${proto.name}`;
      }
    };
    const mapEntriesStore = /* @__PURE__ */ new Map();
    const mapEntries = {
      get(typeName) {
        return mapEntriesStore.get(typeName);
      },
      add(desc) {
        var _a2;
        assert(((_a2 = desc.proto.options) === null || _a2 === void 0 ? void 0 : _a2.mapEntry) === true);
        mapEntriesStore.set(desc.typeName, desc);
      }
    };
    for (const enumProto of proto.enumType) {
      addEnum(enumProto, file, void 0, reg);
    }
    for (const messageProto of proto.messageType) {
      addMessage(messageProto, file, void 0, reg, mapEntries);
    }
    for (const serviceProto of proto.service) {
      addService(serviceProto, file, reg);
    }
    addExtensions(file, reg);
    for (const mapEntry of mapEntriesStore.values()) {
      addFields(mapEntry, reg, mapEntries);
    }
    for (const message2 of file.messages) {
      addFields(message2, reg, mapEntries);
      addExtensions(message2, reg);
    }
    reg.addFile(file, true);
  }
  function addExtensions(desc, reg) {
    switch (desc.kind) {
      case "file":
        for (const proto of desc.proto.extension) {
          const ext = newField(proto, desc, reg);
          desc.extensions.push(ext);
          reg.add(ext);
        }
        break;
      case "message":
        for (const proto of desc.proto.extension) {
          const ext = newField(proto, desc, reg);
          desc.nestedExtensions.push(ext);
          reg.add(ext);
        }
        for (const message2 of desc.nestedMessages) {
          addExtensions(message2, reg);
        }
        break;
    }
  }
  function addFields(message2, reg, mapEntries) {
    const allOneofs = message2.proto.oneofDecl.map((proto) => newOneof(proto, message2));
    const oneofsSeen = /* @__PURE__ */ new Set();
    for (const proto of message2.proto.field) {
      const oneof = findOneof(proto, allOneofs);
      const field = newField(proto, message2, reg, oneof, mapEntries);
      message2.fields.push(field);
      message2.field[field.localName] = field;
      if (oneof === void 0) {
        message2.members.push(field);
      } else {
        oneof.fields.push(field);
        if (!oneofsSeen.has(oneof)) {
          oneofsSeen.add(oneof);
          message2.members.push(oneof);
        }
      }
    }
    for (const oneof of allOneofs.filter((o) => oneofsSeen.has(o))) {
      message2.oneofs.push(oneof);
    }
    for (const child of message2.nestedMessages) {
      addFields(child, reg, mapEntries);
    }
  }
  function addEnum(proto, file, parent, reg) {
    var _a, _b, _c, _d, _e;
    const sharedPrefix = findEnumSharedPrefix(proto.name, proto.value);
    const desc = {
      kind: "enum",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      file,
      parent,
      open: true,
      name: proto.name,
      typeName: makeTypeName(proto, parent, file),
      value: {},
      values: [],
      sharedPrefix,
      toString() {
        return `enum ${this.typeName}`;
      }
    };
    desc.open = isEnumOpen(desc);
    reg.add(desc);
    for (const p of proto.value) {
      const name = p.name;
      desc.values.push(
        // biome-ignore lint/suspicious/noAssignInExpressions: no
        desc.value[p.number] = {
          kind: "enum_value",
          proto: p,
          deprecated: (_d = (_c = p.options) === null || _c === void 0 ? void 0 : _c.deprecated) !== null && _d !== void 0 ? _d : false,
          parent: desc,
          name,
          localName: safeObjectProperty(sharedPrefix == void 0 ? name : name.substring(sharedPrefix.length)),
          number: p.number,
          toString() {
            return `enum value ${desc.typeName}.${name}`;
          }
        }
      );
    }
    ((_e = parent === null || parent === void 0 ? void 0 : parent.nestedEnums) !== null && _e !== void 0 ? _e : file.enums).push(desc);
  }
  function addMessage(proto, file, parent, reg, mapEntries) {
    var _a, _b, _c, _d;
    const desc = {
      kind: "message",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      file,
      parent,
      name: proto.name,
      typeName: makeTypeName(proto, parent, file),
      fields: [],
      field: {},
      oneofs: [],
      members: [],
      nestedEnums: [],
      nestedMessages: [],
      nestedExtensions: [],
      toString() {
        return `message ${this.typeName}`;
      }
    };
    if (((_c = proto.options) === null || _c === void 0 ? void 0 : _c.mapEntry) === true) {
      mapEntries.add(desc);
    } else {
      ((_d = parent === null || parent === void 0 ? void 0 : parent.nestedMessages) !== null && _d !== void 0 ? _d : file.messages).push(desc);
      reg.add(desc);
    }
    for (const enumProto of proto.enumType) {
      addEnum(enumProto, file, desc, reg);
    }
    for (const messageProto of proto.nestedType) {
      addMessage(messageProto, file, desc, reg, mapEntries);
    }
  }
  function addService(proto, file, reg) {
    var _a, _b;
    const desc = {
      kind: "service",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      file,
      name: proto.name,
      typeName: makeTypeName(proto, void 0, file),
      methods: [],
      method: {},
      toString() {
        return `service ${this.typeName}`;
      }
    };
    file.services.push(desc);
    reg.add(desc);
    for (const methodProto of proto.method) {
      const method = newMethod(methodProto, desc, reg);
      desc.methods.push(method);
      desc.method[method.localName] = method;
    }
  }
  function newMethod(proto, parent, reg) {
    var _a, _b, _c, _d;
    let methodKind;
    if (proto.clientStreaming && proto.serverStreaming) {
      methodKind = "bidi_streaming";
    } else if (proto.clientStreaming) {
      methodKind = "client_streaming";
    } else if (proto.serverStreaming) {
      methodKind = "server_streaming";
    } else {
      methodKind = "unary";
    }
    const input = reg.getMessage(trimLeadingDot(proto.inputType));
    const output = reg.getMessage(trimLeadingDot(proto.outputType));
    assert(input, `invalid MethodDescriptorProto: input_type ${proto.inputType} not found`);
    assert(output, `invalid MethodDescriptorProto: output_type ${proto.inputType} not found`);
    const name = proto.name;
    return {
      kind: "rpc",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      parent,
      name,
      localName: safeObjectProperty(name.length ? safeObjectProperty(name[0].toLowerCase() + name.substring(1)) : name),
      methodKind,
      input,
      output,
      idempotency: (_d = (_c = proto.options) === null || _c === void 0 ? void 0 : _c.idempotencyLevel) !== null && _d !== void 0 ? _d : IDEMPOTENCY_UNKNOWN,
      toString() {
        return `rpc ${parent.typeName}.${name}`;
      }
    };
  }
  function newOneof(proto, parent) {
    return {
      kind: "oneof",
      proto,
      deprecated: false,
      parent,
      fields: [],
      name: proto.name,
      localName: safeObjectProperty(protoCamelCase(proto.name)),
      toString() {
        return `oneof ${parent.typeName}.${this.name}`;
      }
    };
  }
  function newField(proto, parentOrFile, reg, oneof, mapEntries) {
    var _a, _b, _c;
    const isExtension = mapEntries === void 0;
    const field = {
      kind: "field",
      proto,
      deprecated: (_b = (_a = proto.options) === null || _a === void 0 ? void 0 : _a.deprecated) !== null && _b !== void 0 ? _b : false,
      name: proto.name,
      number: proto.number,
      scalar: void 0,
      message: void 0,
      enum: void 0,
      presence: getFieldPresence(proto, oneof, isExtension, parentOrFile),
      utf8Validation: isUtf8Validated(proto, parentOrFile),
      listKind: void 0,
      mapKind: void 0,
      mapKey: void 0,
      delimitedEncoding: void 0,
      packed: void 0,
      longAsString: false,
      getDefaultValue: void 0
    };
    if (isExtension) {
      const file = parentOrFile.kind == "file" ? parentOrFile : parentOrFile.file;
      const parent = parentOrFile.kind == "file" ? void 0 : parentOrFile;
      const typeName = makeTypeName(proto, parent, file);
      field.kind = "extension";
      field.file = file;
      field.parent = parent;
      field.oneof = void 0;
      field.typeName = typeName;
      field.jsonName = `[${typeName}]`;
      field.toString = () => `extension ${typeName}`;
      const extendee = reg.getMessage(trimLeadingDot(proto.extendee));
      assert(extendee, `invalid FieldDescriptorProto: extendee ${proto.extendee} not found`);
      field.extendee = extendee;
    } else {
      const parent = parentOrFile;
      assert(parent.kind == "message");
      field.parent = parent;
      field.oneof = oneof;
      field.localName = oneof ? protoCamelCase(proto.name) : safeObjectProperty(protoCamelCase(proto.name));
      field.jsonName = proto.jsonName;
      field.toString = () => `field ${parent.typeName}.${proto.name}`;
    }
    const label = proto.label;
    const type = proto.type;
    const jstype = (_c = proto.options) === null || _c === void 0 ? void 0 : _c.jstype;
    if (label === LABEL_REPEATED) {
      const mapEntry = type == TYPE_MESSAGE ? mapEntries === null || mapEntries === void 0 ? void 0 : mapEntries.get(trimLeadingDot(proto.typeName)) : void 0;
      if (mapEntry) {
        field.fieldKind = "map";
        const { key, value } = findMapEntryFields(mapEntry);
        field.mapKey = key.scalar;
        field.mapKind = value.fieldKind;
        field.message = value.message;
        field.delimitedEncoding = false;
        field.enum = value.enum;
        field.scalar = value.scalar;
        return field;
      }
      field.fieldKind = "list";
      switch (type) {
        case TYPE_MESSAGE:
        case TYPE_GROUP:
          field.listKind = "message";
          field.message = reg.getMessage(trimLeadingDot(proto.typeName));
          assert(field.message);
          field.delimitedEncoding = isDelimitedEncoding(proto, parentOrFile);
          break;
        case TYPE_ENUM:
          field.listKind = "enum";
          field.enum = reg.getEnum(trimLeadingDot(proto.typeName));
          assert(field.enum);
          break;
        default:
          field.listKind = "scalar";
          field.scalar = type;
          field.longAsString = jstype == JS_STRING;
          break;
      }
      field.packed = isPackedField(proto, parentOrFile);
      return field;
    }
    switch (type) {
      case TYPE_MESSAGE:
      case TYPE_GROUP:
        field.fieldKind = "message";
        field.message = reg.getMessage(trimLeadingDot(proto.typeName));
        assert(field.message, `invalid FieldDescriptorProto: type_name ${proto.typeName} not found`);
        field.delimitedEncoding = isDelimitedEncoding(proto, parentOrFile);
        field.getDefaultValue = () => void 0;
        break;
      case TYPE_ENUM: {
        const enumeration = reg.getEnum(trimLeadingDot(proto.typeName));
        assert(enumeration !== void 0, `invalid FieldDescriptorProto: type_name ${proto.typeName} not found`);
        field.fieldKind = "enum";
        field.enum = reg.getEnum(trimLeadingDot(proto.typeName));
        field.getDefaultValue = () => {
          return unsafeIsSetExplicit(proto, "defaultValue") ? parseTextFormatEnumValue(enumeration, proto.defaultValue) : void 0;
        };
        break;
      }
      default: {
        field.fieldKind = "scalar";
        field.scalar = type;
        field.longAsString = jstype == JS_STRING;
        field.getDefaultValue = () => {
          return unsafeIsSetExplicit(proto, "defaultValue") ? parseTextFormatScalarValue(type, proto.defaultValue) : void 0;
        };
        break;
      }
    }
    return field;
  }
  function getFileEdition(proto) {
    switch (proto.syntax) {
      case "":
      case "proto2":
        return EDITION_PROTO22;
      case "proto3":
        return EDITION_PROTO32;
      case "editions":
        if (proto.edition === EDITION_UNSTABLE) {
          return maximumEdition;
        }
        if (proto.edition in featureDefaults) {
          return proto.edition;
        }
        throw new Error(`${proto.name}: unsupported edition`);
      default:
        throw new Error(`${proto.name}: unsupported syntax "${proto.syntax}"`);
    }
  }
  function findFileDependencies(proto, reg) {
    return proto.dependency.map((wantName) => {
      const dep = reg.getFile(wantName);
      if (!dep) {
        throw new Error(`Cannot find ${wantName}, imported by ${proto.name}`);
      }
      return dep;
    });
  }
  function findEnumSharedPrefix(enumName, values) {
    const prefix = camelToSnakeCase(enumName) + "_";
    for (const value of values) {
      if (!value.name.toLowerCase().startsWith(prefix)) {
        return void 0;
      }
      const shortName = value.name.substring(prefix.length);
      if (shortName.length == 0) {
        return void 0;
      }
      if (/^\d/.test(shortName)) {
        return void 0;
      }
    }
    return prefix;
  }
  function camelToSnakeCase(camel) {
    return (camel.substring(0, 1) + camel.substring(1).replace(/[A-Z]/g, (c) => "_" + c)).toLowerCase();
  }
  function makeTypeName(proto, parent, file) {
    let typeName;
    if (parent) {
      typeName = `${parent.typeName}.${proto.name}`;
    } else if (file.proto.package.length > 0) {
      typeName = `${file.proto.package}.${proto.name}`;
    } else {
      typeName = `${proto.name}`;
    }
    return typeName;
  }
  function trimLeadingDot(typeName) {
    return typeName.startsWith(".") ? typeName.substring(1) : typeName;
  }
  function findOneof(proto, allOneofs) {
    if (!unsafeIsSetExplicit(proto, "oneofIndex")) {
      return void 0;
    }
    if (proto.proto3Optional) {
      return void 0;
    }
    const oneof = allOneofs[proto.oneofIndex];
    assert(oneof, `invalid FieldDescriptorProto: oneof #${proto.oneofIndex} for field #${proto.number} not found`);
    return oneof;
  }
  function getFieldPresence(proto, oneof, isExtension, parent) {
    if (proto.label == LABEL_REQUIRED) {
      return LEGACY_REQUIRED2;
    }
    if (proto.label == LABEL_REPEATED) {
      return IMPLICIT3;
    }
    if (!!oneof || proto.proto3Optional) {
      return EXPLICIT;
    }
    if (isExtension) {
      return EXPLICIT;
    }
    const resolved = resolveFeature("fieldPresence", { proto, parent });
    if (resolved == IMPLICIT3 && (proto.type == TYPE_MESSAGE || proto.type == TYPE_GROUP)) {
      return EXPLICIT;
    }
    return resolved;
  }
  function isPackedField(proto, parent) {
    if (proto.label != LABEL_REPEATED) {
      return false;
    }
    switch (proto.type) {
      case TYPE_STRING:
      case TYPE_BYTES:
      case TYPE_GROUP:
      case TYPE_MESSAGE:
        return false;
    }
    const o = proto.options;
    if (o && unsafeIsSetExplicit(o, "packed")) {
      return o.packed;
    }
    return PACKED == resolveFeature("repeatedFieldEncoding", {
      proto,
      parent
    });
  }
  function findMapEntryFields(mapEntry) {
    const key = mapEntry.fields.find((f) => f.number === 1);
    const value = mapEntry.fields.find((f) => f.number === 2);
    assert(key && key.fieldKind == "scalar" && key.scalar != ScalarType.BYTES && key.scalar != ScalarType.FLOAT && key.scalar != ScalarType.DOUBLE && value && value.fieldKind != "list" && value.fieldKind != "map");
    return { key, value };
  }
  function isEnumOpen(desc) {
    var _a;
    return OPEN == resolveFeature("enumType", {
      proto: desc.proto,
      parent: (_a = desc.parent) !== null && _a !== void 0 ? _a : desc.file
    });
  }
  function isDelimitedEncoding(proto, parent) {
    if (proto.type == TYPE_GROUP) {
      return true;
    }
    return DELIMITED == resolveFeature("messageEncoding", {
      proto,
      parent
    });
  }
  function isUtf8Validated(proto, parent) {
    return VERIFY == resolveFeature("utf8Validation", {
      proto,
      parent
    });
  }
  function resolveFeature(name, ref) {
    var _a, _b;
    const featureSet = (_a = ref.proto.options) === null || _a === void 0 ? void 0 : _a.features;
    if (featureSet) {
      const val = featureSet[name];
      if (val != 0) {
        return val;
      }
    }
    if ("kind" in ref) {
      if (ref.kind == "message") {
        return resolveFeature(name, (_b = ref.parent) !== null && _b !== void 0 ? _b : ref.file);
      }
      const editionDefaults = featureDefaults[ref.edition];
      if (!editionDefaults) {
        throw new Error(`feature default for edition ${ref.edition} not found`);
      }
      return editionDefaults[name];
    }
    return resolveFeature(name, ref.parent);
  }
  function assert(condition, msg) {
    if (!condition) {
      throw new Error(msg);
    }
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/boot.js
  function boot(boot3) {
    const root4 = bootFileDescriptorProto(boot3);
    root4.messageType.forEach(restoreJsonNames);
    const reg = createFileRegistry(root4, () => void 0);
    return reg.getFile(root4.name);
  }
  function bootFileDescriptorProto(init) {
    const proto = /* @__PURE__ */ Object.create({
      syntax: "",
      edition: 0
    });
    return Object.assign(proto, Object.assign(Object.assign({ $typeName: "google.protobuf.FileDescriptorProto", dependency: [], publicDependency: [], weakDependency: [], optionDependency: [], service: [], extension: [] }, init), { messageType: init.messageType.map(bootDescriptorProto), enumType: init.enumType.map(bootEnumDescriptorProto) }));
  }
  function bootDescriptorProto(init) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const proto = /* @__PURE__ */ Object.create({
      visibility: 0
    });
    return Object.assign(proto, {
      $typeName: "google.protobuf.DescriptorProto",
      name: init.name,
      field: (_b = (_a = init.field) === null || _a === void 0 ? void 0 : _a.map(bootFieldDescriptorProto)) !== null && _b !== void 0 ? _b : [],
      extension: [],
      nestedType: (_d = (_c = init.nestedType) === null || _c === void 0 ? void 0 : _c.map(bootDescriptorProto)) !== null && _d !== void 0 ? _d : [],
      enumType: (_f = (_e = init.enumType) === null || _e === void 0 ? void 0 : _e.map(bootEnumDescriptorProto)) !== null && _f !== void 0 ? _f : [],
      extensionRange: (_h = (_g = init.extensionRange) === null || _g === void 0 ? void 0 : _g.map((e) => Object.assign({ $typeName: "google.protobuf.DescriptorProto.ExtensionRange" }, e))) !== null && _h !== void 0 ? _h : [],
      oneofDecl: [],
      reservedRange: [],
      reservedName: []
    });
  }
  function bootFieldDescriptorProto(init) {
    const proto = /* @__PURE__ */ Object.create({
      label: 1,
      typeName: "",
      extendee: "",
      defaultValue: "",
      oneofIndex: 0,
      jsonName: "",
      proto3Optional: false
    });
    return Object.assign(proto, Object.assign(Object.assign({ $typeName: "google.protobuf.FieldDescriptorProto" }, init), { options: init.options ? bootFieldOptions(init.options) : void 0 }));
  }
  function bootFieldOptions(init) {
    var _a, _b, _c;
    const proto = /* @__PURE__ */ Object.create({
      ctype: 0,
      packed: false,
      jstype: 0,
      lazy: false,
      unverifiedLazy: false,
      deprecated: false,
      weak: false,
      debugRedact: false,
      retention: 0
    });
    return Object.assign(proto, Object.assign(Object.assign({ $typeName: "google.protobuf.FieldOptions" }, init), { targets: (_a = init.targets) !== null && _a !== void 0 ? _a : [], editionDefaults: (_c = (_b = init.editionDefaults) === null || _b === void 0 ? void 0 : _b.map((e) => Object.assign({ $typeName: "google.protobuf.FieldOptions.EditionDefault" }, e))) !== null && _c !== void 0 ? _c : [], uninterpretedOption: [] }));
  }
  function bootEnumDescriptorProto(init) {
    const proto = /* @__PURE__ */ Object.create({
      visibility: 0
    });
    return Object.assign(proto, {
      $typeName: "google.protobuf.EnumDescriptorProto",
      name: init.name,
      reservedName: [],
      reservedRange: [],
      value: init.value.map((e) => Object.assign({ $typeName: "google.protobuf.EnumValueDescriptorProto" }, e))
    });
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/message.js
  function messageDesc(file, path, ...paths) {
    return paths.reduce((acc, cur) => acc.nestedMessages[cur], file.messages[path]);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/enum.js
  function enumDesc(file, path, ...paths) {
    if (paths.length == 0) {
      return file.enums[path];
    }
    const e = paths.pop();
    return paths.reduce((acc, cur) => acc.nestedMessages[cur], file.messages[path]).nestedEnums[e];
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wkt/gen/google/protobuf/descriptor_pb.js
  var file_google_protobuf_descriptor = /* @__PURE__ */ boot({ "name": "google/protobuf/descriptor.proto", "package": "google.protobuf", "messageType": [{ "name": "FileDescriptorSet", "field": [{ "name": "file", "number": 1, "type": 11, "label": 3, "typeName": ".google.protobuf.FileDescriptorProto" }], "extensionRange": [{ "start": 536e6, "end": 536000001 }] }, { "name": "FileDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "package", "number": 2, "type": 9, "label": 1 }, { "name": "dependency", "number": 3, "type": 9, "label": 3 }, { "name": "public_dependency", "number": 10, "type": 5, "label": 3 }, { "name": "weak_dependency", "number": 11, "type": 5, "label": 3 }, { "name": "option_dependency", "number": 15, "type": 9, "label": 3 }, { "name": "message_type", "number": 4, "type": 11, "label": 3, "typeName": ".google.protobuf.DescriptorProto" }, { "name": "enum_type", "number": 5, "type": 11, "label": 3, "typeName": ".google.protobuf.EnumDescriptorProto" }, { "name": "service", "number": 6, "type": 11, "label": 3, "typeName": ".google.protobuf.ServiceDescriptorProto" }, { "name": "extension", "number": 7, "type": 11, "label": 3, "typeName": ".google.protobuf.FieldDescriptorProto" }, { "name": "options", "number": 8, "type": 11, "label": 1, "typeName": ".google.protobuf.FileOptions" }, { "name": "source_code_info", "number": 9, "type": 11, "label": 1, "typeName": ".google.protobuf.SourceCodeInfo" }, { "name": "syntax", "number": 12, "type": 9, "label": 1 }, { "name": "edition", "number": 14, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }] }, { "name": "DescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "field", "number": 2, "type": 11, "label": 3, "typeName": ".google.protobuf.FieldDescriptorProto" }, { "name": "extension", "number": 6, "type": 11, "label": 3, "typeName": ".google.protobuf.FieldDescriptorProto" }, { "name": "nested_type", "number": 3, "type": 11, "label": 3, "typeName": ".google.protobuf.DescriptorProto" }, { "name": "enum_type", "number": 4, "type": 11, "label": 3, "typeName": ".google.protobuf.EnumDescriptorProto" }, { "name": "extension_range", "number": 5, "type": 11, "label": 3, "typeName": ".google.protobuf.DescriptorProto.ExtensionRange" }, { "name": "oneof_decl", "number": 8, "type": 11, "label": 3, "typeName": ".google.protobuf.OneofDescriptorProto" }, { "name": "options", "number": 7, "type": 11, "label": 1, "typeName": ".google.protobuf.MessageOptions" }, { "name": "reserved_range", "number": 9, "type": 11, "label": 3, "typeName": ".google.protobuf.DescriptorProto.ReservedRange" }, { "name": "reserved_name", "number": 10, "type": 9, "label": 3 }, { "name": "visibility", "number": 11, "type": 14, "label": 1, "typeName": ".google.protobuf.SymbolVisibility" }], "nestedType": [{ "name": "ExtensionRange", "field": [{ "name": "start", "number": 1, "type": 5, "label": 1 }, { "name": "end", "number": 2, "type": 5, "label": 1 }, { "name": "options", "number": 3, "type": 11, "label": 1, "typeName": ".google.protobuf.ExtensionRangeOptions" }] }, { "name": "ReservedRange", "field": [{ "name": "start", "number": 1, "type": 5, "label": 1 }, { "name": "end", "number": 2, "type": 5, "label": 1 }] }] }, { "name": "ExtensionRangeOptions", "field": [{ "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }, { "name": "declaration", "number": 2, "type": 11, "label": 3, "typeName": ".google.protobuf.ExtensionRangeOptions.Declaration", "options": { "retention": 2 } }, { "name": "features", "number": 50, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "verification", "number": 3, "type": 14, "label": 1, "typeName": ".google.protobuf.ExtensionRangeOptions.VerificationState", "defaultValue": "UNVERIFIED", "options": { "retention": 2 } }], "nestedType": [{ "name": "Declaration", "field": [{ "name": "number", "number": 1, "type": 5, "label": 1 }, { "name": "full_name", "number": 2, "type": 9, "label": 1 }, { "name": "type", "number": 3, "type": 9, "label": 1 }, { "name": "reserved", "number": 5, "type": 8, "label": 1 }, { "name": "repeated", "number": 6, "type": 8, "label": 1 }] }], "enumType": [{ "name": "VerificationState", "value": [{ "name": "DECLARATION", "number": 0 }, { "name": "UNVERIFIED", "number": 1 }] }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "FieldDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "number", "number": 3, "type": 5, "label": 1 }, { "name": "label", "number": 4, "type": 14, "label": 1, "typeName": ".google.protobuf.FieldDescriptorProto.Label" }, { "name": "type", "number": 5, "type": 14, "label": 1, "typeName": ".google.protobuf.FieldDescriptorProto.Type" }, { "name": "type_name", "number": 6, "type": 9, "label": 1 }, { "name": "extendee", "number": 2, "type": 9, "label": 1 }, { "name": "default_value", "number": 7, "type": 9, "label": 1 }, { "name": "oneof_index", "number": 9, "type": 5, "label": 1 }, { "name": "json_name", "number": 10, "type": 9, "label": 1 }, { "name": "options", "number": 8, "type": 11, "label": 1, "typeName": ".google.protobuf.FieldOptions" }, { "name": "proto3_optional", "number": 17, "type": 8, "label": 1 }], "enumType": [{ "name": "Type", "value": [{ "name": "TYPE_DOUBLE", "number": 1 }, { "name": "TYPE_FLOAT", "number": 2 }, { "name": "TYPE_INT64", "number": 3 }, { "name": "TYPE_UINT64", "number": 4 }, { "name": "TYPE_INT32", "number": 5 }, { "name": "TYPE_FIXED64", "number": 6 }, { "name": "TYPE_FIXED32", "number": 7 }, { "name": "TYPE_BOOL", "number": 8 }, { "name": "TYPE_STRING", "number": 9 }, { "name": "TYPE_GROUP", "number": 10 }, { "name": "TYPE_MESSAGE", "number": 11 }, { "name": "TYPE_BYTES", "number": 12 }, { "name": "TYPE_UINT32", "number": 13 }, { "name": "TYPE_ENUM", "number": 14 }, { "name": "TYPE_SFIXED32", "number": 15 }, { "name": "TYPE_SFIXED64", "number": 16 }, { "name": "TYPE_SINT32", "number": 17 }, { "name": "TYPE_SINT64", "number": 18 }] }, { "name": "Label", "value": [{ "name": "LABEL_OPTIONAL", "number": 1 }, { "name": "LABEL_REPEATED", "number": 3 }, { "name": "LABEL_REQUIRED", "number": 2 }] }] }, { "name": "OneofDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "options", "number": 2, "type": 11, "label": 1, "typeName": ".google.protobuf.OneofOptions" }] }, { "name": "EnumDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "value", "number": 2, "type": 11, "label": 3, "typeName": ".google.protobuf.EnumValueDescriptorProto" }, { "name": "options", "number": 3, "type": 11, "label": 1, "typeName": ".google.protobuf.EnumOptions" }, { "name": "reserved_range", "number": 4, "type": 11, "label": 3, "typeName": ".google.protobuf.EnumDescriptorProto.EnumReservedRange" }, { "name": "reserved_name", "number": 5, "type": 9, "label": 3 }, { "name": "visibility", "number": 6, "type": 14, "label": 1, "typeName": ".google.protobuf.SymbolVisibility" }], "nestedType": [{ "name": "EnumReservedRange", "field": [{ "name": "start", "number": 1, "type": 5, "label": 1 }, { "name": "end", "number": 2, "type": 5, "label": 1 }] }] }, { "name": "EnumValueDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "number", "number": 2, "type": 5, "label": 1 }, { "name": "options", "number": 3, "type": 11, "label": 1, "typeName": ".google.protobuf.EnumValueOptions" }] }, { "name": "ServiceDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "method", "number": 2, "type": 11, "label": 3, "typeName": ".google.protobuf.MethodDescriptorProto" }, { "name": "options", "number": 3, "type": 11, "label": 1, "typeName": ".google.protobuf.ServiceOptions" }] }, { "name": "MethodDescriptorProto", "field": [{ "name": "name", "number": 1, "type": 9, "label": 1 }, { "name": "input_type", "number": 2, "type": 9, "label": 1 }, { "name": "output_type", "number": 3, "type": 9, "label": 1 }, { "name": "options", "number": 4, "type": 11, "label": 1, "typeName": ".google.protobuf.MethodOptions" }, { "name": "client_streaming", "number": 5, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "server_streaming", "number": 6, "type": 8, "label": 1, "defaultValue": "false" }] }, { "name": "FileOptions", "field": [{ "name": "java_package", "number": 1, "type": 9, "label": 1 }, { "name": "java_outer_classname", "number": 8, "type": 9, "label": 1 }, { "name": "java_multiple_files", "number": 10, "type": 8, "label": 1, "defaultValue": "false", "options": {} }, { "name": "java_generate_equals_and_hash", "number": 20, "type": 8, "label": 1, "options": { "deprecated": true } }, { "name": "java_string_check_utf8", "number": 27, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "optimize_for", "number": 9, "type": 14, "label": 1, "typeName": ".google.protobuf.FileOptions.OptimizeMode", "defaultValue": "SPEED" }, { "name": "go_package", "number": 11, "type": 9, "label": 1 }, { "name": "cc_generic_services", "number": 16, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "java_generic_services", "number": 17, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "py_generic_services", "number": 18, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "deprecated", "number": 23, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "cc_enable_arenas", "number": 31, "type": 8, "label": 1, "defaultValue": "true" }, { "name": "objc_class_prefix", "number": 36, "type": 9, "label": 1 }, { "name": "csharp_namespace", "number": 37, "type": 9, "label": 1 }, { "name": "swift_prefix", "number": 39, "type": 9, "label": 1 }, { "name": "php_class_prefix", "number": 40, "type": 9, "label": 1 }, { "name": "php_namespace", "number": 41, "type": 9, "label": 1 }, { "name": "php_metadata_namespace", "number": 44, "type": 9, "label": 1 }, { "name": "ruby_package", "number": 45, "type": 9, "label": 1 }, { "name": "features", "number": 50, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "enumType": [{ "name": "OptimizeMode", "value": [{ "name": "SPEED", "number": 1 }, { "name": "CODE_SIZE", "number": 2 }, { "name": "LITE_RUNTIME", "number": 3 }] }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "MessageOptions", "field": [{ "name": "message_set_wire_format", "number": 1, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "no_standard_descriptor_accessor", "number": 2, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "deprecated", "number": 3, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "map_entry", "number": 7, "type": 8, "label": 1 }, { "name": "deprecated_legacy_json_field_conflicts", "number": 11, "type": 8, "label": 1, "options": { "deprecated": true } }, { "name": "features", "number": 12, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "FieldOptions", "field": [{ "name": "ctype", "number": 1, "type": 14, "label": 1, "typeName": ".google.protobuf.FieldOptions.CType", "defaultValue": "STRING" }, { "name": "packed", "number": 2, "type": 8, "label": 1 }, { "name": "jstype", "number": 6, "type": 14, "label": 1, "typeName": ".google.protobuf.FieldOptions.JSType", "defaultValue": "JS_NORMAL" }, { "name": "lazy", "number": 5, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "unverified_lazy", "number": 15, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "deprecated", "number": 3, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "weak", "number": 10, "type": 8, "label": 1, "defaultValue": "false", "options": { "deprecated": true } }, { "name": "debug_redact", "number": 16, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "retention", "number": 17, "type": 14, "label": 1, "typeName": ".google.protobuf.FieldOptions.OptionRetention" }, { "name": "targets", "number": 19, "type": 14, "label": 3, "typeName": ".google.protobuf.FieldOptions.OptionTargetType" }, { "name": "edition_defaults", "number": 20, "type": 11, "label": 3, "typeName": ".google.protobuf.FieldOptions.EditionDefault" }, { "name": "features", "number": 21, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "feature_support", "number": 22, "type": 11, "label": 1, "typeName": ".google.protobuf.FieldOptions.FeatureSupport" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "nestedType": [{ "name": "EditionDefault", "field": [{ "name": "edition", "number": 3, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "value", "number": 2, "type": 9, "label": 1 }] }, { "name": "FeatureSupport", "field": [{ "name": "edition_introduced", "number": 1, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "edition_deprecated", "number": 2, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "deprecation_warning", "number": 3, "type": 9, "label": 1 }, { "name": "edition_removed", "number": 4, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "removal_error", "number": 5, "type": 9, "label": 1 }] }], "enumType": [{ "name": "CType", "value": [{ "name": "STRING", "number": 0 }, { "name": "CORD", "number": 1 }, { "name": "STRING_PIECE", "number": 2 }] }, { "name": "JSType", "value": [{ "name": "JS_NORMAL", "number": 0 }, { "name": "JS_STRING", "number": 1 }, { "name": "JS_NUMBER", "number": 2 }] }, { "name": "OptionRetention", "value": [{ "name": "RETENTION_UNKNOWN", "number": 0 }, { "name": "RETENTION_RUNTIME", "number": 1 }, { "name": "RETENTION_SOURCE", "number": 2 }] }, { "name": "OptionTargetType", "value": [{ "name": "TARGET_TYPE_UNKNOWN", "number": 0 }, { "name": "TARGET_TYPE_FILE", "number": 1 }, { "name": "TARGET_TYPE_EXTENSION_RANGE", "number": 2 }, { "name": "TARGET_TYPE_MESSAGE", "number": 3 }, { "name": "TARGET_TYPE_FIELD", "number": 4 }, { "name": "TARGET_TYPE_ONEOF", "number": 5 }, { "name": "TARGET_TYPE_ENUM", "number": 6 }, { "name": "TARGET_TYPE_ENUM_ENTRY", "number": 7 }, { "name": "TARGET_TYPE_SERVICE", "number": 8 }, { "name": "TARGET_TYPE_METHOD", "number": 9 }] }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "OneofOptions", "field": [{ "name": "features", "number": 1, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "EnumOptions", "field": [{ "name": "allow_alias", "number": 2, "type": 8, "label": 1 }, { "name": "deprecated", "number": 3, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "deprecated_legacy_json_field_conflicts", "number": 6, "type": 8, "label": 1, "options": { "deprecated": true } }, { "name": "features", "number": 7, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "EnumValueOptions", "field": [{ "name": "deprecated", "number": 1, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "features", "number": 2, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "debug_redact", "number": 3, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "feature_support", "number": 4, "type": 11, "label": 1, "typeName": ".google.protobuf.FieldOptions.FeatureSupport" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "ServiceOptions", "field": [{ "name": "features", "number": 34, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "deprecated", "number": 33, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "MethodOptions", "field": [{ "name": "deprecated", "number": 33, "type": 8, "label": 1, "defaultValue": "false" }, { "name": "idempotency_level", "number": 34, "type": 14, "label": 1, "typeName": ".google.protobuf.MethodOptions.IdempotencyLevel", "defaultValue": "IDEMPOTENCY_UNKNOWN" }, { "name": "features", "number": 35, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "uninterpreted_option", "number": 999, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption" }], "enumType": [{ "name": "IdempotencyLevel", "value": [{ "name": "IDEMPOTENCY_UNKNOWN", "number": 0 }, { "name": "NO_SIDE_EFFECTS", "number": 1 }, { "name": "IDEMPOTENT", "number": 2 }] }], "extensionRange": [{ "start": 1e3, "end": 536870912 }] }, { "name": "UninterpretedOption", "field": [{ "name": "name", "number": 2, "type": 11, "label": 3, "typeName": ".google.protobuf.UninterpretedOption.NamePart" }, { "name": "identifier_value", "number": 3, "type": 9, "label": 1 }, { "name": "positive_int_value", "number": 4, "type": 4, "label": 1 }, { "name": "negative_int_value", "number": 5, "type": 3, "label": 1 }, { "name": "double_value", "number": 6, "type": 1, "label": 1 }, { "name": "string_value", "number": 7, "type": 12, "label": 1 }, { "name": "aggregate_value", "number": 8, "type": 9, "label": 1 }], "nestedType": [{ "name": "NamePart", "field": [{ "name": "name_part", "number": 1, "type": 9, "label": 2 }, { "name": "is_extension", "number": 2, "type": 8, "label": 2 }] }] }, { "name": "FeatureSet", "field": [{ "name": "field_presence", "number": 1, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.FieldPresence", "options": { "retention": 1, "targets": [4, 1], "editionDefaults": [{ "value": "EXPLICIT", "edition": 900 }, { "value": "IMPLICIT", "edition": 999 }, { "value": "EXPLICIT", "edition": 1e3 }] } }, { "name": "enum_type", "number": 2, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.EnumType", "options": { "retention": 1, "targets": [6, 1], "editionDefaults": [{ "value": "CLOSED", "edition": 900 }, { "value": "OPEN", "edition": 999 }] } }, { "name": "repeated_field_encoding", "number": 3, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.RepeatedFieldEncoding", "options": { "retention": 1, "targets": [4, 1], "editionDefaults": [{ "value": "EXPANDED", "edition": 900 }, { "value": "PACKED", "edition": 999 }] } }, { "name": "utf8_validation", "number": 4, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.Utf8Validation", "options": { "retention": 1, "targets": [4, 1], "editionDefaults": [{ "value": "NONE", "edition": 900 }, { "value": "VERIFY", "edition": 999 }] } }, { "name": "message_encoding", "number": 5, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.MessageEncoding", "options": { "retention": 1, "targets": [4, 1], "editionDefaults": [{ "value": "LENGTH_PREFIXED", "edition": 900 }] } }, { "name": "json_format", "number": 6, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.JsonFormat", "options": { "retention": 1, "targets": [3, 6, 1], "editionDefaults": [{ "value": "LEGACY_BEST_EFFORT", "edition": 900 }, { "value": "ALLOW", "edition": 999 }] } }, { "name": "enforce_naming_style", "number": 7, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.EnforceNamingStyle", "options": { "retention": 2, "targets": [1, 2, 3, 4, 5, 6, 7, 8, 9], "editionDefaults": [{ "value": "STYLE_LEGACY", "edition": 900 }, { "value": "STYLE2024", "edition": 1001 }] } }, { "name": "default_symbol_visibility", "number": 8, "type": 14, "label": 1, "typeName": ".google.protobuf.FeatureSet.VisibilityFeature.DefaultSymbolVisibility", "options": { "retention": 2, "targets": [1], "editionDefaults": [{ "value": "EXPORT_ALL", "edition": 900 }, { "value": "EXPORT_TOP_LEVEL", "edition": 1001 }] } }], "nestedType": [{ "name": "VisibilityFeature", "enumType": [{ "name": "DefaultSymbolVisibility", "value": [{ "name": "DEFAULT_SYMBOL_VISIBILITY_UNKNOWN", "number": 0 }, { "name": "EXPORT_ALL", "number": 1 }, { "name": "EXPORT_TOP_LEVEL", "number": 2 }, { "name": "LOCAL_ALL", "number": 3 }, { "name": "STRICT", "number": 4 }] }] }], "enumType": [{ "name": "FieldPresence", "value": [{ "name": "FIELD_PRESENCE_UNKNOWN", "number": 0 }, { "name": "EXPLICIT", "number": 1 }, { "name": "IMPLICIT", "number": 2 }, { "name": "LEGACY_REQUIRED", "number": 3 }] }, { "name": "EnumType", "value": [{ "name": "ENUM_TYPE_UNKNOWN", "number": 0 }, { "name": "OPEN", "number": 1 }, { "name": "CLOSED", "number": 2 }] }, { "name": "RepeatedFieldEncoding", "value": [{ "name": "REPEATED_FIELD_ENCODING_UNKNOWN", "number": 0 }, { "name": "PACKED", "number": 1 }, { "name": "EXPANDED", "number": 2 }] }, { "name": "Utf8Validation", "value": [{ "name": "UTF8_VALIDATION_UNKNOWN", "number": 0 }, { "name": "VERIFY", "number": 2 }, { "name": "NONE", "number": 3 }] }, { "name": "MessageEncoding", "value": [{ "name": "MESSAGE_ENCODING_UNKNOWN", "number": 0 }, { "name": "LENGTH_PREFIXED", "number": 1 }, { "name": "DELIMITED", "number": 2 }] }, { "name": "JsonFormat", "value": [{ "name": "JSON_FORMAT_UNKNOWN", "number": 0 }, { "name": "ALLOW", "number": 1 }, { "name": "LEGACY_BEST_EFFORT", "number": 2 }] }, { "name": "EnforceNamingStyle", "value": [{ "name": "ENFORCE_NAMING_STYLE_UNKNOWN", "number": 0 }, { "name": "STYLE2024", "number": 1 }, { "name": "STYLE_LEGACY", "number": 2 }] }], "extensionRange": [{ "start": 1e3, "end": 9995 }, { "start": 9995, "end": 1e4 }, { "start": 1e4, "end": 10001 }] }, { "name": "FeatureSetDefaults", "field": [{ "name": "defaults", "number": 1, "type": 11, "label": 3, "typeName": ".google.protobuf.FeatureSetDefaults.FeatureSetEditionDefault" }, { "name": "minimum_edition", "number": 4, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "maximum_edition", "number": 5, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }], "nestedType": [{ "name": "FeatureSetEditionDefault", "field": [{ "name": "edition", "number": 3, "type": 14, "label": 1, "typeName": ".google.protobuf.Edition" }, { "name": "overridable_features", "number": 4, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }, { "name": "fixed_features", "number": 5, "type": 11, "label": 1, "typeName": ".google.protobuf.FeatureSet" }] }] }, { "name": "SourceCodeInfo", "field": [{ "name": "location", "number": 1, "type": 11, "label": 3, "typeName": ".google.protobuf.SourceCodeInfo.Location" }], "nestedType": [{ "name": "Location", "field": [{ "name": "path", "number": 1, "type": 5, "label": 3, "options": { "packed": true } }, { "name": "span", "number": 2, "type": 5, "label": 3, "options": { "packed": true } }, { "name": "leading_comments", "number": 3, "type": 9, "label": 1 }, { "name": "trailing_comments", "number": 4, "type": 9, "label": 1 }, { "name": "leading_detached_comments", "number": 6, "type": 9, "label": 3 }] }], "extensionRange": [{ "start": 536e6, "end": 536000001 }] }, { "name": "GeneratedCodeInfo", "field": [{ "name": "annotation", "number": 1, "type": 11, "label": 3, "typeName": ".google.protobuf.GeneratedCodeInfo.Annotation" }], "nestedType": [{ "name": "Annotation", "field": [{ "name": "path", "number": 1, "type": 5, "label": 3, "options": { "packed": true } }, { "name": "source_file", "number": 2, "type": 9, "label": 1 }, { "name": "begin", "number": 3, "type": 5, "label": 1 }, { "name": "end", "number": 4, "type": 5, "label": 1 }, { "name": "semantic", "number": 5, "type": 14, "label": 1, "typeName": ".google.protobuf.GeneratedCodeInfo.Annotation.Semantic" }], "enumType": [{ "name": "Semantic", "value": [{ "name": "NONE", "number": 0 }, { "name": "SET", "number": 1 }, { "name": "ALIAS", "number": 2 }] }] }] }], "enumType": [{ "name": "Edition", "value": [{ "name": "EDITION_UNKNOWN", "number": 0 }, { "name": "EDITION_LEGACY", "number": 900 }, { "name": "EDITION_PROTO2", "number": 998 }, { "name": "EDITION_PROTO3", "number": 999 }, { "name": "EDITION_2023", "number": 1e3 }, { "name": "EDITION_2024", "number": 1001 }, { "name": "EDITION_UNSTABLE", "number": 9999 }, { "name": "EDITION_1_TEST_ONLY", "number": 1 }, { "name": "EDITION_2_TEST_ONLY", "number": 2 }, { "name": "EDITION_99997_TEST_ONLY", "number": 99997 }, { "name": "EDITION_99998_TEST_ONLY", "number": 99998 }, { "name": "EDITION_99999_TEST_ONLY", "number": 99999 }, { "name": "EDITION_MAX", "number": 2147483647 }] }, { "name": "SymbolVisibility", "value": [{ "name": "VISIBILITY_UNSET", "number": 0 }, { "name": "VISIBILITY_LOCAL", "number": 1 }, { "name": "VISIBILITY_EXPORT", "number": 2 }] }] });
  var FileDescriptorProtoSchema = /* @__PURE__ */ messageDesc(file_google_protobuf_descriptor, 1);
  var ExtensionRangeOptions_VerificationState;
  (function(ExtensionRangeOptions_VerificationState2) {
    ExtensionRangeOptions_VerificationState2[ExtensionRangeOptions_VerificationState2["DECLARATION"] = 0] = "DECLARATION";
    ExtensionRangeOptions_VerificationState2[ExtensionRangeOptions_VerificationState2["UNVERIFIED"] = 1] = "UNVERIFIED";
  })(ExtensionRangeOptions_VerificationState || (ExtensionRangeOptions_VerificationState = {}));
  var FieldDescriptorProto_Type;
  (function(FieldDescriptorProto_Type2) {
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["DOUBLE"] = 1] = "DOUBLE";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["FLOAT"] = 2] = "FLOAT";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["INT64"] = 3] = "INT64";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["UINT64"] = 4] = "UINT64";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["INT32"] = 5] = "INT32";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["FIXED64"] = 6] = "FIXED64";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["FIXED32"] = 7] = "FIXED32";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["BOOL"] = 8] = "BOOL";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["STRING"] = 9] = "STRING";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["GROUP"] = 10] = "GROUP";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["MESSAGE"] = 11] = "MESSAGE";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["BYTES"] = 12] = "BYTES";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["UINT32"] = 13] = "UINT32";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["ENUM"] = 14] = "ENUM";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["SFIXED32"] = 15] = "SFIXED32";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["SFIXED64"] = 16] = "SFIXED64";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["SINT32"] = 17] = "SINT32";
    FieldDescriptorProto_Type2[FieldDescriptorProto_Type2["SINT64"] = 18] = "SINT64";
  })(FieldDescriptorProto_Type || (FieldDescriptorProto_Type = {}));
  var FieldDescriptorProto_Label;
  (function(FieldDescriptorProto_Label2) {
    FieldDescriptorProto_Label2[FieldDescriptorProto_Label2["OPTIONAL"] = 1] = "OPTIONAL";
    FieldDescriptorProto_Label2[FieldDescriptorProto_Label2["REPEATED"] = 3] = "REPEATED";
    FieldDescriptorProto_Label2[FieldDescriptorProto_Label2["REQUIRED"] = 2] = "REQUIRED";
  })(FieldDescriptorProto_Label || (FieldDescriptorProto_Label = {}));
  var FileOptions_OptimizeMode;
  (function(FileOptions_OptimizeMode2) {
    FileOptions_OptimizeMode2[FileOptions_OptimizeMode2["SPEED"] = 1] = "SPEED";
    FileOptions_OptimizeMode2[FileOptions_OptimizeMode2["CODE_SIZE"] = 2] = "CODE_SIZE";
    FileOptions_OptimizeMode2[FileOptions_OptimizeMode2["LITE_RUNTIME"] = 3] = "LITE_RUNTIME";
  })(FileOptions_OptimizeMode || (FileOptions_OptimizeMode = {}));
  var FieldOptions_CType;
  (function(FieldOptions_CType2) {
    FieldOptions_CType2[FieldOptions_CType2["STRING"] = 0] = "STRING";
    FieldOptions_CType2[FieldOptions_CType2["CORD"] = 1] = "CORD";
    FieldOptions_CType2[FieldOptions_CType2["STRING_PIECE"] = 2] = "STRING_PIECE";
  })(FieldOptions_CType || (FieldOptions_CType = {}));
  var FieldOptions_JSType;
  (function(FieldOptions_JSType2) {
    FieldOptions_JSType2[FieldOptions_JSType2["JS_NORMAL"] = 0] = "JS_NORMAL";
    FieldOptions_JSType2[FieldOptions_JSType2["JS_STRING"] = 1] = "JS_STRING";
    FieldOptions_JSType2[FieldOptions_JSType2["JS_NUMBER"] = 2] = "JS_NUMBER";
  })(FieldOptions_JSType || (FieldOptions_JSType = {}));
  var FieldOptions_OptionRetention;
  (function(FieldOptions_OptionRetention2) {
    FieldOptions_OptionRetention2[FieldOptions_OptionRetention2["RETENTION_UNKNOWN"] = 0] = "RETENTION_UNKNOWN";
    FieldOptions_OptionRetention2[FieldOptions_OptionRetention2["RETENTION_RUNTIME"] = 1] = "RETENTION_RUNTIME";
    FieldOptions_OptionRetention2[FieldOptions_OptionRetention2["RETENTION_SOURCE"] = 2] = "RETENTION_SOURCE";
  })(FieldOptions_OptionRetention || (FieldOptions_OptionRetention = {}));
  var FieldOptions_OptionTargetType;
  (function(FieldOptions_OptionTargetType2) {
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_UNKNOWN"] = 0] = "TARGET_TYPE_UNKNOWN";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_FILE"] = 1] = "TARGET_TYPE_FILE";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_EXTENSION_RANGE"] = 2] = "TARGET_TYPE_EXTENSION_RANGE";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_MESSAGE"] = 3] = "TARGET_TYPE_MESSAGE";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_FIELD"] = 4] = "TARGET_TYPE_FIELD";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_ONEOF"] = 5] = "TARGET_TYPE_ONEOF";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_ENUM"] = 6] = "TARGET_TYPE_ENUM";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_ENUM_ENTRY"] = 7] = "TARGET_TYPE_ENUM_ENTRY";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_SERVICE"] = 8] = "TARGET_TYPE_SERVICE";
    FieldOptions_OptionTargetType2[FieldOptions_OptionTargetType2["TARGET_TYPE_METHOD"] = 9] = "TARGET_TYPE_METHOD";
  })(FieldOptions_OptionTargetType || (FieldOptions_OptionTargetType = {}));
  var MethodOptions_IdempotencyLevel;
  (function(MethodOptions_IdempotencyLevel2) {
    MethodOptions_IdempotencyLevel2[MethodOptions_IdempotencyLevel2["IDEMPOTENCY_UNKNOWN"] = 0] = "IDEMPOTENCY_UNKNOWN";
    MethodOptions_IdempotencyLevel2[MethodOptions_IdempotencyLevel2["NO_SIDE_EFFECTS"] = 1] = "NO_SIDE_EFFECTS";
    MethodOptions_IdempotencyLevel2[MethodOptions_IdempotencyLevel2["IDEMPOTENT"] = 2] = "IDEMPOTENT";
  })(MethodOptions_IdempotencyLevel || (MethodOptions_IdempotencyLevel = {}));
  var FeatureSet_VisibilityFeature_DefaultSymbolVisibility;
  (function(FeatureSet_VisibilityFeature_DefaultSymbolVisibility2) {
    FeatureSet_VisibilityFeature_DefaultSymbolVisibility2[FeatureSet_VisibilityFeature_DefaultSymbolVisibility2["DEFAULT_SYMBOL_VISIBILITY_UNKNOWN"] = 0] = "DEFAULT_SYMBOL_VISIBILITY_UNKNOWN";
    FeatureSet_VisibilityFeature_DefaultSymbolVisibility2[FeatureSet_VisibilityFeature_DefaultSymbolVisibility2["EXPORT_ALL"] = 1] = "EXPORT_ALL";
    FeatureSet_VisibilityFeature_DefaultSymbolVisibility2[FeatureSet_VisibilityFeature_DefaultSymbolVisibility2["EXPORT_TOP_LEVEL"] = 2] = "EXPORT_TOP_LEVEL";
    FeatureSet_VisibilityFeature_DefaultSymbolVisibility2[FeatureSet_VisibilityFeature_DefaultSymbolVisibility2["LOCAL_ALL"] = 3] = "LOCAL_ALL";
    FeatureSet_VisibilityFeature_DefaultSymbolVisibility2[FeatureSet_VisibilityFeature_DefaultSymbolVisibility2["STRICT"] = 4] = "STRICT";
  })(FeatureSet_VisibilityFeature_DefaultSymbolVisibility || (FeatureSet_VisibilityFeature_DefaultSymbolVisibility = {}));
  var FeatureSet_FieldPresence;
  (function(FeatureSet_FieldPresence2) {
    FeatureSet_FieldPresence2[FeatureSet_FieldPresence2["FIELD_PRESENCE_UNKNOWN"] = 0] = "FIELD_PRESENCE_UNKNOWN";
    FeatureSet_FieldPresence2[FeatureSet_FieldPresence2["EXPLICIT"] = 1] = "EXPLICIT";
    FeatureSet_FieldPresence2[FeatureSet_FieldPresence2["IMPLICIT"] = 2] = "IMPLICIT";
    FeatureSet_FieldPresence2[FeatureSet_FieldPresence2["LEGACY_REQUIRED"] = 3] = "LEGACY_REQUIRED";
  })(FeatureSet_FieldPresence || (FeatureSet_FieldPresence = {}));
  var FeatureSet_EnumType;
  (function(FeatureSet_EnumType2) {
    FeatureSet_EnumType2[FeatureSet_EnumType2["ENUM_TYPE_UNKNOWN"] = 0] = "ENUM_TYPE_UNKNOWN";
    FeatureSet_EnumType2[FeatureSet_EnumType2["OPEN"] = 1] = "OPEN";
    FeatureSet_EnumType2[FeatureSet_EnumType2["CLOSED"] = 2] = "CLOSED";
  })(FeatureSet_EnumType || (FeatureSet_EnumType = {}));
  var FeatureSet_RepeatedFieldEncoding;
  (function(FeatureSet_RepeatedFieldEncoding2) {
    FeatureSet_RepeatedFieldEncoding2[FeatureSet_RepeatedFieldEncoding2["REPEATED_FIELD_ENCODING_UNKNOWN"] = 0] = "REPEATED_FIELD_ENCODING_UNKNOWN";
    FeatureSet_RepeatedFieldEncoding2[FeatureSet_RepeatedFieldEncoding2["PACKED"] = 1] = "PACKED";
    FeatureSet_RepeatedFieldEncoding2[FeatureSet_RepeatedFieldEncoding2["EXPANDED"] = 2] = "EXPANDED";
  })(FeatureSet_RepeatedFieldEncoding || (FeatureSet_RepeatedFieldEncoding = {}));
  var FeatureSet_Utf8Validation;
  (function(FeatureSet_Utf8Validation2) {
    FeatureSet_Utf8Validation2[FeatureSet_Utf8Validation2["UTF8_VALIDATION_UNKNOWN"] = 0] = "UTF8_VALIDATION_UNKNOWN";
    FeatureSet_Utf8Validation2[FeatureSet_Utf8Validation2["VERIFY"] = 2] = "VERIFY";
    FeatureSet_Utf8Validation2[FeatureSet_Utf8Validation2["NONE"] = 3] = "NONE";
  })(FeatureSet_Utf8Validation || (FeatureSet_Utf8Validation = {}));
  var FeatureSet_MessageEncoding;
  (function(FeatureSet_MessageEncoding2) {
    FeatureSet_MessageEncoding2[FeatureSet_MessageEncoding2["MESSAGE_ENCODING_UNKNOWN"] = 0] = "MESSAGE_ENCODING_UNKNOWN";
    FeatureSet_MessageEncoding2[FeatureSet_MessageEncoding2["LENGTH_PREFIXED"] = 1] = "LENGTH_PREFIXED";
    FeatureSet_MessageEncoding2[FeatureSet_MessageEncoding2["DELIMITED"] = 2] = "DELIMITED";
  })(FeatureSet_MessageEncoding || (FeatureSet_MessageEncoding = {}));
  var FeatureSet_JsonFormat;
  (function(FeatureSet_JsonFormat2) {
    FeatureSet_JsonFormat2[FeatureSet_JsonFormat2["JSON_FORMAT_UNKNOWN"] = 0] = "JSON_FORMAT_UNKNOWN";
    FeatureSet_JsonFormat2[FeatureSet_JsonFormat2["ALLOW"] = 1] = "ALLOW";
    FeatureSet_JsonFormat2[FeatureSet_JsonFormat2["LEGACY_BEST_EFFORT"] = 2] = "LEGACY_BEST_EFFORT";
  })(FeatureSet_JsonFormat || (FeatureSet_JsonFormat = {}));
  var FeatureSet_EnforceNamingStyle;
  (function(FeatureSet_EnforceNamingStyle2) {
    FeatureSet_EnforceNamingStyle2[FeatureSet_EnforceNamingStyle2["ENFORCE_NAMING_STYLE_UNKNOWN"] = 0] = "ENFORCE_NAMING_STYLE_UNKNOWN";
    FeatureSet_EnforceNamingStyle2[FeatureSet_EnforceNamingStyle2["STYLE2024"] = 1] = "STYLE2024";
    FeatureSet_EnforceNamingStyle2[FeatureSet_EnforceNamingStyle2["STYLE_LEGACY"] = 2] = "STYLE_LEGACY";
  })(FeatureSet_EnforceNamingStyle || (FeatureSet_EnforceNamingStyle = {}));
  var GeneratedCodeInfo_Annotation_Semantic;
  (function(GeneratedCodeInfo_Annotation_Semantic2) {
    GeneratedCodeInfo_Annotation_Semantic2[GeneratedCodeInfo_Annotation_Semantic2["NONE"] = 0] = "NONE";
    GeneratedCodeInfo_Annotation_Semantic2[GeneratedCodeInfo_Annotation_Semantic2["SET"] = 1] = "SET";
    GeneratedCodeInfo_Annotation_Semantic2[GeneratedCodeInfo_Annotation_Semantic2["ALIAS"] = 2] = "ALIAS";
  })(GeneratedCodeInfo_Annotation_Semantic || (GeneratedCodeInfo_Annotation_Semantic = {}));
  var Edition;
  (function(Edition2) {
    Edition2[Edition2["EDITION_UNKNOWN"] = 0] = "EDITION_UNKNOWN";
    Edition2[Edition2["EDITION_LEGACY"] = 900] = "EDITION_LEGACY";
    Edition2[Edition2["EDITION_PROTO2"] = 998] = "EDITION_PROTO2";
    Edition2[Edition2["EDITION_PROTO3"] = 999] = "EDITION_PROTO3";
    Edition2[Edition2["EDITION_2023"] = 1e3] = "EDITION_2023";
    Edition2[Edition2["EDITION_2024"] = 1001] = "EDITION_2024";
    Edition2[Edition2["EDITION_UNSTABLE"] = 9999] = "EDITION_UNSTABLE";
    Edition2[Edition2["EDITION_1_TEST_ONLY"] = 1] = "EDITION_1_TEST_ONLY";
    Edition2[Edition2["EDITION_2_TEST_ONLY"] = 2] = "EDITION_2_TEST_ONLY";
    Edition2[Edition2["EDITION_99997_TEST_ONLY"] = 99997] = "EDITION_99997_TEST_ONLY";
    Edition2[Edition2["EDITION_99998_TEST_ONLY"] = 99998] = "EDITION_99998_TEST_ONLY";
    Edition2[Edition2["EDITION_99999_TEST_ONLY"] = 99999] = "EDITION_99999_TEST_ONLY";
    Edition2[Edition2["EDITION_MAX"] = 2147483647] = "EDITION_MAX";
  })(Edition || (Edition = {}));
  var SymbolVisibility;
  (function(SymbolVisibility2) {
    SymbolVisibility2[SymbolVisibility2["VISIBILITY_UNSET"] = 0] = "VISIBILITY_UNSET";
    SymbolVisibility2[SymbolVisibility2["VISIBILITY_LOCAL"] = 1] = "VISIBILITY_LOCAL";
    SymbolVisibility2[SymbolVisibility2["VISIBILITY_EXPORT"] = 2] = "VISIBILITY_EXPORT";
  })(SymbolVisibility || (SymbolVisibility = {}));

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/file.js
  function fileDesc(b64, imports) {
    var _a;
    const root4 = fromBinary(FileDescriptorProtoSchema, base64Decode(b64));
    root4.messageType.forEach(restoreJsonNames);
    root4.dependency = (_a = imports === null || imports === void 0 ? void 0 : imports.map((f) => f.proto.name)) !== null && _a !== void 0 ? _a : [];
    const reg = createFileRegistry(root4, (protoFileName) => imports === null || imports === void 0 ? void 0 : imports.find((f) => f.proto.name === protoFileName));
    return reg.getFile(root4.name);
  }

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/codegenv2/service.js
  function serviceDesc(file, path, ...paths) {
    if (paths.length > 0) {
      throw new Error();
    }
    return file.services[path];
  }

  // packages/core/protocol/dist/gen/errors_pb.js
  var file_errors = /* @__PURE__ */ fileDesc("CgxlcnJvcnMucHJvdG8SDXBlcmYuZXJyb3IudjEqxgQKDFJwY0Vycm9yQ29kZRIeChpSUENfRVJST1JfQ09ERV9VTlNQRUNJRklFRBAAEhsKF1JQQ19FUlJPUl9DT0RFX0NBTkNFTEVEEAESGgoWUlBDX0VSUk9SX0NPREVfVU5LTk9XThACEiMKH1JQQ19FUlJPUl9DT0RFX0lOVkFMSURfQVJHVU1FTlQQAxIkCiBSUENfRVJST1JfQ09ERV9ERUFETElORV9FWENFRURFRBAEEhwKGFJQQ19FUlJPUl9DT0RFX05PVF9GT1VORBAFEiEKHVJQQ19FUlJPUl9DT0RFX0FMUkVBRFlfRVhJU1RTEAYSJAogUlBDX0VSUk9SX0NPREVfUEVSTUlTU0lPTl9ERU5JRUQQBxIlCiFSUENfRVJST1JfQ09ERV9SRVNPVVJDRV9FWEhBVVNURUQQCBImCiJSUENfRVJST1JfQ09ERV9GQUlMRURfUFJFQ09ORElUSU9OEAkSGgoWUlBDX0VSUk9SX0NPREVfQUJPUlRFRBAKEh8KG1JQQ19FUlJPUl9DT0RFX09VVF9PRl9SQU5HRRALEiAKHFJQQ19FUlJPUl9DT0RFX1VOSU1QTEVNRU5URUQQDBIbChdSUENfRVJST1JfQ09ERV9JTlRFUk5BTBANEh4KGlJQQ19FUlJPUl9DT0RFX1VOQVZBSUxBQkxFEA4SHAoYUlBDX0VSUk9SX0NPREVfREFUQV9MT1NTEA8SIgoeUlBDX0VSUk9SX0NPREVfVU5BVVRIRU5USUNBVEVEEBBCBqICA0dEV2IGcHJvdG8z");
  var RpcErrorCode;
  (function(RpcErrorCode2) {
    RpcErrorCode2[RpcErrorCode2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    RpcErrorCode2[RpcErrorCode2["CANCELED"] = 1] = "CANCELED";
    RpcErrorCode2[RpcErrorCode2["UNKNOWN"] = 2] = "UNKNOWN";
    RpcErrorCode2[RpcErrorCode2["INVALID_ARGUMENT"] = 3] = "INVALID_ARGUMENT";
    RpcErrorCode2[RpcErrorCode2["DEADLINE_EXCEEDED"] = 4] = "DEADLINE_EXCEEDED";
    RpcErrorCode2[RpcErrorCode2["NOT_FOUND"] = 5] = "NOT_FOUND";
    RpcErrorCode2[RpcErrorCode2["ALREADY_EXISTS"] = 6] = "ALREADY_EXISTS";
    RpcErrorCode2[RpcErrorCode2["PERMISSION_DENIED"] = 7] = "PERMISSION_DENIED";
    RpcErrorCode2[RpcErrorCode2["RESOURCE_EXHAUSTED"] = 8] = "RESOURCE_EXHAUSTED";
    RpcErrorCode2[RpcErrorCode2["FAILED_PRECONDITION"] = 9] = "FAILED_PRECONDITION";
    RpcErrorCode2[RpcErrorCode2["ABORTED"] = 10] = "ABORTED";
    RpcErrorCode2[RpcErrorCode2["OUT_OF_RANGE"] = 11] = "OUT_OF_RANGE";
    RpcErrorCode2[RpcErrorCode2["UNIMPLEMENTED"] = 12] = "UNIMPLEMENTED";
    RpcErrorCode2[RpcErrorCode2["INTERNAL"] = 13] = "INTERNAL";
    RpcErrorCode2[RpcErrorCode2["UNAVAILABLE"] = 14] = "UNAVAILABLE";
    RpcErrorCode2[RpcErrorCode2["DATA_LOSS"] = 15] = "DATA_LOSS";
    RpcErrorCode2[RpcErrorCode2["UNAUTHENTICATED"] = 16] = "UNAUTHENTICATED";
  })(RpcErrorCode || (RpcErrorCode = {}));

  // packages/core/protocol/dist/gen/device_network_pb.js
  var AddressFamily;
  (function(AddressFamily2) {
    AddressFamily2[AddressFamily2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    AddressFamily2[AddressFamily2["IPV4"] = 1] = "IPV4";
    AddressFamily2[AddressFamily2["IPV6"] = 2] = "IPV6";
  })(AddressFamily || (AddressFamily = {}));

  // packages/core/protocol/dist/gen/file_pb.js
  var file_file = /* @__PURE__ */ fileDesc("CgpmaWxlLnByb3RvEgxwZXJmLmZpbGUudjEiGgoHRmlsZVJlZhIPCgdmaWxlX2lkGAEgASgJIjcKEUNyZWF0ZUZpbGVSZXF1ZXN0EgwKBHNpemUYASABKA0SFAoMY29udGVudF90eXBlGAIgASgJIjEKEFdyaXRlRmlsZVJlcXVlc3QSDwoHZmlsZV9pZBgBIAEoCRIMCgRkYXRhGAIgASgMIjMKD0ZhaWxGaWxlUmVxdWVzdBIPCgdmaWxlX2lkGAEgASgJEg8KB21lc3NhZ2UYAiABKAkiCwoJRmlsZUVtcHR5Mo0CCgtGaWxlU2VydmljZRJACgZDcmVhdGUSHy5wZXJmLmZpbGUudjEuQ3JlYXRlRmlsZVJlcXVlc3QaFS5wZXJmLmZpbGUudjEuRmlsZVJlZhJACgVXcml0ZRIeLnBlcmYuZmlsZS52MS5Xcml0ZUZpbGVSZXF1ZXN0GhcucGVyZi5maWxlLnYxLkZpbGVFbXB0eRI6CghDb21wbGV0ZRIVLnBlcmYuZmlsZS52MS5GaWxlUmVmGhcucGVyZi5maWxlLnYxLkZpbGVFbXB0eRI+CgRGYWlsEh0ucGVyZi5maWxlLnYxLkZhaWxGaWxlUmVxdWVzdBoXLnBlcmYuZmlsZS52MS5GaWxlRW1wdHliBnByb3RvMw");
  var FileService = /* @__PURE__ */ serviceDesc(file_file, 0);

  // packages/core/protocol/dist/gen/device_process_pb.js
  var ProcessVisibility;
  (function(ProcessVisibility2) {
    ProcessVisibility2[ProcessVisibility2["UNKNOWN"] = 0] = "UNKNOWN";
    ProcessVisibility2[ProcessVisibility2["FOREGROUND"] = 1] = "FOREGROUND";
    ProcessVisibility2[ProcessVisibility2["BACKGROUND"] = 2] = "BACKGROUND";
  })(ProcessVisibility || (ProcessVisibility = {}));

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/wkt/gen/google/protobuf/empty_pb.js
  var file_google_protobuf_empty = /* @__PURE__ */ fileDesc("Chtnb29nbGUvcHJvdG9idWYvZW1wdHkucHJvdG8SD2dvb2dsZS5wcm90b2J1ZiIHCgVFbXB0eUJ9ChNjb20uZ29vZ2xlLnByb3RvYnVmQgpFbXB0eVByb3RvUAFaLmdvb2dsZS5nb2xhbmcub3JnL3Byb3RvYnVmL3R5cGVzL2tub3duL2VtcHR5cGL4AQGiAgNHUEKqAh5Hb29nbGUuUHJvdG9idWYuV2VsbEtub3duVHlwZXNiBnByb3RvMw");

  // packages/core/protocol/dist/gen/host_pb.js
  var file_host = /* @__PURE__ */ fileDesc("Cgpob3N0LnByb3RvEg5wZXJmLmRldmljZS52MSI2Cg5Ib3N0RGVzY3JpcHRvchIOCgZhcHBfaWQYASABKAkSFAoMcHJvY2Vzc19uYW1lGAIgASgJYgZwcm90bzM");

  // packages/core/protocol/dist/gen/perfetto_pb.js
  var file_perfetto = /* @__PURE__ */ fileDesc("Cg5wZXJmZXR0by5wcm90bxIPcGVyZmV0dG8ucHJvdG9zIjUKBVRyYWNlEiwKBnBhY2tldBgBIAMoCzIcLnBlcmZldHRvLnByb3Rvcy5UcmFjZVBhY2tldCLxBAoLVHJhY2VQYWNrZXQSFQoJdGltZXN0YW1wGAggASgEQgIwARIaChJ0aW1lc3RhbXBfY2xvY2tfaWQYOiABKA0SOAoOY2xvY2tfc25hcHNob3QYBiABKAsyHi5wZXJmZXR0by5wcm90b3MuQ2xvY2tTbmFwc2hvdEgAEjIKC3RyYWNrX2V2ZW50GAsgASgLMhsucGVyZmV0dG8ucHJvdG9zLlRyYWNrRXZlbnRIABI8ChB0cmFja19kZXNjcmlwdG9yGDwgASgLMiAucGVyZmV0dG8ucHJvdG9zLlRyYWNrRGVzY3JpcHRvckgAEjUKDHN0YWNrX3NhbXBsZRiHASABKAsyHC5wZXJmZXR0by5wcm90b3MuU3RhY2tTYW1wbGVIABIkChp0cnVzdGVkX3BhY2tldF9zZXF1ZW5jZV9pZBgKIAEoDUgBEjQKDWludGVybmVkX2RhdGEYDCABKAsyHS5wZXJmZXR0by5wcm90b3MuSW50ZXJuZWREYXRhEhYKDnNlcXVlbmNlX2ZsYWdzGA0gASgNEkMKFXRyYWNlX3BhY2tldF9kZWZhdWx0cxg7IAEoCzIkLnBlcmZldHRvLnByb3Rvcy5UcmFjZVBhY2tldERlZmF1bHRzEiEKGWluY3JlbWVudGFsX3N0YXRlX2NsZWFyZWQYKSABKAgSHwoXcHJldmlvdXNfcGFja2V0X2Ryb3BwZWQYKiABKA0SIAoYZmlyc3RfcGFja2V0X29uX3NlcXVlbmNlGFcgASgIQgYKBGRhdGFCJQojb3B0aW9uYWxfdHJ1c3RlZF9wYWNrZXRfc2VxdWVuY2VfaWQidgoTVHJhY2VQYWNrZXREZWZhdWx0cxIaChJ0aW1lc3RhbXBfY2xvY2tfaWQYOiABKA0SQwoVc3RhY2tfc2FtcGxlX2RlZmF1bHRzGGQgASgLMiQucGVyZmV0dG8ucHJvdG9zLlN0YWNrU2FtcGxlRGVmYXVsdHMiyQIKD1RyYWNrRGVzY3JpcHRvchIQCgR1dWlkGAEgASgEQgIwARIMCgRuYW1lGAIgASgJEjMKB3Byb2Nlc3MYAyABKAsyIi5wZXJmZXR0by5wcm90b3MuUHJvY2Vzc0Rlc2NyaXB0b3ISMQoGdGhyZWFkGAQgASgLMiEucGVyZmV0dG8ucHJvdG9zLlRocmVhZERlc2NyaXB0b3ISFwoLcGFyZW50X3V1aWQYBSABKARCAjABEjMKB2NvdW50ZXIYCCABKAsyIi5wZXJmZXR0by5wcm90b3MuQ291bnRlckRlc2NyaXB0b3ISKwojZGlzYWxsb3dfbWVyZ2luZ193aXRoX3N5c3RlbV90cmFja3MYCSABKAgSMwoKZGltZW5zaW9ucxgVIAMoCzIfLnBlcmZldHRvLnByb3Rvcy5UcmFja0RpbWVuc2lvbiLjAQoOVHJhY2tEaW1lbnNpb24SDgoEbmFtZRgBIAEoCUgAEhYKCG5hbWVfaWlkGAcgASgEQgIwAUgAEhcKCWludF92YWx1ZRgCIAEoA0ICMAFIARIWCgxzdHJpbmdfdmFsdWUYAyABKAlIARIeChBzdHJpbmdfdmFsdWVfaWlkGAUgASgEQgIwAUgBEhYKDGRpc3BsYXlfbmFtZRgEIAEoCUgCEh4KEGRpc3BsYXlfbmFtZV9paWQYBiABKARCAjABSAJCDAoKbmFtZV9maWVsZEIHCgV2YWx1ZUIJCgdkaXNwbGF5ImcKEVByb2Nlc3NEZXNjcmlwdG9yEgsKA3BpZBgBIAEoBRIPCgdjbWRsaW5lGAIgAygJEhQKDHByb2Nlc3NfbmFtZRgGIAEoCRIeChJzdGFydF90aW1lc3RhbXBfbnMYByABKANCAjABImkKEFRocmVhZERlc2NyaXB0b3ISCwoDcGlkGAEgASgFEiIKFnJlZmVyZW5jZV90aW1lc3RhbXBfdXMYBiABKANCAjABEg8KA3RpZBgCIAEoA0ICMAESEwoLdGhyZWFkX25hbWUYBSABKAki7gMKClRyYWNrRXZlbnQSGQoNY2F0ZWdvcnlfaWlkcxgDIAMoBEICMAESEgoKY2F0ZWdvcmllcxgWIAMoCRIWCghuYW1lX2lpZBgKIAEoBEICMAFIABIOCgRuYW1lGBcgASgJSAASLgoEdHlwZRgJIAEoDjIgLnBlcmZldHRvLnByb3Rvcy5UcmFja0V2ZW50LlR5cGUSFgoKdHJhY2tfdXVpZBgLIAEoBEICMAESFAoIZmxvd19pZHMYLyADKAZCAjABEiAKFHRlcm1pbmF0aW5nX2Zsb3dfaWRzGDAgAygGQgIwARIbCg1jb3VudGVyX3ZhbHVlGB4gASgDQgIwAUgBEh4KFGRvdWJsZV9jb3VudGVyX3ZhbHVlGCwgASgBSAESOwoRZGVidWdfYW5ub3RhdGlvbnMYBCADKAsyIC5wZXJmZXR0by5wcm90b3MuRGVidWdBbm5vdGF0aW9uImoKBFR5cGUSFAoQVFlQRV9VTlNQRUNJRklFRBAAEhQKEFRZUEVfU0xJQ0VfQkVHSU4QARISCg5UWVBFX1NMSUNFX0VORBACEhAKDFRZUEVfSU5TVEFOVBADEhAKDFRZUEVfQ09VTlRFUhAEQgwKCm5hbWVfZmllbGRCFQoTY291bnRlcl92YWx1ZV9maWVsZCIuCg1FdmVudENhdGVnb3J5Eg8KA2lpZBgBIAEoBEICMAESDAoEbmFtZRgCIAEoCSIqCglFdmVudE5hbWUSDwoDaWlkGAEgASgEQgIwARIMCgRuYW1lGAIgASgJIoQICgxJbnRlcm5lZERhdGESOAoQZXZlbnRfY2F0ZWdvcmllcxgBIAMoCzIeLnBlcmZldHRvLnByb3Rvcy5FdmVudENhdGVnb3J5EkAKF3RyYWNrX2RpbWVuc2lvbl9zdHJpbmdzGDQgAygLMh8ucGVyZmV0dG8ucHJvdG9zLkludGVybmVkU3RyaW5nEi8KC2V2ZW50X25hbWVzGAIgAygLMhoucGVyZmV0dG8ucHJvdG9zLkV2ZW50TmFtZRJEChZkZWJ1Z19hbm5vdGF0aW9uX25hbWVzGAMgAygLMiQucGVyZmV0dG8ucHJvdG9zLkRlYnVnQW5ub3RhdGlvbk5hbWUSWAohZGVidWdfYW5ub3RhdGlvbl92YWx1ZV90eXBlX25hbWVzGBsgAygLMi0ucGVyZmV0dG8ucHJvdG9zLkRlYnVnQW5ub3RhdGlvblZhbHVlVHlwZU5hbWUSRwoeZGVidWdfYW5ub3RhdGlvbl9zdHJpbmdfdmFsdWVzGB0gAygLMh8ucGVyZmV0dG8ucHJvdG9zLkludGVybmVkU3RyaW5nEjcKDmZ1bmN0aW9uX25hbWVzGAUgAygLMh8ucGVyZmV0dG8ucHJvdG9zLkludGVybmVkU3RyaW5nEiYKBmZyYW1lcxgGIAMoCzIWLnBlcmZldHRvLnByb3Rvcy5GcmFtZRIuCgpjYWxsc3RhY2tzGAcgAygLMhoucGVyZmV0dG8ucHJvdG9zLkNhbGxzdGFjaxIyCglidWlsZF9pZHMYECADKAsyHy5wZXJmZXR0by5wcm90b3MuSW50ZXJuZWRTdHJpbmcSNgoNbWFwcGluZ19wYXRocxgRIAMoCzIfLnBlcmZldHRvLnByb3Rvcy5JbnRlcm5lZFN0cmluZxI1Cgxzb3VyY2VfcGF0aHMYEiADKAsyHy5wZXJmZXR0by5wcm90b3MuSW50ZXJuZWRTdHJpbmcSKgoIbWFwcGluZ3MYEyADKAsyGC5wZXJmZXR0by5wcm90b3MuTWFwcGluZxJMChpzdGFja19zYW1wbGVfdGFza19jb250ZXh0cxgwIAMoCzIoLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5UYXNrQ29udGV4dBJWCh9zdGFja19zYW1wbGVfZXhlY3V0aW9uX2NvbnRleHRzGDEgAygLMi0ucGVyZmV0dG8ucHJvdG9zLlN0YWNrU2FtcGxlLkV4ZWN1dGlvbkNvbnRleHQSWAogc3RhY2tfc2FtcGxlX2NvdW50ZXJfZGVzY3JpcHRvcnMYMiADKAsyLi5wZXJmZXR0by5wcm90b3MuU3RhY2tTYW1wbGUuQ291bnRlckRlc2NyaXB0b3IimgMKDUNsb2NrU25hcHNob3QSNAoGY2xvY2tzGAEgAygLMiQucGVyZmV0dG8ucHJvdG9zLkNsb2NrU25hcHNob3QuQ2xvY2sSOgoTcHJpbWFyeV90cmFjZV9jbG9jaxgCIAEoDjIdLnBlcmZldHRvLnByb3Rvcy5CdWlsdGluQ2xvY2salgIKBUNsb2NrEhAKCGNsb2NrX2lkGAEgASgNEhUKCXRpbWVzdGFtcBgCIAEoBEICMAESFgoOaXNfaW5jcmVtZW50YWwYAyABKAgSHgoSdW5pdF9tdWx0aXBsaWVyX25zGAQgASgEQgIwASKrAQoNQnVpbHRpbkNsb2NrcxILCgdVTktOT1dOEAASDAoIUkVBTFRJTUUQARITCg9SRUFMVElNRV9DT0FSU0UQAhINCglNT05PVE9OSUMQAxIUChBNT05PVE9OSUNfQ09BUlNFEAQSEQoNTU9OT1RPTklDX1JBVxAFEgwKCEJPT1RUSU1FEAYSGAoUQlVJTFRJTl9DTE9DS19NQVhfSUQQPyIECAcQByIECAgQCCLIBwoPRGVidWdBbm5vdGF0aW9uEhYKCG5hbWVfaWlkGAEgASgEQgIwAUgAEg4KBG5hbWUYCiABKAlIABIUCgpib29sX3ZhbHVlGAIgASgISAESGAoKdWludF92YWx1ZRgDIAEoBEICMAFIARIXCglpbnRfdmFsdWUYBCABKANCAjABSAESFgoMZG91YmxlX3ZhbHVlGAUgASgBSAESGwoNcG9pbnRlcl92YWx1ZRgHIAEoBEICMAFIARJECgxuZXN0ZWRfdmFsdWUYCCABKAsyLC5wZXJmZXR0by5wcm90b3MuRGVidWdBbm5vdGF0aW9uLk5lc3RlZFZhbHVlSAESGwoRbGVnYWN5X2pzb25fdmFsdWUYCSABKAlIARIWCgxzdHJpbmdfdmFsdWUYBiABKAlIARIeChBzdHJpbmdfdmFsdWVfaWlkGBEgASgEQgIwAUgBEhkKD3Byb3RvX3R5cGVfbmFtZRgQIAEoCUgCEiEKE3Byb3RvX3R5cGVfbmFtZV9paWQYDSABKARCAjABSAISEwoLcHJvdG9fdmFsdWUYDiABKAwSNgoMZGljdF9lbnRyaWVzGAsgAygLMiAucGVyZmV0dG8ucHJvdG9zLkRlYnVnQW5ub3RhdGlvbhI2CgxhcnJheV92YWx1ZXMYDCADKAsyIC5wZXJmZXR0by5wcm90b3MuRGVidWdBbm5vdGF0aW9uGoADCgtOZXN0ZWRWYWx1ZRJMCgtuZXN0ZWRfdHlwZRgBIAEoDjI3LnBlcmZldHRvLnByb3Rvcy5EZWJ1Z0Fubm90YXRpb24uTmVzdGVkVmFsdWUuTmVzdGVkVHlwZRIRCglkaWN0X2tleXMYAiADKAkSQQoLZGljdF92YWx1ZXMYAyADKAsyLC5wZXJmZXR0by5wcm90b3MuRGVidWdBbm5vdGF0aW9uLk5lc3RlZFZhbHVlEkIKDGFycmF5X3ZhbHVlcxgEIAMoCzIsLnBlcmZldHRvLnByb3Rvcy5EZWJ1Z0Fubm90YXRpb24uTmVzdGVkVmFsdWUSFQoJaW50X3ZhbHVlGAUgASgDQgIwARIUCgxkb3VibGVfdmFsdWUYBiABKAESEgoKYm9vbF92YWx1ZRgHIAEoCBIUCgxzdHJpbmdfdmFsdWUYCCABKAkiMgoKTmVzdGVkVHlwZRIPCgtVTlNQRUNJRklFRBAAEggKBERJQ1QQARIJCgVBUlJBWRACQgwKCm5hbWVfZmllbGRCBwoFdmFsdWVCFwoVcHJvdG9fdHlwZV9kZXNjcmlwdG9yIjQKE0RlYnVnQW5ub3RhdGlvbk5hbWUSDwoDaWlkGAEgASgEQgIwARIMCgRuYW1lGAIgASgJIj0KHERlYnVnQW5ub3RhdGlvblZhbHVlVHlwZU5hbWUSDwoDaWlkGAEgASgEQgIwARIMCgRuYW1lGAIgASgJIssDChFDb3VudGVyRGVzY3JpcHRvchJDCgR0eXBlGAEgASgOMjUucGVyZmV0dG8ucHJvdG9zLkNvdW50ZXJEZXNjcmlwdG9yLkJ1aWx0aW5Db3VudGVyVHlwZRISCgpjYXRlZ29yaWVzGAIgAygJEjUKBHVuaXQYAyABKA4yJy5wZXJmZXR0by5wcm90b3MuQ291bnRlckRlc2NyaXB0b3IuVW5pdBIRCgl1bml0X25hbWUYBiABKAkSGwoPdW5pdF9tdWx0aXBsaWVyGAQgASgDQgIwARIWCg5pc19pbmNyZW1lbnRhbBgFIAEoCBIYChB5X2F4aXNfc2hhcmVfa2V5GAcgASgJIm8KEkJ1aWx0aW5Db3VudGVyVHlwZRIXChNDT1VOVEVSX1VOU1BFQ0lGSUVEEAASGgoWQ09VTlRFUl9USFJFQURfVElNRV9OUxABEiQKIENPVU5URVJfVEhSRUFEX0lOU1RSVUNUSU9OX0NPVU5UEAIiUwoEVW5pdBIUChBVTklUX1VOU1BFQ0lGSUVEEAASEAoMVU5JVF9USU1FX05TEAESDgoKVU5JVF9DT1VOVBACEhMKD1VOSVRfU0laRV9CWVRFUxADIi4KDkludGVybmVkU3RyaW5nEg8KA2lpZBgBIAEoBEICMAESCwoDc3RyGAIgASgMIrwBCgdNYXBwaW5nEg8KA2lpZBgBIAEoBEICMAESFAoIYnVpbGRfaWQYAiABKARCAjABEhgKDGV4YWN0X29mZnNldBgIIAEoBEICMAESGAoMc3RhcnRfb2Zmc2V0GAMgASgEQgIwARIRCgVzdGFydBgEIAEoBEICMAESDwoDZW5kGAUgASgEQgIwARIVCglsb2FkX2JpYXMYBiABKARCAjABEhsKD3BhdGhfc3RyaW5nX2lkcxgHIAMoBEICMAEi4gIKBUZyYW1lEg8KA2lpZBgBIAEoBEICMAESHAoQZnVuY3Rpb25fbmFtZV9pZBgCIAEoBEICMAESFgoKbWFwcGluZ19pZBgDIAEoBEICMAESEgoGcmVsX3BjGAQgASgEQgIwARIbCg9zb3VyY2VfcGF0aF9paWQYBSABKARCAjABEhMKC2xpbmVfbnVtYmVyGAYgASgNEisKBGtpbmQYByABKA4yGy5wZXJmZXR0by5wcm90b3MuRnJhbWUuS2luZEgAEhIKCGtpbmRfc3RyGAggASgJSAAifQoES2luZBIQCgxLSU5EX1VOS05PV04QABIPCgtLSU5EX05BVElWRRABEg8KC0tJTkRfS0VSTkVMEAISFAoQS0lORF9JTlRFUlBSRVRFRBADEgwKCEtJTkRfSklUEAQSCwoHS0lORF9HQxAFEhAKDEtJTkRfUlVOVElNRRAGQgwKCmtpbmRfZmllbGQiMwoJQ2FsbHN0YWNrEg8KA2lpZBgBIAEoBEICMAESFQoJZnJhbWVfaWRzGAIgAygEQgIwASKTAQoPSW5saW5lQ2FsbHN0YWNrEjYKBmZyYW1lcxgBIAMoCzImLnBlcmZldHRvLnByb3Rvcy5JbmxpbmVDYWxsc3RhY2suRnJhbWUaSAoFRnJhbWUSFQoNZnVuY3Rpb25fbmFtZRgBIAEoCRITCgtzb3VyY2VfZmlsZRgCIAEoCRITCgtsaW5lX251bWJlchgDIAEoDSK4DQoLU3RhY2tTYW1wbGUSQAoMdGFza19jb250ZXh0GAEgASgLMigucGVyZmV0dG8ucHJvdG9zLlN0YWNrU2FtcGxlLlRhc2tDb250ZXh0SAASHgoQdGFza19jb250ZXh0X2lpZBgCIAEoBEICMAFIABJKChFleGVjdXRpb25fY29udGV4dBgDIAEoCzItLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5FeGVjdXRpb25Db250ZXh0SAESIwoVZXhlY3V0aW9uX2NvbnRleHRfaWlkGAQgASgEQgIwAUgBEjUKCWNhbGxzdGFjaxgFIAEoCzIgLnBlcmZldHRvLnByb3Rvcy5JbmxpbmVDYWxsc3RhY2tIAhIbCg1jYWxsc3RhY2tfaWlkGAYgASgEQgIwAUgCEhYKDHVud2luZF9lcnJvchgHIAEoCUgDEh4KEHVud2luZF9lcnJvcl9paWQYCCABKARCAjABSAMSTAoScHJpbWFyeV9kZXNjcmlwdG9yGAkgASgLMi4ucGVyZmV0dG8ucHJvdG9zLlN0YWNrU2FtcGxlLkNvdW50ZXJEZXNjcmlwdG9ySAQSJAoWcHJpbWFyeV9kZXNjcmlwdG9yX2lpZBgKIAEoBEICMAFIBBIaCg5wcmltYXJ5X3dlaWdodBgLIAEoBEICMAESTAoUZm9sbG93ZXJfZGVzY3JpcHRvcnMYDCADKAsyLi5wZXJmZXR0by5wcm90b3MuU3RhY2tTYW1wbGUuQ291bnRlckRlc2NyaXB0b3ISJgoYZm9sbG93ZXJfZGVzY3JpcHRvcl9paWRzGA0gAygEQgQQATABEh4KEGZvbGxvd2VyX3dlaWdodHMYDiADKARCBBABMAEaTgoLVGFza0NvbnRleHQSDwoDaWlkGAEgASgEQgIwARILCgNwaWQYAiABKA0SCwoDdGlkGAMgASgNEhQKCGFzeW5jX2lkGAQgASgEQgIwARpdChZBc3luY0NvbnRleHREZXNjcmlwdG9yEg8KA2lpZBgBIAEoBEICMAESDAoEbmFtZRgCIAEoCRIMCgRraW5kGAMgASgJEhYKCnBhcmVudF9paWQYBCABKARCAjABGmEKEEV4ZWN1dGlvbkNvbnRleHQSDwoDaWlkGAEgASgEQgIwARILCgNjcHUYAiABKA0SLwoEbW9kZRgDIAEoDjIhLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5Nb2RlGr8CChFDb3VudGVyRGVzY3JpcHRvchIPCgNpaWQYASABKARCAjABEgwKBG5hbWUYAiABKAkSMQoEdW5pdBgDIAEoDjIhLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5Vbml0SAASEgoIdW5pdF9zdHIYBCABKAlIABIbCg91bml0X211bHRpcGxpZXIYBSABKARCAjABEhMKC2Rlc2NyaXB0aW9uGAYgASgJEkMKBXNjb3BlGAcgASgOMjQucGVyZmV0dG8ucHJvdG9zLlN0YWNrU2FtcGxlLkNvdW50ZXJEZXNjcmlwdG9yLlNjb3BlIj8KBVNjb3BlEhUKEVNDT1BFX1VOU1BFQ0lGSUVEEAASEAoMU0NPUEVfR0xPQkFMEAESDQoJU0NPUEVfQ1BVEAJCDAoKdW5pdF9maWVsZCJ5CgRNb2RlEhAKDE1PREVfVU5LTk9XThAAEg0KCU1PREVfVVNFUhABEg8KC01PREVfS0VSTkVMEAISEwoPTU9ERV9IWVBFUlZJU09SEAMSEwoPTU9ERV9HVUVTVF9VU0VSEAQSFQoRTU9ERV9HVUVTVF9LRVJORUwQBSLeAQoEVW5pdBIUChBVTklUX1VOU1BFQ0lGSUVEEAASFAoQVU5JVF9OQU5PU0VDT05EUxABEhMKD1VOSVRfQ1BVX0NZQ0xFUxACEhUKEVVOSVRfSU5TVFJVQ1RJT05TEAMSDgoKVU5JVF9CWVRFUxAEEhQKEFVOSVRfUEFHRV9GQVVMVFMQBRIVChFVTklUX0NBQ0hFX01JU1NFUxAGEhkKFVVOSVRfQ0FDSEVfUkVGRVJFTkNFUxAHEhYKElVOSVRfQlJBTkNIX01JU1NFUxAIEg4KClVOSVRfQ09VTlQQCUIUChJ0YXNrX2NvbnRleHRfZmllbGRCGQoXZXhlY3V0aW9uX2NvbnRleHRfZmllbGRCEQoPY2FsbHN0YWNrX2ZpZWxkQhQKEnVud2luZF9lcnJvcl9maWVsZEIaChhwcmltYXJ5X2Rlc2NyaXB0b3JfZmllbGQivwEKE1N0YWNrU2FtcGxlRGVmYXVsdHMSDgoGc291cmNlGAEgASgJEkoKEnByaW1hcnlfZGVzY3JpcHRvchgCIAEoCzIuLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5Db3VudGVyRGVzY3JpcHRvchJMChRmb2xsb3dlcl9kZXNjcmlwdG9ycxgDIAMoCzIuLnBlcmZldHRvLnByb3Rvcy5TdGFja1NhbXBsZS5Db3VudGVyRGVzY3JpcHRvcirZAgoMQnVpbHRpbkNsb2NrEhkKFUJVSUxUSU5fQ0xPQ0tfVU5LTk9XThAAEhoKFkJVSUxUSU5fQ0xPQ0tfUkVBTFRJTUUQARIhCh1CVUlMVElOX0NMT0NLX1JFQUxUSU1FX0NPQVJTRRACEhsKF0JVSUxUSU5fQ0xPQ0tfTU9OT1RPTklDEAMSIgoeQlVJTFRJTl9DTE9DS19NT05PVE9OSUNfQ09BUlNFEAQSHwobQlVJTFRJTl9DTE9DS19NT05PVE9OSUNfUkFXEAUSGgoWQlVJTFRJTl9DTE9DS19CT09UVElNRRAGEhUKEUJVSUxUSU5fQ0xPQ0tfVFNDEAkSFgoSQlVJTFRJTl9DTE9DS19QRVJGEAoSHAoYQlVJTFRJTl9DTE9DS19UUkFDRV9GSUxFEAsSGAoUQlVJTFRJTl9DTE9DS19NQVhfSUQQPyIECAcQByIECAgQCA");
  var TracePacketSchema = /* @__PURE__ */ messageDesc(file_perfetto, 1);
  var TrackEvent_Type;
  (function(TrackEvent_Type2) {
    TrackEvent_Type2[TrackEvent_Type2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    TrackEvent_Type2[TrackEvent_Type2["SLICE_BEGIN"] = 1] = "SLICE_BEGIN";
    TrackEvent_Type2[TrackEvent_Type2["SLICE_END"] = 2] = "SLICE_END";
    TrackEvent_Type2[TrackEvent_Type2["INSTANT"] = 3] = "INSTANT";
    TrackEvent_Type2[TrackEvent_Type2["COUNTER"] = 4] = "COUNTER";
  })(TrackEvent_Type || (TrackEvent_Type = {}));
  var ClockSnapshot_Clock_BuiltinClocks;
  (function(ClockSnapshot_Clock_BuiltinClocks2) {
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["UNKNOWN"] = 0] = "UNKNOWN";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["REALTIME"] = 1] = "REALTIME";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["REALTIME_COARSE"] = 2] = "REALTIME_COARSE";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC"] = 3] = "MONOTONIC";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC_COARSE"] = 4] = "MONOTONIC_COARSE";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC_RAW"] = 5] = "MONOTONIC_RAW";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["BOOTTIME"] = 6] = "BOOTTIME";
    ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["BUILTIN_CLOCK_MAX_ID"] = 63] = "BUILTIN_CLOCK_MAX_ID";
  })(ClockSnapshot_Clock_BuiltinClocks || (ClockSnapshot_Clock_BuiltinClocks = {}));
  var DebugAnnotationSchema = /* @__PURE__ */ messageDesc(file_perfetto, 12);
  var DebugAnnotation_NestedValue_NestedType;
  (function(DebugAnnotation_NestedValue_NestedType2) {
    DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["DICT"] = 1] = "DICT";
    DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["ARRAY"] = 2] = "ARRAY";
  })(DebugAnnotation_NestedValue_NestedType || (DebugAnnotation_NestedValue_NestedType = {}));
  var CounterDescriptor_BuiltinCounterType;
  (function(CounterDescriptor_BuiltinCounterType2) {
    CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_UNSPECIFIED"] = 0] = "COUNTER_UNSPECIFIED";
    CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_THREAD_TIME_NS"] = 1] = "COUNTER_THREAD_TIME_NS";
    CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_THREAD_INSTRUCTION_COUNT"] = 2] = "COUNTER_THREAD_INSTRUCTION_COUNT";
  })(CounterDescriptor_BuiltinCounterType || (CounterDescriptor_BuiltinCounterType = {}));
  var CounterDescriptor_Unit;
  (function(CounterDescriptor_Unit2) {
    CounterDescriptor_Unit2[CounterDescriptor_Unit2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    CounterDescriptor_Unit2[CounterDescriptor_Unit2["TIME_NS"] = 1] = "TIME_NS";
    CounterDescriptor_Unit2[CounterDescriptor_Unit2["COUNT"] = 2] = "COUNT";
    CounterDescriptor_Unit2[CounterDescriptor_Unit2["SIZE_BYTES"] = 3] = "SIZE_BYTES";
  })(CounterDescriptor_Unit || (CounterDescriptor_Unit = {}));
  var Frame_Kind;
  (function(Frame_Kind2) {
    Frame_Kind2[Frame_Kind2["UNKNOWN"] = 0] = "UNKNOWN";
    Frame_Kind2[Frame_Kind2["NATIVE"] = 1] = "NATIVE";
    Frame_Kind2[Frame_Kind2["KERNEL"] = 2] = "KERNEL";
    Frame_Kind2[Frame_Kind2["INTERPRETED"] = 3] = "INTERPRETED";
    Frame_Kind2[Frame_Kind2["JIT"] = 4] = "JIT";
    Frame_Kind2[Frame_Kind2["GC"] = 5] = "GC";
    Frame_Kind2[Frame_Kind2["RUNTIME"] = 6] = "RUNTIME";
  })(Frame_Kind || (Frame_Kind = {}));
  var StackSample_CounterDescriptor_Scope;
  (function(StackSample_CounterDescriptor_Scope2) {
    StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["GLOBAL"] = 1] = "GLOBAL";
    StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["CPU"] = 2] = "CPU";
  })(StackSample_CounterDescriptor_Scope || (StackSample_CounterDescriptor_Scope = {}));
  var StackSample_Mode;
  (function(StackSample_Mode2) {
    StackSample_Mode2[StackSample_Mode2["UNKNOWN"] = 0] = "UNKNOWN";
    StackSample_Mode2[StackSample_Mode2["USER"] = 1] = "USER";
    StackSample_Mode2[StackSample_Mode2["KERNEL"] = 2] = "KERNEL";
    StackSample_Mode2[StackSample_Mode2["HYPERVISOR"] = 3] = "HYPERVISOR";
    StackSample_Mode2[StackSample_Mode2["GUEST_USER"] = 4] = "GUEST_USER";
    StackSample_Mode2[StackSample_Mode2["GUEST_KERNEL"] = 5] = "GUEST_KERNEL";
  })(StackSample_Mode || (StackSample_Mode = {}));
  var StackSample_Unit;
  (function(StackSample_Unit2) {
    StackSample_Unit2[StackSample_Unit2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    StackSample_Unit2[StackSample_Unit2["NANOSECONDS"] = 1] = "NANOSECONDS";
    StackSample_Unit2[StackSample_Unit2["CPU_CYCLES"] = 2] = "CPU_CYCLES";
    StackSample_Unit2[StackSample_Unit2["INSTRUCTIONS"] = 3] = "INSTRUCTIONS";
    StackSample_Unit2[StackSample_Unit2["BYTES"] = 4] = "BYTES";
    StackSample_Unit2[StackSample_Unit2["PAGE_FAULTS"] = 5] = "PAGE_FAULTS";
    StackSample_Unit2[StackSample_Unit2["CACHE_MISSES"] = 6] = "CACHE_MISSES";
    StackSample_Unit2[StackSample_Unit2["CACHE_REFERENCES"] = 7] = "CACHE_REFERENCES";
    StackSample_Unit2[StackSample_Unit2["BRANCH_MISSES"] = 8] = "BRANCH_MISSES";
    StackSample_Unit2[StackSample_Unit2["COUNT"] = 9] = "COUNT";
  })(StackSample_Unit || (StackSample_Unit = {}));
  var BuiltinClock;
  (function(BuiltinClock2) {
    BuiltinClock2[BuiltinClock2["UNKNOWN"] = 0] = "UNKNOWN";
    BuiltinClock2[BuiltinClock2["REALTIME"] = 1] = "REALTIME";
    BuiltinClock2[BuiltinClock2["REALTIME_COARSE"] = 2] = "REALTIME_COARSE";
    BuiltinClock2[BuiltinClock2["MONOTONIC"] = 3] = "MONOTONIC";
    BuiltinClock2[BuiltinClock2["MONOTONIC_COARSE"] = 4] = "MONOTONIC_COARSE";
    BuiltinClock2[BuiltinClock2["MONOTONIC_RAW"] = 5] = "MONOTONIC_RAW";
    BuiltinClock2[BuiltinClock2["BOOTTIME"] = 6] = "BOOTTIME";
    BuiltinClock2[BuiltinClock2["TSC"] = 9] = "TSC";
    BuiltinClock2[BuiltinClock2["PERF"] = 10] = "PERF";
    BuiltinClock2[BuiltinClock2["TRACE_FILE"] = 11] = "TRACE_FILE";
    BuiltinClock2[BuiltinClock2["MAX_ID"] = 63] = "MAX_ID";
  })(BuiltinClock || (BuiltinClock = {}));

  // packages/core/protocol/dist/gen/rpc_pb.js
  var file_rpc = /* @__PURE__ */ fileDesc("CglycGMucHJvdG8SCHBlcmYucnBjOjgKBm9uZXdheRIeLmdvb2dsZS5wcm90b2J1Zi5NZXRob2RPcHRpb25zGNGGAyABKAhSBm9uZXdheWIGcHJvdG8z", [file_google_protobuf_descriptor]);

  // packages/core/protocol/dist/gen/profiling_pb.js
  var file_profiling = /* @__PURE__ */ fileDesc("Cg9wcm9maWxpbmcucHJvdG8SEXBlcmYucHJvZmlsaW5nLnYxIqsECg5DYXB0dXJlUmVxdWVzdBIfChdhbmRyb2lkX2hvc3RfYWN0aXZpdGllcxgRIAMoCRIiChVlbGFwc2VkX3NpbmNlX29wZW5fbXMYECABKA1IAIgBARIeChZkZWZlcl90YXJnZXRfc2VsZWN0aW9uGA8gASgIEiAKGGFuZHJvaWRfcHJvY2Vzc19zdWZmaXhlcxgOIAMoCRIRCgl1dWlkX3NlZWQYDCABKA0SFwoPcm9vdF90cmFja191dWlkGA0gASgJEhIKCnNlc3Npb25faWQYASABKAkSEQoJZGV2aWNlX2lkGAIgASgJEh0KEGR1cmF0aW9uX3NlY29uZHMYAyABKA1IAYgBARIZChF0YXJnZXRfdGltZW91dF9tcxgEIAEoDRIsCgRob3N0GAcgASgLMh4ucGVyZi5kZXZpY2UudjEuSG9zdERlc2NyaXB0b3ISMgoLdGFyZ2V0X21vZGUYCCABKA4yHS5wZXJmLnByb2ZpbGluZy52MS5UYXJnZXRNb2RlEhcKCmNoYW5uZWxfaWQYCSABKAlIAogBARIXCgpwcm9jZXNzX2lkGAogASgNSAOIAQESGAoQbWluaWdhbWVfdmFyaWFudBgLIAEoCUIYChZfZWxhcHNlZF9zaW5jZV9vcGVuX21zQhMKEV9kdXJhdGlvbl9zZWNvbmRzQg0KC19jaGFubmVsX2lkQg0KC19wcm9jZXNzX2lkSgQIBRAGSgQIBhAHIiQKDlNlc3Npb25SZXF1ZXN0EhIKCnNlc3Npb25faWQYASABKAkiHAoIQWNjZXB0ZWQSEAoIYWNjZXB0ZWQYASABKAgiVwoSQ2FwdHVyZVBhY2tldEJhdGNoEhIKCmNoYW5uZWxfaWQYASABKAkSLQoHcGFja2V0cxgCIAMoCzIcLnBlcmZldHRvLnByb3Rvcy5UcmFjZVBhY2tldCJCChJTeW1ib2xQcm92aWRlckluZm8SDgoGZmFtaWx5GAEgASgJEg4KBmZvcm1hdBgCIAEoCRIMCgRwYXRoGAMgASgJItsBChNTeW1ib2xpemF0aW9uUmVzdWx0Eg0KBWlucHV0GAEgASgJEg4KBm91dHB1dBgCIAEoCRIVCg1maWxlc19zY2FubmVkGAMgASgNEjgKCXByb3ZpZGVycxgEIAMoCzIlLnBlcmYucHJvZmlsaW5nLnYxLlN5bWJvbFByb3ZpZGVySW5mbxIOCgZmcmFtZXMYBSABKA0SFwoPcmVzb2x2ZWRfZnJhbWVzGAYgASgNEhkKEXVucmVzb2x2ZWRfZnJhbWVzGAcgASgNEhAKCHdhcm5pbmdzGAggAygJKnAKClRhcmdldE1vZGUSGwoXVEFSR0VUX01PREVfVU5TUEVDSUZJRUQQABIYChRUQVJHRVRfTU9ERV9FWElTVElORxABEhYKElRBUkdFVF9NT0RFX0ZPTExPVxADEhMKD1RBUkdFVF9NT0RFX05FVxACMvoBCg9Qcm9maWxlckNvbnRyb2wSRwoFU3RhcnQSIS5wZXJmLnByb2ZpbGluZy52MS5DYXB0dXJlUmVxdWVzdBobLnBlcmYucHJvZmlsaW5nLnYxLkFjY2VwdGVkElYKFEFsbG93VGFyZ2V0U2VsZWN0aW9uEiEucGVyZi5wcm9maWxpbmcudjEuU2Vzc2lvblJlcXVlc3QaGy5wZXJmLnByb2ZpbGluZy52MS5BY2NlcHRlZBJGCgRTdG9wEiEucGVyZi5wcm9maWxpbmcudjEuU2Vzc2lvblJlcXVlc3QaGy5wZXJmLnByb2ZpbGluZy52MS5BY2NlcHRlZDJpChBQcm9maWxlclJlY2VpdmVyElUKDlB1Ymxpc2hQYWNrZXRzEiUucGVyZi5wcm9maWxpbmcudjEuQ2FwdHVyZVBhY2tldEJhdGNoGhYuZ29vZ2xlLnByb3RvYnVmLkVtcHR5IgSItRgBYgZwcm90bzM", [file_google_protobuf_empty, file_host, file_perfetto, file_rpc]);
  var TargetMode;
  (function(TargetMode2) {
    TargetMode2[TargetMode2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    TargetMode2[TargetMode2["EXISTING"] = 1] = "EXISTING";
    TargetMode2[TargetMode2["FOLLOW"] = 3] = "FOLLOW";
    TargetMode2[TargetMode2["NEW"] = 2] = "NEW";
  })(TargetMode || (TargetMode = {}));
  var ProfilerReceiver = /* @__PURE__ */ serviceDesc(file_profiling, 1);

  // packages/core/protocol/dist/gen/game_pb.js
  var file_game = /* @__PURE__ */ fileDesc("CgpnYW1lLnByb3RvEgxwZXJmLmdhbWUudjEiKAoLR2FtZUNvbW1hbmQSCwoDY21kGAEgASgJEgwKBGRlc2MYAiABKAkiPgoPR2FtZUNvbW1hbmRMaXN0EisKCGNvbW1hbmRzGAEgAygLMhkucGVyZi5nYW1lLnYxLkdhbWVDb21tYW5kIi8KEkdhbWVDb21tYW5kUmVxdWVzdBILCgNjbWQYASABKAkSDAoEZGF0YRgCIAEoCSJKChlFeGVjdXRlR2FtZUNvbW1hbmRSZXF1ZXN0EhIKCnNlc3Npb25faWQYASABKAkSCwoDY21kGAIgASgJEgwKBGRhdGEYAyABKAkiIQoRR2FtZUNvbW1hbmRSZXN1bHQSDAoEZGF0YRgBIAEoCSIlChRDYXB0dXJlU3RhdGVzUmVxdWVzdBINCgVuYW1lcxgBIAMoCSLxAwoTR2FtZVNuYXBzaG90T3B0aW9ucxIOCgZzdGF0ZXMYASADKAkSEAoIY291bnRlcnMYAiADKAkSEwoLZXZlbnRfbmFtZXMYAyADKAkSGwoOaW5jbHVkZV9zdGF0ZXMYBCABKAhIAIgBARIaCg1pbmNsdWRlX3N0YWdlGAUgASgISAGIAQESHQoQaW5jbHVkZV9jb3VudGVycxgGIAEoCEgCiAEBEhsKDmluY2x1ZGVfZXZlbnRzGAcgASgISAOIAQESFgoJcmVjZW50X21zGAggASgNSASIAQESEgoFbGltaXQYCSABKA1IBYgBARINCgVhZnRlchgKIAEoCRIUCgxpbmNsdWRlX2xvZ3MYCyABKAgSEgoKbG9nX2xldmVscxgMIAMoCRIQCghsb2dfZ3JlcBgNIAEoCRIaCg1sb2dfcmVjZW50X21zGA4gASgNSAaIAQESFgoJbG9nX2xpbWl0GA8gASgNSAeIAQFCEQoPX2luY2x1ZGVfc3RhdGVzQhAKDl9pbmNsdWRlX3N0YWdlQhMKEV9pbmNsdWRlX2NvdW50ZXJzQhEKD19pbmNsdWRlX2V2ZW50c0IMCgpfcmVjZW50X21zQggKBl9saW1pdEIQCg5fbG9nX3JlY2VudF9tc0IMCgpfbG9nX2xpbWl0Il0KE0dhbWVTbmFwc2hvdFJlcXVlc3QSEgoKc2Vzc2lvbl9pZBgBIAEoCRIyCgdvcHRpb25zGAIgASgLMiEucGVyZi5nYW1lLnYxLkdhbWVTbmFwc2hvdE9wdGlvbnMiIgoSR2FtZVNuYXBzaG90UmVzdWx0EgwKBGRhdGEYASABKAkiSQoXU3RhcnRDYXB0dXJlVGFza1JlcXVlc3QSEgoKc2Vzc2lvbl9pZBgBIAEoCRIRCgRtb2RlGAIgASgJSACIAQFCBwoFX21vZGUiOQoSQ2FwdHVyZVRhc2tSZXF1ZXN0EhIKCnNlc3Npb25faWQYASABKAkSDwoHdGFza19pZBgCIAEoCSKBAgoLQ2FwdHVyZVRhc2sSEgoKc2Vzc2lvbl9pZBgBIAEoCRIPCgd0YXNrX2lkGAIgASgJEg0KBXN0YXRlGAMgASgJEhYKDnJlY2VpdmVkX2J5dGVzGAQgASgNEhcKCnNpemVfYnl0ZXMYBSABKA1IAIgBARIbCg5jYXB0dXJlZF9hdF9tcxgGIAEoAUgBiAEBEhUKCGFydGlmYWN0GAcgASgJSAKIAQESEgoFZXJyb3IYCCABKAlIA4gBARIMCgRtb2RlGAkgASgJQg0KC19zaXplX2J5dGVzQhEKD19jYXB0dXJlZF9hdF9tc0ILCglfYXJ0aWZhY3RCCAoGX2Vycm9yIkUKDFNwZWN0b3JGcmFtZRIPCgdmaWxlX2lkGAEgASgJEgwKBHNpemUYAiABKA0SFgoOY2FwdHVyZWRfYXRfbXMYAyABKAEiOgoOU3BlY3RvclJlcXVlc3QSEgoKY2FwdHVyZV9pZBgBIAEoCRIUCgxmdWxsX2NhcHR1cmUYAiABKAgiRAoMR2FtZUxvZ0VudHJ5Eg0KBWxldmVsGAEgASgJEg8KB21lc3NhZ2UYAiABKAkSFAoMdGltZXN0YW1wX25zGAMgASgJIjsKDEdhbWVMb2dCYXRjaBIrCgdlbnRyaWVzGAEgAygLMhoucGVyZi5nYW1lLnYxLkdhbWVMb2dFbnRyeSLLAQoWUmVwb3J0R2FtZVN0YXRlUmVxdWVzdBI5CgVzdGF0ZRgBIAEoDjIqLnBlcmYuZ2FtZS52MS5SZXBvcnRHYW1lU3RhdGVSZXF1ZXN0LlN0YXRlEhIKCmNoYW5uZWxfaWQYAiABKAkSFAoMdGltZXN0YW1wX25zGAMgASgJIkwKBVN0YXRlEg8KC1VOU1BFQ0lGSUVEEAASEAoMR0FNRV9TVEFSVEVEEAESDwoLRklSU1RfUEFJTlQQAhIPCgtJTlRFUkFDVElWRRADMtECChBHYW1lTWFzdGVyQ2xpZW50EkoKDkNhcHR1cmVTcGVjdG9yEhwucGVyZi5nYW1lLnYxLlNwZWN0b3JSZXF1ZXN0GhoucGVyZi5nYW1lLnYxLlNwZWN0b3JGcmFtZRJVCg1DYXB0dXJlU3RhdGVzEiIucGVyZi5nYW1lLnYxLkNhcHR1cmVTdGF0ZXNSZXF1ZXN0GiAucGVyZi5nYW1lLnYxLkdhbWVTbmFwc2hvdFJlc3VsdBJFCgxMaXN0Q29tbWFuZHMSFi5nb29nbGUucHJvdG9idWYuRW1wdHkaHS5wZXJmLmdhbWUudjEuR2FtZUNvbW1hbmRMaXN0ElMKDkV4ZWN1dGVDb21tYW5kEiAucGVyZi5nYW1lLnYxLkdhbWVDb21tYW5kUmVxdWVzdBofLnBlcmYuZ2FtZS52MS5HYW1lQ29tbWFuZFJlc3VsdDKzAQoRR2FtZU1hc3RlclNlcnZpY2USVQoPUmVwb3J0R2FtZVN0YXRlEiQucGVyZi5nYW1lLnYxLlJlcG9ydEdhbWVTdGF0ZVJlcXVlc3QaFi5nb29nbGUucHJvdG9idWYuRW1wdHkiBIi1GAESRwoLUHVibGlzaExvZ3MSGi5wZXJmLmdhbWUudjEuR2FtZUxvZ0JhdGNoGhYuZ29vZ2xlLnByb3RvYnVmLkVtcHR5IgSItRgBYgZwcm90bzM", [file_google_protobuf_empty, file_rpc]);
  var ReportGameStateRequest_State;
  (function(ReportGameStateRequest_State2) {
    ReportGameStateRequest_State2[ReportGameStateRequest_State2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    ReportGameStateRequest_State2[ReportGameStateRequest_State2["GAME_STARTED"] = 1] = "GAME_STARTED";
    ReportGameStateRequest_State2[ReportGameStateRequest_State2["FIRST_PAINT"] = 2] = "FIRST_PAINT";
    ReportGameStateRequest_State2[ReportGameStateRequest_State2["INTERACTIVE"] = 3] = "INTERACTIVE";
  })(ReportGameStateRequest_State || (ReportGameStateRequest_State = {}));
  var GameMasterClient = /* @__PURE__ */ serviceDesc(file_game, 0);
  var GameMasterService = /* @__PURE__ */ serviceDesc(file_game, 1);

  // packages/core/protocol/dist/errors.js
  var RpcError = class extends Error {
    code;
    name = "RpcError";
    constructor(message2, code, options) {
      super(message2, options);
      this.code = code;
    }
  };

  // packages/core/protocol/dist/profiling.js
  var GameMasterProfilerName = "Game Master";
  var EventCategory = {
    gameLog: "game.log",
    gameStartup: "game.startup",
    performanceDiagnosis: "performance.diagnosis",
    gameStage: "game.stage",
    gameTask: "game.task",
    gameEvent: "game.event",
    gameCounter: "gm.counter",
    devToolCpu: "devtool.cpu",
    devToolHeapSnapshot: "devtool.heap_snapshot",
    diagnosisPrefix: "diagnosis."
  };

  // packages/core/protocol/dist/gen/client_wire_pb.js
  var client_wire_pb_exports = {};
  __export(client_wire_pb_exports, {
    ChannelMessageSchema: () => ChannelMessageSchema,
    ClientEnvironmentSchema: () => ClientEnvironmentSchema,
    ClientIdentitySchema: () => ClientIdentitySchema,
    ClientPlatform: () => ClientPlatform,
    ClientPlatformSchema: () => ClientPlatformSchema,
    CloseProfilerRequestSchema: () => CloseProfilerRequestSchema,
    CloseProfilerResponseSchema: () => CloseProfilerResponseSchema,
    ControlRequestSchema: () => ControlRequestSchema,
    ControlResponseSchema: () => ControlResponseSchema,
    DevToolAvailableSchema: () => DevToolAvailableSchema,
    DevToolConnectedSchema: () => DevToolConnectedSchema,
    EnvelopeSchema: () => EnvelopeSchema,
    ErrorSchema: () => ErrorSchema,
    HandshakeRequestSchema: () => HandshakeRequestSchema,
    HandshakeResponseSchema: () => HandshakeResponseSchema,
    OpenProfilerRequestSchema: () => OpenProfilerRequestSchema,
    OpenProfilerResponseSchema: () => OpenProfilerResponseSchema,
    RpcNotificationSchema: () => RpcNotificationSchema,
    RpcRequestSchema: () => RpcRequestSchema,
    RpcResponseSchema: () => RpcResponseSchema,
    StableIdSchema: () => StableIdSchema,
    V8TargetSchema: () => V8TargetSchema,
    WebKitTargetSchema: () => WebKitTargetSchema,
    file_client_wire: () => file_client_wire
  });
  var file_client_wire = /* @__PURE__ */ fileDesc("ChFjbGllbnRfd2lyZS5wcm90bxITcGVyZi5jbGllbnQud2lyZS52MSLiAwoIRW52ZWxvcGUSEgoKcmVxdWVzdF9pZBgBIAEoBRIpCgVlcnJvchgCIAEoCzIaLnBlcmYuY2xpZW50LndpcmUudjEuRXJyb3ISFgoOY2xpZW50X2NvbnRleHQYCSABKAUSPgoPY29udHJvbF9yZXF1ZXN0GAMgASgLMiMucGVyZi5jbGllbnQud2lyZS52MS5Db250cm9sUmVxdWVzdEgAEkAKEGNvbnRyb2xfcmVzcG9uc2UYBCABKAsyJC5wZXJmLmNsaWVudC53aXJlLnYxLkNvbnRyb2xSZXNwb25zZUgAEjYKC3JwY19yZXF1ZXN0GAUgASgLMh8ucGVyZi5jbGllbnQud2lyZS52MS5ScGNSZXF1ZXN0SAASOAoMcnBjX3Jlc3BvbnNlGAYgASgLMiAucGVyZi5jbGllbnQud2lyZS52MS5ScGNSZXNwb25zZUgAEkAKEHJwY19ub3RpZmljYXRpb24YByABKAsyJC5wZXJmLmNsaWVudC53aXJlLnYxLlJwY05vdGlmaWNhdGlvbkgAEj4KD2NoYW5uZWxfbWVzc2FnZRgIIAEoCzIjLnBlcmYuY2xpZW50LndpcmUudjEuQ2hhbm5lbE1lc3NhZ2VIAEIJCgdtZXNzYWdlIkMKBUVycm9yEikKBGNvZGUYASABKA4yGy5wZXJmLmVycm9yLnYxLlJwY0Vycm9yQ29kZRIPCgdtZXNzYWdlGAIgASgJIsACCg5Db250cm9sUmVxdWVzdBIYChBwcm90b2NvbF92ZXJzaW9uGAEgASgNEjoKCWhhbmRzaGFrZRgCIAEoCzIlLnBlcmYuY2xpZW50LndpcmUudjEuSGFuZHNoYWtlUmVxdWVzdEgAEkEKDW9wZW5fcHJvZmlsZXIYAyABKAsyKC5wZXJmLmNsaWVudC53aXJlLnYxLk9wZW5Qcm9maWxlclJlcXVlc3RIABJDCg5jbG9zZV9wcm9maWxlchgEIAEoCzIpLnBlcmYuY2xpZW50LndpcmUudjEuQ2xvc2VQcm9maWxlclJlcXVlc3RIABJDChJkZXZfdG9vbF9hdmFpbGFibGUYBSABKAsyJS5wZXJmLmNsaWVudC53aXJlLnYxLkRldlRvb2xBdmFpbGFibGVIAEILCglvcGVyYXRpb24izgIKD0NvbnRyb2xSZXNwb25zZRIYChBwcm90b2NvbF92ZXJzaW9uGAEgASgNEkUKE2hhbmRzaGFrZV9jb21wbGV0ZWQYAiABKAsyJi5wZXJmLmNsaWVudC53aXJlLnYxLkhhbmRzaGFrZVJlc3BvbnNlSAASRAoPcHJvZmlsZXJfb3BlbmVkGAMgASgLMikucGVyZi5jbGllbnQud2lyZS52MS5PcGVuUHJvZmlsZXJSZXNwb25zZUgAEkUKD3Byb2ZpbGVyX2Nsb3NlZBgEIAEoCzIqLnBlcmYuY2xpZW50LndpcmUudjEuQ2xvc2VQcm9maWxlclJlc3BvbnNlSAASQwoSZGV2X3Rvb2xfY29ubmVjdGVkGAUgASgLMiUucGVyZi5jbGllbnQud2lyZS52MS5EZXZUb29sQ29ubmVjdGVkSABCCAoGcmVzdWx0In4KEERldlRvb2xBdmFpbGFibGUSMwoGd2Via2l0GAEgASgLMiEucGVyZi5jbGllbnQud2lyZS52MS5XZWJLaXRUYXJnZXRIABIrCgJ2OBgCIAEoCzIdLnBlcmYuY2xpZW50LndpcmUudjEuVjhUYXJnZXRIAEIICgZ0YXJnZXQiKgoMV2ViS2l0VGFyZ2V0EhoKEndlYnZpZXdfaWRlbnRpZmllchgBIAEoCSIKCghWOFRhcmdldCISChBEZXZUb29sQ29ubmVjdGVkIi8KDkNsaWVudElkZW50aXR5Eg4KBnNvdXJjZRgBIAEoCRINCgV2YWx1ZRgCIAEoCSJPCghTdGFibGVJZBIMCgR1dWlkGAEgASgJEjUKCGlkZW50aXR5GAIgASgLMiMucGVyZi5jbGllbnQud2lyZS52MS5DbGllbnRJZGVudGl0eSJYChFDbGllbnRFbnZpcm9ubWVudBIMCgRob3N0GAEgASgJEjUKCHBsYXRmb3JtGAIgASgOMiMucGVyZi5jbGllbnQud2lyZS52MS5DbGllbnRQbGF0Zm9ybSKtAgoQSGFuZHNoYWtlUmVxdWVzdBI1CghpZGVudGl0eRgBIAEoCzIjLnBlcmYuY2xpZW50LndpcmUudjEuQ2xpZW50SWRlbnRpdHkSSQoKYXR0cmlidXRlcxgCIAMoCzI1LnBlcmYuY2xpZW50LndpcmUudjEuSGFuZHNoYWtlUmVxdWVzdC5BdHRyaWJ1dGVzRW50cnkSOwoLZW52aXJvbm1lbnQYAyABKAsyJi5wZXJmLmNsaWVudC53aXJlLnYxLkNsaWVudEVudmlyb25tZW50EhMKC3Nka192ZXJzaW9uGAQgASgJEhIKCmNyZWRlbnRpYWwYBSABKAwaMQoPQXR0cmlidXRlc0VudHJ5EgsKA2tleRgBIAEoCRINCgV2YWx1ZRgCIAEoCToCOAEiWAoRSGFuZHNoYWtlUmVzcG9uc2USEQoJY2xpZW50X2lkGAEgASgJEjAKCXN0YWJsZV9pZBgCIAEoCzIdLnBlcmYuY2xpZW50LndpcmUudjEuU3RhYmxlSWQiVwoTT3BlblByb2ZpbGVyUmVxdWVzdBIMCgRuYW1lGAEgASgJEhQKDG1vbm90b25pY19ucxgCIAEoCRIcChRzdGFydGVkX3RpbWVzdGFtcF9ucxgDIAEoCSI9ChRPcGVuUHJvZmlsZXJSZXNwb25zZRISCgpjaGFubmVsX2lkGAEgASgJEhEKCXV1aWRfc2VlZBgCIAEoDSIqChRDbG9zZVByb2ZpbGVyUmVxdWVzdBISCgpjaGFubmVsX2lkGAEgASgJIhcKFUNsb3NlUHJvZmlsZXJSZXNwb25zZSI+CgpScGNSZXF1ZXN0Eg8KB3NlcnZpY2UYASABKAkSDgoGbWV0aG9kGAIgASgJEg8KB3BheWxvYWQYAyABKAwiHgoLUnBjUmVzcG9uc2USDwoHcGF5bG9hZBgBIAEoDCJDCg9ScGNOb3RpZmljYXRpb24SDwoHc2VydmljZRgBIAEoCRIOCgZtZXRob2QYAiABKAkSDwoHcGF5bG9hZBgDIAEoDCJOCg5DaGFubmVsTWVzc2FnZRIPCgdjaGFubmVsGAEgASgJEhAKBmJpbmFyeRgCIAEoDEgAEg4KBHRleHQYAyABKAlIAEIJCgdwYXlsb2FkKrMBCg5DbGllbnRQbGF0Zm9ybRIfChtDTElFTlRfUExBVEZPUk1fVU5TUEVDSUZJRUQQABIXChNDTElFTlRfUExBVEZPUk1fV0VCEAESFgoSQ0xJRU5UX1BMQVRGT1JNX1RUEAISFwoTQ0xJRU5UX1BMQVRGT1JNX0lPUxADEhsKF0NMSUVOVF9QTEFURk9STV9BTkRST0lEEAQSGQoVQ0xJRU5UX1BMQVRGT1JNX09USEVSEAVCBqICA0dEV2IGcHJvdG8z", [file_errors]);
  var EnvelopeSchema = /* @__PURE__ */ messageDesc(file_client_wire, 0);
  var ErrorSchema = /* @__PURE__ */ messageDesc(file_client_wire, 1);
  var ControlRequestSchema = /* @__PURE__ */ messageDesc(file_client_wire, 2);
  var ControlResponseSchema = /* @__PURE__ */ messageDesc(file_client_wire, 3);
  var DevToolAvailableSchema = /* @__PURE__ */ messageDesc(file_client_wire, 4);
  var WebKitTargetSchema = /* @__PURE__ */ messageDesc(file_client_wire, 5);
  var V8TargetSchema = /* @__PURE__ */ messageDesc(file_client_wire, 6);
  var DevToolConnectedSchema = /* @__PURE__ */ messageDesc(file_client_wire, 7);
  var ClientIdentitySchema = /* @__PURE__ */ messageDesc(file_client_wire, 8);
  var StableIdSchema = /* @__PURE__ */ messageDesc(file_client_wire, 9);
  var ClientEnvironmentSchema = /* @__PURE__ */ messageDesc(file_client_wire, 10);
  var HandshakeRequestSchema = /* @__PURE__ */ messageDesc(file_client_wire, 11);
  var HandshakeResponseSchema = /* @__PURE__ */ messageDesc(file_client_wire, 12);
  var OpenProfilerRequestSchema = /* @__PURE__ */ messageDesc(file_client_wire, 13);
  var OpenProfilerResponseSchema = /* @__PURE__ */ messageDesc(file_client_wire, 14);
  var CloseProfilerRequestSchema = /* @__PURE__ */ messageDesc(file_client_wire, 15);
  var CloseProfilerResponseSchema = /* @__PURE__ */ messageDesc(file_client_wire, 16);
  var RpcRequestSchema = /* @__PURE__ */ messageDesc(file_client_wire, 17);
  var RpcResponseSchema = /* @__PURE__ */ messageDesc(file_client_wire, 18);
  var RpcNotificationSchema = /* @__PURE__ */ messageDesc(file_client_wire, 19);
  var ChannelMessageSchema = /* @__PURE__ */ messageDesc(file_client_wire, 20);
  var ClientPlatform;
  (function(ClientPlatform2) {
    ClientPlatform2[ClientPlatform2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
    ClientPlatform2[ClientPlatform2["WEB"] = 1] = "WEB";
    ClientPlatform2[ClientPlatform2["TT"] = 2] = "TT";
    ClientPlatform2[ClientPlatform2["IOS"] = 3] = "IOS";
    ClientPlatform2[ClientPlatform2["ANDROID"] = 4] = "ANDROID";
    ClientPlatform2[ClientPlatform2["OTHER"] = 5] = "OTHER";
  })(ClientPlatform || (ClientPlatform = {}));
  var ClientPlatformSchema = /* @__PURE__ */ enumDesc(file_client_wire, 0);

  // node_modules/.pnpm/@bufbuild+protobuf@2.13.0/node_modules/@bufbuild/protobuf/dist/esm/extensions.js
  function getExtension(message2, extension, options) {
    assertExtendee(extension, message2);
    const ufs = filterUnknownFields(message2.$unknown, extension);
    const [container, field, get] = createExtensionContainer(extension);
    const ctx = makeReadContext(options);
    for (const uf of ufs) {
      readField(container, new BinaryReader(uf.data), field, uf.wireType, ctx);
    }
    return get();
  }
  function getOption(element, option) {
    const message2 = element.proto.options;
    if (!message2) {
      const [, , get] = createExtensionContainer(option);
      return get();
    }
    return getExtension(message2, option);
  }
  function filterUnknownFields(unknownFields, extension) {
    if (unknownFields === void 0)
      return [];
    if (extension.fieldKind === "enum" || extension.fieldKind === "scalar") {
      for (let i = unknownFields.length - 1; i >= 0; --i) {
        if (unknownFields[i].no == extension.number) {
          return [unknownFields[i]];
        }
      }
      return [];
    }
    return unknownFields.filter((uf) => uf.no === extension.number);
  }
  function createExtensionContainer(extension, value) {
    const localName = extension.typeName;
    const field = Object.assign(Object.assign({}, extension), { kind: "field", parent: extension.extendee, localName });
    const desc = Object.assign(Object.assign({}, extension.extendee), { fields: [field], members: [field], oneofs: [] });
    const container = create(desc, value !== void 0 ? { [localName]: value } : void 0);
    return [
      reflect(desc, container),
      field,
      () => {
        const value2 = container[localName];
        if (value2 === void 0) {
          const desc2 = extension.message;
          if (isWrapperDesc(desc2)) {
            return scalarZeroValue(desc2.fields[0].scalar, desc2.fields[0].longAsString);
          }
          return create(desc2);
        }
        return value2;
      }
    ];
  }
  function assertExtendee(extension, message2) {
    if (extension.extendee.typeName != message2.$typeName) {
      throw new Error(`extension ${extension.typeName} can only be applied to message ${extension.extendee.typeName}`);
    }
  }

  // packages/shared/profiling/dist/packets.js
  function timestampNs(ms) {
    const whole = Math.floor(ms);
    const fraction = Math.round((ms - whole) * 1e6);
    return fraction === 1e6 ? `${whole + 1}000000` : `${whole}${String(fraction).padStart(6, "0")}`.replace(/^0+(?=\d)/, "");
  }
  function debugAnnotations(args) {
    return Object.entries(args).filter(([, value]) => value !== void 0).map(([name, value]) => {
      const entry = create(DebugAnnotationSchema, { nameField: { case: "name", value: name } });
      if (value === null)
        entry.value = { case: "pointerValue", value: "0" };
      else if (typeof value === "boolean")
        entry.value = { case: "boolValue", value };
      else if (typeof value === "number")
        entry.value = { case: "doubleValue", value };
      else if (typeof value === "string")
        entry.value = { case: "stringValue", value };
      else if (Array.isArray(value)) {
        if (!value.length)
          entry.value = { case: "legacyJsonValue", value: "[]" };
        else
          entry.arrayValues = value.map((item) => {
            const child = debugAnnotations({ value: item ?? null })[0];
            child.nameField = { case: void 0 };
            return child;
          });
      } else {
        const entries = debugAnnotations(value);
        if (!entries.length)
          entry.value = { case: "legacyJsonValue", value: "{}" };
        else
          entry.dictEntries = entries;
      }
      return entry;
    });
  }

  // packages/shared/profiling/dist/uuid.js
  function traceUuid(seed, ordinal) {
    const low = seed * 967296 + ordinal;
    const high = seed * 4294 + Math.floor(low / 1e6);
    return high ? String(high) + String(low % 1e6).padStart(6, "0") : String(low);
  }

  // packages/shared/profiling/dist/profiler-writer.js
  var ProfilerWriter = class {
    output;
    queue = [];
    closed = false;
    timer;
    nextTrack = 1;
    nextFlow = 1;
    flows = /* @__PURE__ */ new WeakMap();
    tracks = /* @__PURE__ */ new WeakMap();
    constructor(output) {
      this.output = output;
    }
    get rootTrackUuid() {
      return traceUuid(this.output.identity().uuidSeed, 0);
    }
    allocateSequence() {
      const sequence = this.output.allocateSequence?.() ?? this.output.identity()?.sequenceId;
      if (sequence === void 0)
        throw new Error("Profiler output does not provide a CPU sequence");
      return sequence;
    }
    resolveTrackUuid(uuid) {
      return traceUuid(this.output.identity().uuidSeed, this.trackInfo(uuid).ordinal);
    }
    publishPackets(packets) {
      return Promise.resolve(this.output.send(packets)).then(() => {
      });
    }
    /** Called by the host when the handshake has supplied the producer identity. */
    connected() {
      this.schedule();
    }
    trackUuid() {
      if (this.nextTrack >= 4294967295)
        throw new Error("Track UUID namespace exhausted");
      const uuid = Object.freeze({});
      this.tracks.set(uuid, { ordinal: this.nextTrack++ });
      return uuid;
    }
    flowId() {
      if (this.nextFlow > 4294967295)
        throw new Error("Flow ID namespace exhausted");
      const id = Object.freeze({});
      this.flows.set(id, this.nextFlow++);
      return id;
    }
    flow(id) {
      const ordinal = this.flows.get(id);
      if (ordinal === void 0)
        throw new Error("Flow ID belongs to another profiler");
      return traceUuid(this.output.identity().uuidSeed, ordinal);
    }
    trackInfo(uuid) {
      const track = this.tracks.get(uuid);
      if (!track)
        throw new Error("Track UUID belongs to another profiler");
      return track;
    }
    descriptor(uuid) {
      const track = this.trackInfo(uuid);
      track.described = true;
      if (track.parent && !this.trackInfo(track.parent).described)
        this.descriptor(track.parent);
      this.queue.push({
        track: uuid,
        parent: track.parent,
        packet: create(TracePacketSchema, {
          data: {
            case: "trackDescriptor",
            value: {
              name: track.name ?? (track.counter ? "Counters" : "Events"),
              dimensions: Object.entries(track.dimensions ?? {}).map(([name, value]) => ({
                nameField: { case: "name", value: name },
                value: { case: "stringValue", value }
              })),
              counter: track.counter || track.unit !== void 0 ? { unitName: track.unit ?? "", categories: track.categories } : void 0
            }
          }
        })
      });
    }
    track(options) {
      if (this.closed)
        throw new Error("Profiler closed");
      const track = this.trackInfo(options.uuid);
      if (options.parent)
        this.trackInfo(options.parent);
      Object.assign(track, options);
      if (options.unit !== void 0)
        track.counter = true;
      if (track.described || options.unit !== void 0)
        this.descriptor(options.uuid);
      this.schedule();
    }
    counter(options) {
      this.event(4, options, options.value);
    }
    instant(options) {
      this.event(3, options);
    }
    sliceBegin(options) {
      this.event(1, options);
    }
    sliceEnd(options) {
      this.event(2, options);
    }
    event(type, options, value) {
      if (this.closed)
        throw new Error("Profiler closed");
      const uuid = options.track;
      const track = this.trackInfo(uuid);
      if (type === 4)
        track.counter = true;
      if (!track.described)
        this.descriptor(uuid);
      this.queue.push({
        track: uuid,
        flowIds: options.flowIds?.slice(),
        terminatingFlowIds: options.terminatingFlowIds?.slice(),
        packet: create(TracePacketSchema, {
          timestamp: timestampNs(this.output.now()),
          data: {
            case: "trackEvent",
            value: {
              type,
              nameField: options.name === void 0 ? void 0 : { case: "name", value: options.name },
              categories: options.category ? [options.category] : [],
              counterValueField: value === void 0 ? void 0 : { case: "doubleCounterValue", value },
              debugAnnotations: debugAnnotations(options.args ?? {})
            }
          }
        })
      });
      if (this.queue.length > 65536)
        throw new Error("Profiler buffer capacity exceeded");
      this.schedule();
    }
    schedule() {
      if (this.closed || this.timer !== void 0 || !this.queue.length || !this.output.identity())
        return;
      this.timer = setTimeout(() => {
        this.timer = void 0;
        void this.flush().catch((error) => console.warn("Profiler upload failed:", error));
      }, 200);
    }
    async flush() {
      if (this.closed)
        return;
      const uuid = (track) => traceUuid(this.output.identity().uuidSeed, this.trackInfo(track).ordinal);
      while (this.queue.length) {
        const packets = this.queue.splice(0, 64).map(({ packet, track, parent, flowIds, terminatingFlowIds }) => {
          if (packet.data.case === "trackDescriptor") {
            packet.data.value.uuid = uuid(track);
            if (parent)
              packet.data.value.parentUuid = uuid(parent);
          } else if (packet.data.case === "trackEvent") {
            packet.data.value.trackUuid = uuid(track);
            if (flowIds)
              packet.data.value.flowIds = flowIds.map((id) => this.flow(id));
            if (terminatingFlowIds)
              packet.data.value.terminatingFlowIds = terminatingFlowIds.map((id) => this.flow(id));
          }
          return packet;
        });
        await this.publishPackets(packets);
      }
      await this.output.flush?.();
    }
    close() {
      this.closed = true;
      clearTimeout(this.timer);
      this.timer = void 0;
      this.queue = [];
    }
  };

  // packages/game-sdk/src/game/remote-log.ts
  function errorMessage(error) {
    const title = Error.prototype.toString.call(error);
    if (!error.stack) return title;
    return error.stack.startsWith(title) ? error.stack : title + "\n" + error.stack;
  }
  function message(value) {
    if (typeof value === "string") return value;
    if (value instanceof Error) return errorMessage(value);
    if (value === null || typeof value !== "object") return String(value);
    try {
      const seen = /* @__PURE__ */ new WeakSet();
      return JSON.stringify(value, (_, item) => {
        if (item instanceof Error) return errorMessage(item);
        if (typeof item === "bigint") return String(item);
        if (item && typeof item === "object") {
          if (seen.has(item)) return "[Circular]";
          seen.add(item);
        }
        return item;
      }) ?? String(value);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }
  function installRemoteLog(client) {
    const entries = [];
    const restore = [];
    let timer;
    function flush() {
      clearTimeout(timer);
      timer = void 0;
      if (entries.length && client.state === "connected") {
        void client.rpc(GameMasterService).publishLogs({ entries: entries.splice(0) }).catch(() => {
        });
      }
    }
    for (const level of ["debug", "log", "info", "warn", "error"]) {
      const original = console[level];
      if (typeof original !== "function") continue;
      const hook = (...args) => {
        const timestamp = timestampNs(host.now());
        original.apply(console, args);
        if (entries.length >= 256) entries.shift();
        entries.push({
          timestampNs: timestamp,
          level,
          message: (args.length === 1 ? message(args[0]) : args.map(message).join(" ")).slice(
            0,
            32768
          )
        });
        if (client.state === "connected") {
          if (entries.length >= 32) flush();
          else timer ??= setTimeout(flush, 100);
        }
      };
      console[level] = hook;
      restore.push(() => {
        if (console[level] === hook) console[level] = original;
      });
    }
    client.onStateChange((state) => {
      if (state === "connected") flush();
      if (state === "closed") {
        clearTimeout(timer);
        entries.length = 0;
        for (const undo of restore) undo();
      }
    });
  }

  // packages/game-sdk/src/game/commands.ts
  var Commands = class {
    categories = /* @__PURE__ */ new Map();
    register(category, register) {
      this.registerRaw(category, (builder) => {
        register({
          addCmd(cmd, handler, desc) {
            builder.addCmd(
              cmd,
              async (data) => {
                const result = await handler(JSON.parse(data));
                return JSON.stringify(result) ?? "null";
              },
              desc
            );
          }
        });
      });
    }
    registerRaw(category, register) {
      const commands = /* @__PURE__ */ new Map();
      register({
        addCmd(cmd, handler, desc) {
          const id = `${category}:${cmd}`;
          commands.set(id, { cmd: id, desc, execute: async (data) => await handler(data) });
        }
      });
      this.categories.set(category, commands);
    }
    unregister(category) {
      this.categories.delete(category);
    }
    list() {
      return {
        commands: [...this.categories.values()].flatMap(
          (commands) => [...commands.values()].map(({ cmd, desc }) => ({ cmd, desc }))
        )
      };
    }
    async execute(cmd, data) {
      for (const commands of this.categories.values()) {
        const command = commands.get(cmd);
        if (command) {
          try {
            return { data: await command.execute(data) };
          } catch (error) {
            throw new RpcError(String(error), RpcErrorCode.INTERNAL);
          }
        }
      }
      throw new RpcError(`Command not found: ${cmd}`, RpcErrorCode.NOT_FOUND);
    }
  };

  // packages/game-sdk/src/game/spector.ts
  var SpectorFrames = class {
    source;
    capturing = false;
    install(spector, context) {
      if (this.capturing) throw new Error("Spector capture in progress");
      this.source = { spector, context };
    }
    async capture(fullCapture, onCapture) {
      if (!this.source) throw new Error("Install Spector with GD_DEBUG.installSpector first");
      if (this.capturing) throw new Error("Spector capture in progress");
      const { spector, context } = this.source;
      this.capturing = true;
      try {
        return await new Promise((resolve, reject) => {
          const listener = spector.onCapture.add((capture) => {
            cleanup();
            try {
              const capturedAtMs = Date.now();
              onCapture();
              resolve({
                capturedAtMs,
                bytes: getTextEncoding().encodeUtf8(JSON.stringify(capture))
              });
            } catch (error) {
              reject(error);
            }
          });
          function abort(message2) {
            cleanup();
            reject(new Error(message2));
            try {
              spector.stopCapture();
            } catch {
            }
          }
          const timer = setTimeout(() => abort("No WebGL frame captured within 10s"), 1e4);
          function cleanup() {
            clearTimeout(timer);
            spector.onCapture.remove(listener);
          }
          try {
            spector.captureNextFrame(context, false, fullCapture);
          } catch (error) {
            cleanup();
            reject(error);
          }
        });
      } finally {
        this.capturing = false;
      }
    }
  };

  // packages/game-sdk/src/game/game-master.ts
  function createGameDebug(commands = new Commands(), trace = {
    stage() {
    },
    event() {
    },
    counter() {
    },
    task: { begin() {
    }, end() {
    } },
    diagnosis: { begin() {
    }, end() {
    } }
  }, captures = /* @__PURE__ */ new Map(), frames = new SpectorFrames()) {
    return {
      markInteractive() {
      },
      installSpector: frames.install.bind(frames),
      ...trace,
      listCommands: () => commands.list(),
      executeCommand: async (cmd, data = {}) => JSON.parse((await commands.execute(cmd, JSON.stringify(data))).data),
      captureStates: (names = []) => [...captures].filter(([name]) => !names.length || names.includes(name)).map(([name, capture]) => {
        try {
          return { name, data: JSON.parse(JSON.stringify(capture())) };
        } catch (error) {
          return { name, error: String(error) };
        }
      }),
      registerStatesCapture: (name, capture) => {
        captures.set(name, capture);
      },
      unregisterStatesCapture: (name) => {
        captures.delete(name);
      },
      registerCommands: (category, register) => commands.register(category, register),
      registerCommandsRaw: (category, register) => commands.registerRaw(category, register),
      unregisterCommands: (category) => commands.unregister(category)
    };
  }
  function createGameMaster(client, profiler, remoteLog = false) {
    if (remoteLog) installRemoteLog(client);
    const commands = new Commands();
    const captures = /* @__PURE__ */ new Map();
    let warned = false;
    const warn = (error) => {
      if (!warned) {
        warned = true;
        console.warn("Game SDK:", String(error));
      }
    };
    const GameTrace = createGameTrace(client, profiler, warn);
    const frames = new SpectorFrames();
    const debug2 = createGameDebug(commands, GameTrace, captures, frames);
    debug2.markInteractive = () => client.markInteractive();
    client.implement(GameMasterClient, {
      captureSpector: async ({ captureId, fullCapture }) => {
        const { bytes, capturedAtMs } = await frames.capture(fullCapture, () => {
          debug2.event("spector.capture", { captureId, frame: 1 });
        });
        await profiler.flush();
        const files = client.rpc(FileService);
        const { fileId } = await files.create({
          size: bytes.length,
          contentType: "application/json"
        });
        async function upload() {
          const chunkSize = 1024 * 1024;
          for (let offset = 0; offset < bytes.length; offset += chunkSize)
            await files.write({ fileId, data: bytes.subarray(offset, offset + chunkSize) });
          await files.complete({ fileId });
        }
        void upload().catch(async (error) => {
          await files.fail({ fileId, message: String(error) }).catch(warn);
        });
        return { fileId, size: bytes.length, capturedAtMs };
      },
      captureStates: ({ names }) => ({ data: JSON.stringify(debug2.captureStates(names)) }),
      listCommands: () => debug2.listCommands(),
      executeCommand: ({ cmd, data }) => commands.execute(cmd, data)
    });
    return debug2;
  }
  function createGameTrace(client, profiler, warn) {
    let diagnosisTrack;
    let diagnosisStarted = false;
    let diagnosisEnded = false;
    let hasStage = false;
    let activeTask;
    const counters = /* @__PURE__ */ new Map();
    const stages = profiler.trackUuid(), events = profiler.trackUuid(), tasks = profiler.trackUuid();
    profiler.track({ uuid: stages, name: "Stages" });
    profiler.track({ uuid: events, name: "Events" });
    profiler.track({ uuid: tasks, name: "Tasks" });
    return {
      diagnosis: {
        begin() {
          if (client.state === "closed" || diagnosisStarted) return;
          diagnosisTrack = profiler.trackUuid();
          profiler.track({ uuid: diagnosisTrack, name: EventCategory.performanceDiagnosis });
          profiler.sliceBegin({
            track: diagnosisTrack,
            name: EventCategory.performanceDiagnosis,
            category: EventCategory.performanceDiagnosis
          });
          diagnosisStarted = true;
        },
        end() {
          if (client.state === "closed" || !diagnosisStarted || diagnosisEnded) return;
          profiler.sliceEnd({ track: diagnosisTrack });
          diagnosisEnded = true;
        }
      },
      task: {
        begin(name, data) {
          if (client.state === "closed") return;
          if (activeTask !== void 0) {
            warn(`Task ${activeTask} is still active; ignored begin(${name})`);
            return;
          }
          try {
            profiler.sliceBegin({
              track: tasks,
              name,
              category: EventCategory.gameTask,
              args: data === void 0 ? void 0 : { data }
            });
            activeTask = name;
          } catch (error) {
            warn(error);
          }
        },
        end(name) {
          if (client.state === "closed") return;
          if (activeTask !== name) {
            warn(`No active task ${name}; ignored end(${name})`);
            return;
          }
          try {
            profiler.sliceEnd({
              track: tasks,
              category: EventCategory.gameTask
            });
            activeTask = void 0;
          } catch (error) {
            warn(error);
          }
        }
      },
      counter(name, value) {
        if (client.state === "closed") return;
        try {
          let track = counters.get(name);
          if (!track) {
            track = profiler.trackUuid();
            profiler.track({
              uuid: track,
              name,
              categories: [EventCategory.gameCounter]
            });
            counters.set(name, track);
          }
          profiler.counter({ track, value });
        } catch (error) {
          warn(error);
        }
      },
      stage(name, data) {
        if (client.state === "closed") return;
        try {
          if (hasStage)
            profiler.sliceEnd({
              track: stages,
              category: EventCategory.gameStage
            });
          profiler.sliceBegin({
            track: stages,
            name,
            category: EventCategory.gameStage,
            args: data === void 0 ? void 0 : { data }
          });
          hasStage = true;
        } catch (error) {
          warn(error);
        }
      },
      event(name, data) {
        if (client.state === "closed") return;
        try {
          profiler.instant({
            track: events,
            name,
            category: EventCategory.gameEvent,
            args: data === void 0 ? void 0 : { data }
          });
        } catch (error) {
          warn(error);
        }
      }
    };
  }

  // packages/game-sdk/src/internal/profiler.ts
  var Profiler = class {
    writer;
    unsubscribe;
    constructor(client) {
      this.writer = new ProfilerWriter({
        identity: () => client.state === "connected" ? {
          uuidSeed: client.uuidSeed
        } : void 0,
        now: () => host.now(),
        send: (packets) => client.rpc(ProfilerReceiver).publishPackets({ channelId: client.channelId, packets: [...packets] })
      });
      this.unsubscribe = client.onStateChange((state) => {
        if (state === "connected") this.writer.connected();
        else if (state === "closed") this.close();
      });
    }
    close() {
      this.unsubscribe?.();
      this.writer.close();
    }
  };

  // packages/shared/common/dist/package-info/index.js
  var GAMEDOCK_VERSION_LINE = "0.6";
  var GAMEDOCK_VERSION = `${GAMEDOCK_VERSION_LINE}.0-dev`;

  // packages/game-sdk/src/internal/handshake.ts
  async function handshake(socket, connection, peer, options) {
    await new Promise((resolve, reject) => {
      let unsubscribe;
      const finish = (error) => {
        clearTimeout(timer);
        socket.removeEventListener("open", opened);
        unsubscribe?.();
        if (error) reject(error);
        else resolve();
      };
      const opened = () => finish();
      const closed = () => finish(new Error("Socket closed"));
      const timer = setTimeout(
        () => finish(new Error("Socket open timeout")),
        options.timeoutMs ?? 5e3
      );
      if (socket.readyState === 1) opened();
      else if (socket.readyState === 0) {
        socket.addEventListener("open", opened);
        unsubscribe = connection.onClose(closed);
      } else closed();
    });
    const response = await peer.control(
      {
        case: "handshake",
        value: create(client_wire_pb_exports.HandshakeRequestSchema, {
          environment: { platform: options.platform, host: options.host },
          sdkVersion: GAMEDOCK_VERSION,
          identity: options.identity,
          attributes: options.attributes
        })
      },
      options.timeoutMs
    );
    if (response.case !== "handshakeCompleted" || !response.value.clientId)
      throw new Error("Invalid handshake response");
    return response.value;
  }

  // packages/core/transport/dist/method.js
  var onewayMethods = /* @__PURE__ */ new WeakMap();
  function isOneway(method) {
    const cached = onewayMethods.get(method);
    if (cached !== void 0)
      return cached;
    const seen = /* @__PURE__ */ new Set();
    const files = [method.parent.file];
    let result = false;
    for (const file of files) {
      if (seen.has(file))
        continue;
      seen.add(file);
      const option = file.extensions.find((extension) => extension.typeName === "perf.rpc.oneway");
      if (option) {
        result = getOption(method, option) === true;
        break;
      }
      files.push(...file.dependencies);
    }
    onewayMethods.set(method, result);
    return result;
  }

  // packages/core/transport/dist/wire.js
  var CONTROL_PROTOCOL_VERSION = 2;
  var WIRE_CONTROL = "client-control";
  var WIRE_RPC = "rpc";
  function decodeEnvelope(data) {
    if (typeof data === "string")
      throw new Error("Expected a binary protobuf Envelope");
    return fromBinary(client_wire_pb_exports.EnvelopeSchema, data);
  }
  function encodeEnvelope(message2) {
    return toBinary(client_wire_pb_exports.EnvelopeSchema, create(client_wire_pb_exports.EnvelopeSchema, message2));
  }
  var clientWireFraming = {
    encode(channel, data) {
      if (channel === WIRE_CONTROL || channel === WIRE_RPC)
        return data;
      return encodeEnvelope({
        message: {
          case: "channelMessage",
          value: {
            channel,
            payload: typeof data === "string" ? { case: "text", value: data } : { case: "binary", value: data }
          }
        }
      });
    },
    decode(data) {
      const { message: message2 } = decodeEnvelope(data);
      switch (message2.case) {
        case "controlRequest":
        case "controlResponse":
          return { channel: WIRE_CONTROL, data };
        case "rpcRequest":
        case "rpcResponse":
        case "rpcNotification":
          return { channel: WIRE_RPC, data };
        case "channelMessage": {
          const { channel, payload } = message2.value;
          if (channel === WIRE_CONTROL || channel === WIRE_RPC || !payload.case)
            throw new Error("Reserved or invalid message channel");
          return { channel, data: payload.value };
        }
        // A future envelope branch is not meaningful to this peer.
        default:
          return void 0;
      }
    }
  };
  var WirePeer = class {
    onError;
    pending = /* @__PURE__ */ new Map();
    lastRequestId = 0;
    rpcContext;
    handlers = /* @__PURE__ */ new Map();
    dispose = [];
    closed = false;
    constructor(connection, onError = console.error, rpcOwner = "peer") {
      this.onError = onError;
      this.rpcContext = "sendRpcMessage" in connection ? 1 << 24 : 0;
      if ("sendRpcMessage" in connection) {
        this.sendFrame = (_, bytes) => connection.sendRpcMessage(bytes);
        this.dispose.push(connection.onRpcMessage((bytes) => {
          void this.receive(decodeEnvelope(bytes)).catch(this.onError);
        }));
        return;
      }
      this.sendFrame = (channel, bytes) => connection.sendNow(channel, bytes);
      this.dispose.push(connection.channel(WIRE_CONTROL).onMessage((data) => this.response(decodeEnvelope(data))));
      if (rpcOwner === "peer")
        this.dispose.push(connection.channel(WIRE_RPC).onMessage((data) => {
          void this.receive(decodeEnvelope(data)).catch(this.onError);
        }));
      this.dispose.push(connection.onClose(() => this.close()));
    }
    sendFrame;
    send(channel, envelope) {
      this.sendFrame(channel, encodeEnvelope(envelope));
    }
    request(channel, envelope, timeoutMs = 5e3) {
      if (this.closed)
        return Promise.reject(new RpcError("Client closed", RpcErrorCode.UNAVAILABLE));
      do {
        this.lastRequestId = this.lastRequestId % 2147483647 + 1;
      } while (this.pending.has(this.lastRequestId));
      const id = this.lastRequestId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new RpcError("Request timed out", RpcErrorCode.DEADLINE_EXCEEDED));
        }, timeoutMs);
        this.pending.set(id, {
          resolve: (value) => {
            clearTimeout(timer);
            resolve(value);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          }
        });
        try {
          this.send(channel, { ...envelope, requestId: id });
        } catch (error) {
          this.pending.get(id).reject(error);
          this.pending.delete(id);
        }
      });
    }
    async control(operation, timeoutMs) {
      const response = await this.request(WIRE_CONTROL, {
        message: {
          case: "controlRequest",
          value: { protocolVersion: CONTROL_PROTOCOL_VERSION, operation }
        }
      }, timeoutMs);
      if (response.message.case !== "controlResponse")
        throw new Error("Invalid control reply");
      if (response.message.value.protocolVersion !== CONTROL_PROTOCOL_VERSION)
        throw new RpcError("Unsupported control protocol version", RpcErrorCode.UNIMPLEMENTED);
      return response.message.value.result;
    }
    call(service, method, payload, timeoutMs) {
      return this.request(WIRE_RPC, {
        clientContext: this.rpcContext,
        message: { case: "rpcRequest", value: { service, method, payload } }
      }, timeoutMs).then((response) => {
        if (response.message.case !== "rpcResponse")
          throw new Error("Invalid RPC reply");
        if (!response.message.value.payload)
          throw new Error("Missing RPC payload");
        return response.message.value.payload;
      });
    }
    notify(service, method, payload) {
      this.send(WIRE_RPC, {
        message: { case: "rpcNotification", value: { service, method, payload } }
      });
    }
    handle(service, method, handle, oneway2 = false) {
      this.handlers.set(`${service}/${method}`, { handle, oneway: oneway2 });
    }
    unhandle(service, method) {
      this.handlers.delete(`${service}/${method}`);
    }
    response(envelope) {
      const { message: message2 } = envelope;
      if (message2.case !== "rpcResponse" && message2.case !== "controlResponse")
        return;
      const id = envelope.requestId;
      const call = this.pending.get(id);
      this.pending.delete(id);
      if (envelope.error)
        call?.reject(new RpcError(envelope.error.message, envelope.error.code));
      else
        call?.resolve(envelope);
    }
    async receive(envelope) {
      const { message: message2 } = envelope;
      if (message2.case === "rpcResponse") {
        this.response(envelope);
        return;
      }
      if (message2.case !== "rpcRequest" && message2.case !== "rpcNotification")
        return;
      const request = message2.value;
      const notification = message2.case === "rpcNotification";
      let payload;
      let failure;
      try {
        const handler = this.handlers.get(`${request.service}/${request.method}`);
        if (!handler)
          throw new RpcError(`Method not found: ${request.service}/${request.method}`, RpcErrorCode.UNIMPLEMENTED);
        if (handler.oneway !== notification)
          throw new RpcError("RPC invocation kind mismatch", RpcErrorCode.INVALID_ARGUMENT);
        payload = await handler.handle(request.payload);
      } catch (error) {
        if (notification) {
          this.onError(error);
          return;
        }
        failure = create(client_wire_pb_exports.ErrorSchema, {
          code: error instanceof RpcError ? error.code : RpcErrorCode.INTERNAL,
          message: error instanceof Error ? error.message : String(error)
        });
      }
      if (!notification && !this.closed && message2.case === "rpcRequest")
        this.send(WIRE_RPC, {
          requestId: envelope.requestId,
          clientContext: envelope.clientContext,
          error: failure,
          message: { case: "rpcResponse", value: { payload } }
        });
    }
    close() {
      if (this.closed)
        return;
      this.closed = true;
      for (const off of this.dispose.splice(0))
        off();
      for (const call of this.pending.values())
        call.reject(new RpcError("Connection closed", RpcErrorCode.UNAVAILABLE));
      this.pending.clear();
      this.handlers.clear();
    }
  };
  var RpcClient = class {
    endpoint;
    constructor(endpoint) {
      this.endpoint = endpoint;
    }
    createClient(service) {
      return Object.fromEntries(service.methods.map((method) => [
        method.localName,
        async (input, options) => {
          const payload = toBinary(method.input, create(method.input, input));
          if (isOneway(method)) {
            this.endpoint.notify(service.typeName, method.name, payload);
            return create(method.output);
          }
          return fromBinary(method.output, await this.endpoint.call(service.typeName, method.name, payload, options?.timeoutMs));
        }
      ]));
    }
    implement(service, implementation) {
      for (const method of service.methods) {
        const fn = implementation[method.localName];
        this.endpoint.handle(service.typeName, method.name, async (payload) => {
          const result = await fn(fromBinary(method.input, payload));
          return toBinary(method.output, create(method.output, result));
        }, isOneway(method));
      }
      return () => {
        for (const method of service.methods)
          this.endpoint.unhandle(service.typeName, method.name);
      };
    }
  };

  // packages/core/transport/dist/client.js
  var CLIENT_MESSAGES = "custom";
  function clientIdentity(input) {
    const identity = input;
    if (!identity || typeof identity.source !== "string" || !identity.source || identity.source.includes(":") || typeof identity.value !== "string" || !identity.value)
      throw new Error("Identity requires a nonempty source without ':' and a nonempty value");
    const result = Object.freeze({ source: identity.source, value: identity.value });
    encodeControl(result);
    return result;
  }
  function clientStableId(input) {
    const identity = clientIdentity(input);
    const uuid = input.uuid;
    if (typeof uuid !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid))
      throw new Error("Invalid stable UUID");
    return Object.freeze({ uuid, source: identity.source, value: identity.value });
  }
  function encodeControl(value, encoding = "binary") {
    const json = JSON.stringify(value);
    if (encoding === "json") {
      if (json.length * 3 > 16384)
        throw new Error("Client identity exceeds 16 KiB");
      return json;
    }
    const bytes = getTextEncoding().encodeUtf8(json);
    if (bytes.length > 16384)
      throw new Error("Client identity exceeds 16 KiB");
    return bytes;
  }

  // packages/game-sdk/src/internal/client.ts
  var SDKClient = class {
    constructor(options) {
      this.options = options;
      if (options.timeoutMs !== void 0 && (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0))
        throw new Error("Invalid connect timeout");
      this.options = {
        ...options,
        url: options.url ? `${options.url.replace(/\/$/, "")}/v1/game` : void 0,
        identity: options.identity === void 0 ? void 0 : clientIdentity(options.identity)
      };
      this.attributes = options.attributes ?? {};
    }
    startedTimestamp = timestampNs(host.now());
    clientId = "";
    channelId = "";
    uuidSeed = 0;
    stableId;
    get id() {
      return this.clientId;
    }
    attributes;
    current = "new";
    get state() {
      return this.current;
    }
    connection;
    peer;
    rpcClient;
    native;
    registrations = [];
    implement(protocol, implementation) {
      const register = (peer) => {
        peer.implement(protocol, implementation);
      };
      this.registrations.push(register);
      if (this.rpcClient) register(this.rpcClient);
    }
    offExit = () => {
    };
    nativeOff;
    socket;
    connecting;
    listeners = /* @__PURE__ */ new Set();
    states = /* @__PURE__ */ new Set();
    get tag() {
      return this.options.tag ?? "";
    }
    rpc(protocol) {
      if (!this.rpcClient || this.state !== "connected") throw new Error("Client is not connected");
      return this.rpcClient.createClient(protocol);
    }
    stateTo(state) {
      if (this.current === state) return;
      this.current = state;
      for (const listener of this.states) {
        try {
          listener(state);
        } catch (error) {
          console.error(error);
        }
      }
      if (state === "closed") {
        this.states.clear();
        this.listeners.clear();
      }
    }
    connect() {
      if (this.current === "closed")
        return Promise.reject(new Error("Client closed; create a new client"));
      return this.connecting ??= Promise.resolve().then(() => this.open());
    }
    interactiveTimestamp;
    markInteractive() {
      if (this.interactiveTimestamp !== void 0) return;
      this.interactiveTimestamp = timestampNs(host.now());
      if (this.channelId)
        this.reportState(ReportGameStateRequest_State.INTERACTIVE, this.interactiveTimestamp);
    }
    reportStartup(started) {
      this.reportState(ReportGameStateRequest_State.GAME_STARTED, started);
      if (this.interactiveTimestamp !== void 0)
        this.reportState(ReportGameStateRequest_State.INTERACTIVE, this.interactiveTimestamp);
    }
    reportState(state, timestampNs2) {
      void this.rpcClient.createClient(GameMasterService).reportGameState({ state, timestampNs: timestampNs2, channelId: this.channelId }).catch((error) => console.warn("Game state:", error));
    }
    async open() {
      if (this.current === "closed") throw new Error("Client closed");
      this.stateTo("connecting");
      if (this.state === "closed") throw new Error("Client closed");
      try {
        const native = host.getDebugChannel();
        if (native) {
          this.native = native;
          this.clientId = native.getClientId();
          const stable = native.getStableId();
          this.stableId = clientStableId({ uuid: stable?.uuid, ...stable?.identity });
          this.peer = new WirePeer(native);
          this.rpcClient = new RpcClient(this.peer);
          for (const register of this.registrations) register(this.rpcClient);
          this.syncNativeSubscription();
          const started2 = timestampNs(host.now());
          const profiler2 = await native.openProfiler(
            create(client_wire_pb_exports.OpenProfilerRequestSchema, {
              name: this.options.gameMaster ? GameMasterProfilerName : this.tag || "JavaScript",
              monotonicNs: timestampNs(host.now()),
              startedTimestampNs: this.startedTimestamp
            })
          );
          if (this.current !== "connecting") {
            await native.closeProfiler(profiler2.channelId);
            throw new Error("Client closed");
          }
          this.channelId = profiler2.channelId;
          this.uuidSeed = profiler2.uuidSeed;
          this.reportStartup(started2);
          this.stateTo("connected");
          return;
        }
        if (!this.options.url)
          throw new Error("A service URL is required without a native debug channel");
        const socket = this.socket = (this.options.createSocket ?? host.createSocket)(
          this.options.url
        );
        const connection = this.connection = new Connection(socket);
        connection.setFraming(clientWireFraming);
        const peer = this.peer = new WirePeer(connection);
        this.rpcClient = new RpcClient(peer);
        for (const register of this.registrations) register(this.rpcClient);
        connection.onClose(() => {
          this.offExit();
          this.peer?.close();
          this.stateTo("closed");
        });
        this.offExit = host.onExit(() => {
          void this.close();
        });
        connection.channel(CLIENT_MESSAGES).onMessage((data) => {
          if (this.current !== "connected") {
            void this.close();
            return;
          }
          if (typeof data === "string") return;
          for (const listener of this.listeners) {
            try {
              listener(data);
            } catch (error) {
              console.error(error);
            }
          }
        });
        const identity = await handshake(socket, connection, peer, {
          platform: host.platform() === "tt" ? client_wire_pb_exports.ClientPlatform.TT : client_wire_pb_exports.ClientPlatform.WEB,
          identity: this.options.identity,
          attributes: { ...this.tag ? { tag: this.tag } : {}, ...this.attributes },
          timeoutMs: this.options.timeoutMs
        });
        this.clientId = identity.clientId;
        this.stableId = clientStableId({
          uuid: identity.stableId?.uuid,
          ...identity.stableId?.identity
        });
        const started = timestampNs(host.now());
        const profiler = await peer.control(
          {
            case: "openProfiler",
            value: create(client_wire_pb_exports.OpenProfilerRequestSchema, {
              name: this.options.gameMaster ? GameMasterProfilerName : this.tag ? `Game-client: ${this.tag}` : "Game-client",
              monotonicNs: timestampNs(host.now()),
              startedTimestampNs: this.startedTimestamp
            })
          },
          this.options.timeoutMs
        );
        if (profiler.case !== "profilerOpened") throw new Error("Invalid profiler response");
        this.channelId = profiler.value.channelId;
        this.uuidSeed = profiler.value.uuidSeed;
        if (this.options.gameMaster) this.reportStartup(started);
        this.stateTo("connected");
      } catch (error) {
        await this.close();
        throw error;
      }
    }
    send(data) {
      if (this.current !== "connected") throw new Error("Client is not connected");
      if (this.native) this.native.channel(CLIENT_MESSAGES).send(data);
      else this.connection.sendNow(CLIENT_MESSAGES, data);
    }
    syncNativeSubscription() {
      if (this.native && this.listeners.size && !this.nativeOff) {
        this.nativeOff = this.native.channel(CLIENT_MESSAGES).onMessage((data) => {
          if (typeof data !== "string") for (const listener of this.listeners) listener(data);
        });
      } else if (!this.listeners.size && this.nativeOff) {
        this.nativeOff();
        this.nativeOff = void 0;
      }
    }
    onMessage(listener) {
      if (this.current === "closed") throw new Error("Client closed");
      this.listeners.add(listener);
      this.syncNativeSubscription();
      return () => {
        this.listeners.delete(listener);
        this.syncNativeSubscription();
      };
    }
    onStateChange(listener) {
      if (this.current === "closed") {
        listener("closed");
        return () => {
        };
      }
      this.states.add(listener);
      return () => {
        this.states.delete(listener);
      };
    }
    async close() {
      if (this.current === "closed") return;
      this.offExit();
      this.nativeOff?.();
      this.nativeOff = void 0;
      this.peer?.close();
      this.stateTo("closed");
      if (this.native && this.channelId) await this.native.closeProfiler(this.channelId);
      else if (this.connection) await this.connection.close();
      else this.socket?.close();
    }
  };

  // packages/game-sdk/src/api/index.ts
  var apiKey = Symbol.for("perf-mate.game-sdk.api");
  var root2 = globalThis;
  var perfApi = root2[apiKey] ??= createApi();
  function createApi() {
    let client;
    let profiler;
    const pendingListeners = /* @__PURE__ */ new Set();
    function subscribe(attach) {
      if (client) return attach(client);
      let remove;
      const pending = (connected) => {
        remove = attach(connected);
      };
      pendingListeners.add(pending);
      return () => {
        pendingListeners.delete(pending);
        remove?.();
      };
    }
    function connectedClient() {
      if (!client) throw new Error("Call perfApi.connect() before using this capability");
      return client;
    }
    return Object.freeze({
      connect(options) {
        if (!client) {
          if (!options) return Promise.reject(new Error("Connection options are required"));
          client = new SDKClient(options);
          for (const attach of pendingListeners) attach(client);
          pendingListeners.clear();
          const source = new Profiler(client);
          profiler = createProfiler(source.writer);
          if (options.gameMaster) {
            const debug2 = Object.freeze(createGameMaster(client, source.writer, options.remoteLog));
            Object.defineProperty(globalThis, "GD_DEBUG", { value: debug2, configurable: true });
          }
        }
        return client.connect();
      },
      get id() {
        return client?.id ?? "";
      },
      get stableId() {
        return client?.stableId;
      },
      get attributes() {
        return connectedClient().attributes;
      },
      get state() {
        return client?.state ?? "new";
      },
      get profiler() {
        connectedClient();
        return profiler;
      },
      onStateChange: (listener) => subscribe((client2) => client2.onStateChange(listener)),
      close: () => client ? client.close() : Promise.resolve(),
      customChannel: Object.freeze({
        send: (data) => connectedClient().send(data),
        onMessage: (listener) => subscribe((client2) => client2.onMessage(listener))
      })
    });
  }
  function createProfiler(profiler) {
    return Object.freeze({
      trackUuid: () => profiler.trackUuid(),
      flowId: () => profiler.flowId(),
      track: ({ uuid, parentUuid, name, unit, categories }) => profiler.track({ uuid, parent: parentUuid, name, unit, categories }),
      counter: ({ trackUuid, ...options }) => profiler.counter({ ...options, track: trackUuid }),
      instant: ({ trackUuid, ...options }) => profiler.instant({ ...options, track: trackUuid }),
      sliceBegin: ({ trackUuid, ...options }) => profiler.sliceBegin({ ...options, track: trackUuid }),
      sliceEnd: ({ trackUuid, ...options }) => profiler.sliceEnd({ ...options, track: trackUuid })
    });
  }

  // packages/game-sdk/src/game/index.ts
  var installed = Symbol.for("perf-mate.game-sdk");
  var root3 = globalThis;
  function boot2() {
    if (root3[installed]) return;
    if (root3.GD_DEBUG !== void 0) {
      console.warn("GD_DEBUG is already installed");
      return;
    }
    Object.defineProperty(root3, installed, { value: true });
    const debug2 = createGameDebug();
    try {
      const query = host.launchQuery();
      if (query.__gd_ws_url !== void 0 && typeof query.__gd_ws_url !== "string")
        throw new Error("__gd_ws_url must be a string");
      if (query.__gd_attrs !== void 0 && typeof query.__gd_attrs !== "string")
        throw new Error("__gd_attrs must be a string");
      const attrs = JSON.parse(query.__gd_attrs ?? "{}");
      if (!attrs || typeof attrs !== "object" || Array.isArray(attrs) || Object.values(attrs).some((value) => typeof value !== "string"))
        throw new Error("__gd_attrs must contain a JSON object of string values");
      if (query.pm_tag !== void 0 && typeof query.pm_tag !== "string")
        throw new Error("pm_tag must be a string");
      if (query.__gd_ws_url || host.getDebugChannel()) {
        void perfApi.connect({
          url: query.__gd_ws_url,
          tag: query.pm_tag ?? "",
          attributes: attrs,
          gameMaster: true,
          remoteLog: query.pm_remote_log === "1"
        }).catch((error) => console.warn("Game SDK:", String(error)));
        if (root3.GD_DEBUG !== void 0) return;
      }
    } catch (error) {
      console.warn("Game SDK:", String(error));
    }
    Object.defineProperty(root3, "GD_DEBUG", { value: Object.freeze(debug2), configurable: true });
  }
  boot2();

  // skills/gamedock-cli/assets/godot/pm-debug.js
  var debug = globalThis.GD_DEBUG;
  var invoke = (callback, ...args) => {
    const result = {};
    callback(...args, result);
    return result.json;
  };
  globalThis.PM_Godot = {
    stage: (name, json) => debug.stage(name, JSON.parse(json)),
    event: (name, json) => debug.event(name, JSON.parse(json)),
    counter: (name, value) => debug.counter(name, value),
    reportMetrics(json) {
      const { frame, monitors } = JSON.parse(json);
      for (const [name, value] of Object.entries(frame)) debug.counter(`godot.frame.${name}`, value);
      for (const [name, value] of Object.entries(monitors)) debug.counter(`godot.${name}`, value);
    },
    diagnosisBegin: () => debug.diagnosis.begin(),
    diagnosisEnd: () => debug.diagnosis.end(),
    taskBegin: (name, json) => debug.task.begin(name, JSON.parse(json)),
    taskEnd: (name) => debug.task.end(name),
    registerCommands(category, register) {
      debug.registerCommandsRaw(
        category,
        (builder) => register({
          addCmd(cmd, callback, desc) {
            builder.addCmd(cmd, (json) => invoke(callback, json), desc);
          }
        })
      );
    },
    unregisterCommands: (category) => debug.unregisterCommands(category),
    registerStatesCapture(name, callback) {
      debug.registerStatesCapture(name, () => JSON.parse(invoke(callback)));
    },
    unregisterStatesCapture: (name) => debug.unregisterStatesCapture(name)
  };

  // <stdin>
  globalThis.PM_Godot.enabled = Boolean(host.launchQuery().__gd_ws_url);
})();
