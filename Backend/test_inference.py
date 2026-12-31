"""Exercise the local API, including email verification and asynchronous detection."""
import argparse
import io
import mimetypes
import re
import secrets
import time
from pathlib import Path

import httpx
from PIL import Image


def register(client):
    email = f"orion-{secrets.token_hex(6)}@example.com"
    credentials = {"email": email, "password": "Test9" + secrets.token_hex(12)}
    client.post("/user", json=credentials).raise_for_status()
    for _ in range(40):
        messages = httpx.get("http://mail:8025/api/v1/messages").raise_for_status().json()
        for message in messages["messages"]:
            if any(to["Address"] == email for to in message["To"]):
                return email, credentials, message["ID"]
        time.sleep(1)
    raise TimeoutError("Confirmation email missing. Check Celery and Mailpit.")


def login(client):
    email, credentials, message_id = register(client)
    message = httpx.get(f"http://mail:8025/api/v1/message/{message_id}").raise_for_status().json()
    match = re.search(r"\b\d{6}\b", message["Text"])
    if not match:
        raise ValueError("Email has no six-digit confirmation code")
    code = match.group()
    client.patch("/user/confirmation", json={"email": email, "confirmation_code": code}).raise_for_status()
    response = client.post("/auth/login", json=credentials).raise_for_status()
    # Production cookies require HTTPS. Forward them explicitly to this local HTTP API.
    client.headers["Cookie"] = "; ".join(f"{key}={value}" for key, value in response.cookies.items())
    print(f"Logged in as {email}")


def process(client, path, output):
    form = client.post("/prompt/s3/presigned-post").raise_for_status().json()
    mime = mimetypes.guess_type(path)[0]
    if not mime or not mime.startswith("image/"):
        raise ValueError(f"Unknown image format for {path}")
    fields = {**form["fields"], "Content-Type": mime}
    with path.open("rb") as image:
        httpx.post(form["url"], data=fields, files={"file": (path.name, image, mime)}).raise_for_status()
    job = client.post("/prompt", json={"key_path": fields["key"]}).raise_for_status().json()
    print(path.name, job["prompt_id"], flush=True)
    for _ in range(120):
        page = client.get("/prompt").raise_for_status().json()
        status = next(row["status"] for row in page if row["prompt_id"] == job["prompt_id"])
        if status == "success":
            break
        if status != "pending":
            raise RuntimeError(f"Processing failed with status {status}")
        time.sleep(1)
    else:
        raise TimeoutError("Processing timed out. Check worker and updater logs.")

    query = {"prompts": [{"prompt_id": job["prompt_id"], "status": status}]}
    link = client.post("/prompt/s3/presigned-get", json=query).raise_for_status().json()[0]
    result = httpx.get(link["url"]).raise_for_status().content
    with Image.open(path) as original, Image.open(io.BytesIO(result)) as prediction:
        if prediction.format != "PNG" or prediction.size != original.size:
            raise ValueError("Unexpected output format or size")
        prediction.verify()
    if job["prompt_id"] not in link["url"] or "/results/" not in link["url"]:
        raise ValueError("Unexpected object path")
    target = output / f"{path.stem}-{job['prompt_id']}.png"
    target.write_bytes(result)
    print("success", target, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("images", nargs="*", type=Path, help="Paths under /images. Defaults to the local test set.")
    parser.add_argument("--output", type=Path, default=Path("/output"))
    args = parser.parse_args()
    if not args.images:
        args.images = sorted(
            (path for path in Path("/images").rglob("*")
             if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
             and "predict" not in path.parts),
            key=lambda path: tuple(part.lower() for part in path.parts),
        )
    if not args.images:
        parser.error("No test images found under /images")
    args.output.mkdir(exist_ok=True, parents=True)
    with httpx.Client(base_url="http://127.0.0.1:5000", timeout=30) as api:
        login(api)
        for image_path in args.images:
            process(api, image_path, args.output)
