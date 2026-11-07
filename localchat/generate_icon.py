from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

BASE_DIR = Path(__file__).resolve().parent

def create_app_icon(output_path=None):
    if output_path is None:
        output_path = BASE_DIR / "app_icon.ico"
    else:
        output_path = Path(output_path)

    logo_path = BASE_DIR / "logo.png"
    if not logo_path.exists():
        logo_path = BASE_DIR.parent / "logo.png"

    if logo_path.exists():
        img = Image.open(logo_path).convert("RGBA")
        crop_box = (143, 190, 595, 641)
        icon_img = img.crop(crop_box)

        arr = np.array(icon_img).copy()
        bg_color = np.array([21, 18, 58], dtype=float)
        diff = np.sqrt(np.sum((arr[:, :, :3].astype(float) - bg_color)**2, axis=-1))
        alpha = np.clip((diff - 8) / (35 - 8) * 255, 0, 255).astype(np.uint8)
        arr[:, :, 3] = alpha
        icon_transparent = Image.fromarray(arr)
    else:
        size = (256, 256)
        icon_transparent = Image.new("RGBA", size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(icon_transparent)
        margin = 12
        draw.rounded_rectangle(
            [(margin, margin), (size[0] - margin, size[1] - margin)],
            radius=48,
            fill=(18, 21, 28, 255),
            outline=(212, 165, 74, 200),
            width=4
        )

    # Save as multi-size ICO
    icon_transparent.save(
        output_path,
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    )

    # Save favicons in public and dist
    fav_192 = icon_transparent.resize((192, 192), Image.Resampling.LANCZOS)
    fav_32 = icon_transparent.resize((32, 32), Image.Resampling.LANCZOS)

    public_dir = BASE_DIR / "frontend" / "public"
    public_dir.mkdir(parents=True, exist_ok=True)
    fav_192.save(public_dir / "favicon.png", format="PNG")
    fav_32.save(public_dir / "favicon-32x32.png", format="PNG")
    fav_32.save(public_dir / "favicon.ico", format="ICO")

    dist_dir = BASE_DIR / "frontend" / "dist"
    if dist_dir.exists():
        fav_192.save(dist_dir / "favicon.png", format="PNG")
        fav_32.save(dist_dir / "favicon-32x32.png", format="PNG")
        fav_32.save(dist_dir / "favicon.ico", format="ICO")

    print(f"Created {output_path} successfully!")

if __name__ == "__main__":
    create_app_icon()
