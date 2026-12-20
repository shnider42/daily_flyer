# Rally co-driver audio

The 30 calls in [codriver.mp3](../public/codriver.mp3) were synthesized locally for Pocket Racing with [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) and the [int8 ONNX release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0). The model card lists Apache 2.0 for the weights and credits the training data. The game ships only the rendered audio and [clip index](../public/codriver.json).

## Adding calls

1. Blend the stock English `af_kore` and `af_heart` styles equally. Start at 1.17× speed and stress the direction and number. Render each turn as one phrase. The shorter connecting word “into” uses 1.37×.
2. Trim silence to about 25 ms on either side of each call and fade the edges over 5 ms. For the intercom sound, band-pass at 185–5900 Hz, gently boost 1250–3250 Hz, compress and normalize each call to −18.4 dB RMS before encoding.
3. Leave 85 ms of extra silence between calls. Record each lowercase key as `[startSeconds, durationSeconds]` from the uncompressed track, excluding that gap. Encode the complete track once as mono MP3 at 48 kHz and 80 kbps. Update the audio and index together.
4. Decode with Web Audio at 44.1 and 48 kHz. Check that every slice contains the full phrase, without clipping or sound from its neighbors. Listen to a sequence such as “left three into right six, caution, jump” over the engine.
