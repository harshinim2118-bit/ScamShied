import io
import pytesseract
from PIL import Image


def extract_text_from_image(image_bytes: bytes) -> str:
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    try:
        return pytesseract.image_to_string(image, lang="eng+tam").strip()
    except pytesseract.TesseractError:
        return pytesseract.image_to_string(image, lang="eng").strip()
