/** Sequential reader over a byte buffer. Throws on overrun instead of returning garbage. */
export class ByteReader {
    private pos = 0;
    private readonly bytes: Uint8Array;
    constructor(bytes: Uint8Array) {
        this.bytes = bytes;
    }

    get offset(): number { return this.pos; }
    get remaining(): number { return this.bytes.length - this.pos; }
    get done(): boolean { return this.pos >= this.bytes.length; }

    u8(): number {
        if (this.pos >= this.bytes.length) {
            throw new Error(`Unexpected end of data at offset ${this.pos}`);
        }
        return this.bytes[this.pos++];
    }

    /**
     * Army-code integer: values below 128 take one byte. Values of 128 and up take
     * two bytes, the first with its high bit set: ((b0 & 0x7f) << 8) | b1.
     * Observed: faction 202 = 80 ca, 300 pts = 81 2c, unit 1839 = 87 2f, option 702 = 82 be.
     */
    uint(): number {
        const b0 = this.u8();
        return b0 & 0x80 ? ((b0 & 0x7f) << 8) | this.u8() : b0;
    }

    /** Length-prefixed UTF-8 string (the length uses uint()). */
    string(): string {
        const len = this.uint();
        if (len > this.remaining) {
            throw new Error(`String length ${len} at offset ${this.pos} runs past the end of the data`);
        }
        const s = new TextDecoder().decode(this.bytes.subarray(this.pos, this.pos + len));
        this.pos += len;
        return s;
    }
}
