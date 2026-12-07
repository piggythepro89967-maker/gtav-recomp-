// Hashes a user-selected File entirely inside the browser. Nothing is sent anywhere.
import { Sha256 } from './sha256.js';
self.onmessage = async ({ data: { file, id } }) => {
  try {
    const sha = new Sha256(), reader = file.stream().getReader();
    let done = 0, last = 0;
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      sha.update(value); done += value.length;
      if (done - last > 64 * 2 ** 20) { last = done; self.postMessage({ id, progress: done / file.size }); }
    }
    self.postMessage({ id, hex: sha.digestHex(), bytes: done });
  } catch (e) { self.postMessage({ id, error: String(e) }); }
};
