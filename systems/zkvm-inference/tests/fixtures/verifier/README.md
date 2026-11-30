# The verifier's own output, captured

Each case is one call of upstream's verifier, `intgpt2-verify`, with its standard output (`<case>.stdout`), standard
error (`<case>.stderr`) and exit code (`<case>.exit`), kept as it printed them. `tests/test_zkvm_level1.py` maps each
onto a verdict (INV-ADAPTER-9: every documented exit code).

- **Upstream:** darshankabariya/zkvm-inference. The verifier was built at `c9f60beec4a4dafccc21a31d575c01b8da1dfa87`
  with `cargo build --release --locked --manifest-path crates/verifier/Cargo.toml`. Its sources are the same at the
  pinned commit `8f224aaaf31c453bd5924032e22ca139906ddab9`, which adds only `programs/`, a script and a test.
- **Machine:** an Apple M4 Pro laptop, macOS, Rust 1.100.0. The verifier needs no GPU.
- **Captured:** 1 Dec 2026.
- **The proof:** `gpt2-124m-512x512.proof` of upstream's release `v0.1.0` (1,276,763 bytes, SHA-256
  `9b636aebcd9208aa7aec76850eccae609689b89a5ed6b8aad7bf29b92b2e7e85`). Its request is upstream's
  `tests/requests/gpt2-512x512.txt`, and its commitment is `9143b1e2bce40eb7f9b9b18b75967a080bd59d6e7ee972e6bbb3901a8d93500a`.
  The proof is not stored here.
- **The command:** `intgpt2-verify --proof <proof> --request <request> --commitment <commitment>`, per case:

| Case | What was changed | Exit | Verdict |
|---|---|---|---|
| `accept` | nothing | 0 | accept |
| `reply-changed` | reply token 200 of the request, plus one | 1 | reject (`claim-reply`) |
| `prompt-changed` | prompt token 100 of the request, plus one | 1 | reject (`claim-prompt`) |
| `other-commitment` | the request's commitment and `--commitment`, both `00...01` | 1 | reject (`claim-commitment`) |
| `request-mismatch` | `--commitment 00...01`, while the request file names the real one | 1 | invalid_call (`request`) |
| `truncated` | the proof cut to its first 600,000 bytes | 1 | reject (`file`) |
| `bitflip` | bit 4 of byte 700,000 of the proof flipped | 1 | reject (`proof`) |
| `missing` | `--proof` names a file that does not exist | 2 | invalid_call |

Paths printed in these files are relative to the folder the commands ran in.
