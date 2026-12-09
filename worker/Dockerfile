# Build from the repo root's worker/ directory after running ml/extract_vectors.py:
#   docker build --platform linux/amd64 -t latentfader-worker worker/
FROM runpod/pytorch:2.2.0-py3.10-cuda12.1.1-devel-ubuntu22.04

ENV HF_HOME=/root/.cache/huggingface \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Bake the weights into the image so cold starts never touch the network.
RUN python -c "from huggingface_hub import snapshot_download; \
snapshot_download('Qwen/Qwen2.5-3B-Instruct', allow_patterns=['*.json','*.safetensors','*.txt'])"

COPY artifacts/ /app/artifacts/
COPY latent_core.py handler.py /app/

# Fail at runtime rather than silently downloading if the cache is incomplete.
ENV HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1

CMD ["python", "-u", "/app/handler.py"]
