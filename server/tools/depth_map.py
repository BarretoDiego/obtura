# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = [
#     "Pillow==12.2.0",
#     "torch==2.16.0",
#     "transformers==4.57.6",
# ]
# ///

"""Gera no computador um PNG de profundidade relativa que o Obtura pode importar."""

import argparse
from pathlib import Path

import torch
from PIL import Image, ImageOps
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
REVISION = "5426e4f0f36572d16453bbda7a8389317b1bef99"
MAX_EDGE = 1600


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foto", type=Path, help="Foto original JPEG ou PNG")
    parser.add_argument("mapa", type=Path, help="Destino .png")
    parser.add_argument(
        "--download-model",
        action="store_true",
        help="Permite baixar os pesos públicos Apache-2.0 na primeira execução",
    )
    args = parser.parse_args()
    if args.mapa.suffix.lower() != ".png" or args.mapa.resolve() == args.foto.resolve():
        parser.error("Informe um arquivo PNG separado para o mapa.")

    with Image.open(args.foto) as original:
        if original.format not in {"JPEG", "PNG"}:
            parser.error("A foto precisa estar em JPEG ou PNG.")
        photo = ImageOps.exif_transpose(original).convert("RGB")
    photo.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)

    loading = {"revision": REVISION, "local_files_only": not args.download_model}
    try:
        processor = AutoImageProcessor.from_pretrained(MODEL, use_fast=False, **loading)
        model = AutoModelForDepthEstimation.from_pretrained(MODEL, use_safetensors=True, **loading)
    except OSError as error:
        parser.exit(
            2, f"Modelo indisponível. Na primeira execução, use --download-model.\n{error}\n"
        )

    batch = processor(images=photo, return_tensors="pt")
    with torch.inference_mode():
        prediction = model(**batch).predicted_depth
        depth = torch.nn.functional.interpolate(
            prediction.unsqueeze(1),
            size=(photo.height, photo.width),
            mode="bicubic",
            align_corners=False,
        )[0, 0]

    if not torch.isfinite(depth).all():
        parser.exit(2, "A estimativa contém valores inválidos.\n")

    # O modelo prevê proximidade. O mapa do Obtura usa preto para a menor distância.
    closest = depth.max()
    extent = closest - depth.min()
    if extent.item() <= 1e-8:
        parser.exit(2, "O modelo não distinguiu planos de profundidade nesta foto.\n")
    grayscale = ((closest - depth) * (65535 / extent)).round().numpy().astype("uint16")
    with args.mapa.open("xb") as output:
        Image.fromarray(grayscale).save(output, format="PNG")

    print(f"{args.mapa} · PNG 16 bits · {photo.width} × {photo.height} · preto = perto")


if __name__ == "__main__":
    main()
