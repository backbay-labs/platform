# RunPod Blender GPU Image (LTS 4.2)
#
# Build:
#   docker build -f fab/runpod/blender/Dockerfile -t fab-blender-runpod:4.2 fab/runpod/blender
#
# Run (example):
#   docker run --rm --gpus all -v $(pwd):/workspace \
#     -e FAB_WORLD_PATH=/workspace/fab/worlds/jibglr \
#     -e FAB_UNTIL_STAGE=export \
#     fab-blender-runpod:4.2

FROM runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04

LABEL maintainer="glia-fab"
LABEL description="RunPod Blender LTS image for Fab GPU acceleration"
LABEL blender_version="4.2.3"

ENV DEBIAN_FRONTEND=noninteractive
ENV TZ=UTC

# Blender runtime dependencies (GPU-capable, headless friendly).
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libegl1 \
    libx11-6 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrender1 \
    libxrandr2 \
    libxinerama1 \
    libxkbcommon0 \
    libsm6 \
    libxxf86vm1 \
    libglib2.0-0 \
    xvfb \
    wget \
    curl \
    ca-certificates \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Blender LTS (pin version + optional sha256).
ARG BLENDER_VERSION=4.2.3
ARG BLENDER_URL=https://download.blender.org/release/Blender4.2/blender-${BLENDER_VERSION}-linux-x64.tar.xz
ARG BLENDER_SHA256=""

RUN mkdir -p /opt/blender \
    && cd /opt/blender \
    && wget -q "${BLENDER_URL}" -O blender.tar.xz \
    && if [ -n "${BLENDER_SHA256}" ]; then echo "${BLENDER_SHA256}  blender.tar.xz" | sha256sum -c -; fi \
    && tar -xf blender.tar.xz --strip-components=1 \
    && rm blender.tar.xz \
    && ln -s /opt/blender/blender /usr/local/bin/blender

RUN blender --version

ENV PYTHONHASHSEED=0
ENV BLENDER_USER_SCRIPTS=/opt/blender/scripts
ENV CYCLES_DEVICE=CUDA
ENV NVIDIA_VISIBLE_DEVICES=all
ENV NVIDIA_DRIVER_CAPABILITIES=all

WORKDIR /workspace

COPY run_fab_world.sh /usr/local/bin/fab-runpod
RUN chmod +x /usr/local/bin/fab-runpod

ENTRYPOINT ["/usr/local/bin/fab-runpod"]
CMD ["blender", "--version"]
