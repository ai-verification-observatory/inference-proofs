# zkvm-inference adapter (systems/README.md), built by the Dockerfile rules (STANDARD.md §11.1) and following upstream's
# scripts/m5-gpu-setup.sh at the pin: Rust 1.99.0, protoc 29.4 and SP1's GPU server 6.10.0 checked by
# SHA-256, the guest programs placed and checked by scripts/place-programs.sh (no SP1 toolchain), then
# crates/sp1 built with `--features cuda` and SP1_SKIP_PROGRAM_BUILD=true. NumPy and safetensors are for
# upstream's converter. B1 every FROM by digest; B2 one `fetch` stage, every download in inputs.lock or
# in a Cargo.lock; B3 `RUN --network=none` after it; B4 no patch or sed over upstream source; B5
# /opt/iproofs/inputs.json; B6 the adapter commit and dirty flag as build arguments.
#
# Build with the systems/ directory as context:
#   docker build --build-arg IPROOFS_ADAPTER_COMMIT=$(git rev-parse HEAD) \
#     --build-arg IPROOFS_ADAPTER_DIRTY=$(test -z "$(git status --porcelain)" && echo false || echo true) \
#     -f systems/zkvm-inference/Dockerfile systems
FROM docker.io/nvidia/cuda@sha256:020bc241a628776338f4d4053fed4c38f6f7f3d7eb5919fecb8de313bb8ba47c AS fetch
ENV DEBIAN_FRONTEND=noninteractive
# The base image of systems/sash (CUDA 12.9 devel, Ubuntu 24.04): SP1's GPU server 6.10.0 was built with
# CUDA 12.8 and runs on 12.8 or newer (scripts/m5-gpu-setup.sh L19-L20). Ubuntu packages at exact versions
# (PIN-5), the ones systems/sash pins on this base, but git: Ubuntu's archive serves 1:2.43.0-1ubuntu7.5
# since 2026-12, no longer 7.4. strace is not upstream's: the runner traces each verify call's file opens
# (STANDARD.md §6.4).
RUN rm -f /etc/apt/sources.list.d/cuda*.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends \
    git=1:2.43.0-1ubuntu7.5 pkg-config=1.8.1-2build1 python3=3.12.3-0ubuntu2.1 strace=6.8-0ubuntu2 \
 && rm -rf /var/lib/apt/lists/*
COPY zkvm-inference/inputs.lock /fetch/inputs.lock
ADD --keep-git-dir=true https://github.com/darshankabariya/zkvm-inference.git#b428baf966918c88d967ab99ba1d1b359343deef /src
ADD --checksum=sha256:891c6366d7100feda0bca4c03ce63f3c9ac827cbebbc283e7433061d42c6a376 https://static.rust-lang.org/dist/rust-1.99.0-x86_64-unknown-linux-gnu.tar.xz /fetch/
ADD --checksum=sha256:3074ee900792fa7bf06ab56bd14af83048016cac08abf2a2ae34aaa571a9c110 https://github.com/protocolbuffers/protobuf/releases/download/v29.4/protoc-29.4-linux-x86_64.zip /fetch/
ADD --checksum=sha256:20ee4b96fa6e5a2ce8a9da523ee42b75c698658ae1d4366e57b52bdd642f1bdb https://github.com/succinctlabs/sp1/releases/download/v6.10.0/sp1_gpu_server_v6.10.0_x86_64.tar.gz /fetch/
ADD --checksum=sha256:704d819265e5d1064d932968e9ee85fff2103ccc78c05b878c06943ba27b8507 https://files.pythonhosted.org/packages/99/61/522b973ba38987b22a4a71beaed2ea6ac9fd4f687baaa2bc9a45100625e0/numpy-2.5.5-cp312-cp312-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl /fetch/
ADD --checksum=sha256:fd6f3f93c9a0a7cc2788ee63fb763353d4bd2e89b0751bc78fcf7dda00bea774 https://files.pythonhosted.org/packages/28/50/f203ff3a3ddfe19308efc83c5a3a29ed02bf786732ec35e68bf9162f3365/safetensors-0.8.0-cp310-abi3-manylinux_2_17_x86_64.manylinux2014_x86_64.whl /fetch/
ENV CARGO_HOME=/opt/cargo PATH=/opt/rust/bin:/opt/protoc/bin:$PATH
RUN test "$(git -C /src rev-parse HEAD)" = b428baf966918c88d967ab99ba1d1b359343deef \
 && test "sha256:$(git -C /src archive --format=tar HEAD | sha256sum | cut -d' ' -f1)" \
         = "$(awk -F'\t' '$1 == "zkvm-inference" {print $3}' /fetch/inputs.lock)" \
 && tar -xJf /fetch/rust-1.99.0-x86_64-unknown-linux-gnu.tar.xz -C /tmp \
 && /tmp/rust-1.99.0-x86_64-unknown-linux-gnu/install.sh --prefix=/opt/rust \
    --components=rustc,cargo,rust-std-x86_64-unknown-linux-gnu \
 && rm -rf /tmp/rust-1.99.0-x86_64-unknown-linux-gnu /fetch/rust-1.99.0-x86_64-unknown-linux-gnu.tar.xz \
 && python3 -m zipfile -e /fetch/protoc-29.4-linux-x86_64.zip /opt/protoc && chmod +x /opt/protoc/bin/protoc \
 && mkdir -p /opt/zkvm-home/.sp1/bin \
 && tar -xzf /fetch/sp1_gpu_server_v6.10.0_x86_64.tar.gz -C /opt/zkvm-home/.sp1/bin sp1-gpu-server \
 && python3 -m zipfile -e /fetch/numpy-2.5.5-cp312-cp312-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl \
    /opt/zkvm-inference/pydeps \
 && python3 -m zipfile -e /fetch/safetensors-0.8.0-cp310-abi3-manylinux_2_17_x86_64.manylinux2014_x86_64.whl /opt/zkvm-inference/pydeps \
 && cd /src && cargo fetch --locked \
 && cargo fetch --locked --manifest-path crates/sp1/Cargo.toml \
 && cargo fetch --locked --manifest-path crates/verifier/Cargo.toml \
 && cargo fetch --locked --manifest-path crates/guest/Cargo.toml \
 && cargo fetch --locked --manifest-path crates/guest-gemma3/Cargo.toml \
 && cargo fetch --locked --manifest-path \
    /opt/cargo/registry/src/index.crates.io-*/sp1-core-executor-runner-6.10.0/Cargo.toml \
 && cargo fetch --locked --manifest-path \
    /opt/cargo/registry/src/index.crates.io-*/sp1-core-executor-runner-binary-6.10.0/Cargo.toml \
 && chmod -R a+rX /opt/cargo /opt/zkvm-home /opt/zkvm-inference /opt/protoc
# The two guests' fetches: sp1-build 6.10.0 runs `cargo metadata` over each guest's Cargo.toml before it
# reads SP1_SKIP_PROGRAM_BUILD (src/build.rs L88-L91), so the crates of their Cargo.lock files must be here
# though no guest is compiled. The last two fetches: building crates/sp1, the build script of
# sp1-core-executor-runner 6.10.0 runs `cargo metadata` and `cargo build` of its executor over those two
# crates' own Cargo.lock files (build.rs L60, L85), without --offline, so their crates must be here before
# the offline build

FROM fetch
WORKDIR /src
# upstream's own order (scripts/m5-gpu-setup.sh step 6): the programs placed and checked, then the builds
RUN --network=none scripts/place-programs.sh \
 && cargo build --release --locked --offline -p intgpt2-host \
 && SP1_SKIP_PROGRAM_BUILD=true cargo build --release --locked --offline \
    --manifest-path crates/sp1/Cargo.toml --features cuda \
 && cargo build --release --locked --offline --manifest-path crates/verifier/Cargo.toml \
 && cp target/release/intgpt2 crates/sp1/target/release/intgpt2-sp1 \
    crates/verifier/target/release/intgpt2-verify /usr/local/bin/ \
 && /usr/local/bin/intgpt2-sp1 program \
 && /usr/local/bin/intgpt2-sp1 program | grep -q " sha256=$(sed -n 's/^elf_sha256 //p' crates/verifier/program.txt)\$" \
 && mkdir -p /opt/zkvm-inference && cp -r convert /opt/zkvm-inference/convert \
 && rm -rf target crates/sp1/target crates/verifier/target
# The converter's Python: the system's 3.12 with the NumPy and safetensors wheels unpacked beside it (no pip,
# no venv)
RUN --network=none printf '#!/bin/sh\nexport PYTHONPATH=/opt/zkvm-inference/pydeps\nexec /usr/bin/python3 "$@"\n' \
    > /opt/zkvm-inference/python3 && chmod 755 /opt/zkvm-inference/python3 \
 && cd /opt/zkvm-inference/convert && /opt/zkvm-inference/python3 -c "import numpy, safetensors.numpy, intgpt2.convert"
COPY fake/write_inputs.py /opt/iproofs/write_inputs.py
COPY zkvm-inference/entrypoint /opt/zkvm-inference-adapter/entrypoint
RUN --network=none useradd --uid 10001 --home-dir /opt/zkvm-home --no-create-home adapter \
 && python3 /opt/iproofs/write_inputs.py /fetch/inputs.lock /opt/iproofs/inputs.json \
    rust="$(rustc --version)" cargo="$(cargo --version)" protoc="$(protoc --version)" \
    sp1_gpu_server="release v6.10.0 tarball (inputs.lock; --version needs a GPU)" \
    numpy="$(/opt/zkvm-inference/python3 -c 'import numpy; print(numpy.__version__)')" \
    safetensors="$(/opt/zkvm-inference/python3 -c 'import safetensors; print(safetensors.__version__)')" \
    strace="$(strace -V | head -1)"
ARG IPROOFS_ADAPTER_COMMIT=unknown
ARG IPROOFS_ADAPTER_DIRTY=true
# SP1's SDK runs $HOME/.sp1/bin/sp1-gpu-server (scripts/m5-gpu-run.sh L154): HOME holds it, read-only. The
# passwd entry names the same home, because a hosted call made as root sets HOME from it (harness adapter.py)
ENV IPROOFS_ADAPTER_COMMIT=${IPROOFS_ADAPTER_COMMIT} IPROOFS_ADAPTER_DIRTY=${IPROOFS_ADAPTER_DIRTY} \
    HOME=/opt/zkvm-home
USER 10001
ENTRYPOINT ["python3", "/opt/zkvm-inference-adapter/entrypoint"]
