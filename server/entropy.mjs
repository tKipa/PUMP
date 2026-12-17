import { createCipheriv, createHash, randomBytes } from "node:crypto";

// New independent round keys on the server. A fixed audit key gives a replayable stream.
export function stream(key = randomBytes(32)) {
    const cipher = createCipheriv("aes-256-ctr", key, Buffer.alloc(16));
    const zeros = Buffer.alloc(4096);
    let bytes = zeros, offset = bytes.length;
    return () => {
        if (offset === bytes.length) {
            bytes = cipher.update(zeros);
            offset = 0;
        }
        const value = bytes.readUInt32LE(offset);
        offset += 4;
        return value / 2 ** 32;
    };
}
export const auditKey = label => createHash("sha256").update(String(label)).digest();
