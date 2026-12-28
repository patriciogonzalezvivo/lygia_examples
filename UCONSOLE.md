# uConsole (Raspberry Pi CM4) test results

Run with `python3 scripts/ci.py --size 128 --timeout 240` using glslViewer 3.5.2 (GL 2.1 / GLSL 1.10 by default).

- 169 of 171 examples pass.
- Fail: `color_mixSpectral_check`, `generative_curl`. The process stops after about 17 s without a capture (likely a GPU hang on the VC6 for these heavy per-pixel shaders). They pass on desktop GPUs.
- Examples that use GLSL 1.20 features (`color_mix`, `color_palette_charts`, `color_mixSpectral_check`) keep `#version 120`; the web runner strips it.
- At `--size 256`, raymarching and atmosphere examples can fail after a GPU hang; use `--size 128`.
- The installed glslViewer lacks `--time`, `benchmark` and `diff_frames`; `ci.py` tolerates that.
