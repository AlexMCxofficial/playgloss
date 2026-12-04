// Remux Matroska video locally when the playback device requires MP4 or WebM. MIT License.
var PGMkv = (function () {
  "use strict";
  async function remux(blob) {
    var api = await import("./vendor/mediabunny.min.mjs");
    var input = new api.Input({ source: new api.BlobSource(blob), formats: [api.MATROSKA, api.WEBM] });
    try {
      var track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error("This MKV does not have a video track.");
      var codec = await track.getCodec();
      var webm = ["vp8", "vp9", "av1"].includes(codec);
      var format = webm ? new api.WebMOutputFormat() : new api.Mp4OutputFormat();
      if (!format.getSupportedVideoCodecs().includes(codec)) throw new Error("This MKV video codec is unsupported. Try an H.264 or VP9 MKV.");
      var target = new api.BufferTarget();
      var output = new api.Output({ format: format, target: target });
      var conversion = await api.Conversion.init({ input: input, output: output, audio: { discard: true } });
      if (!conversion.isValid) throw new Error("This MKV could not be prepared for playback.");
      await conversion.execute();
      return new Blob([target.buffer], { type: webm ? "video/webm" : "video/mp4" });
    } finally { input.dispose(); }
  }
  return { remux: remux };
})();
