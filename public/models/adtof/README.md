# ADTOF drum transcription model (Frame_RNN)

`frame_rnn.bin` holds the weights of the "Frame_RNN" model from

> M. Zehren, M. Alunno, P. Bientinesi. *High-Quality and Reproducible Automatic Drum Transcription from Crowdsourced
> Data.* Signals 4 (2023) 768–787. https://doi.org/10.3390/signals4040042 — https://github.com/MZehren/ADTOF

converted unchanged (float32, batch norm folded into a scale and shift) from the repository's
`adtof/models/Frame_RNN_adtofAll_0` checkpoint by `scripts/models/adtof_convert.py`.

**Licence: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)** (as the ADTOF repository). This
file may be used and shared for **non-commercial** purposes, with attribution, and adaptations of it must carry the same
licence. tap&tap is free and non-commercial; if that ever changes, this model has to be replaced (the rest of the app
works without it: audio import falls back to its DSP detector).
